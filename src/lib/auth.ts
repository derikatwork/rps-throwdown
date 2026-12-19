// Sign-up, sign-in, magic links and the account state the screens read.
// Supabase Auth with email and password, plus a magic link for existing accounts
// (SPEC.md, "Accounts and data"). A new account gets its profile from a database
// trigger, using the handle sent with the sign-up.
import type { Session } from '@supabase/auth-js';
import { useCallback, useEffect, useState } from 'react';
import { AccountError, requestFailed } from './errors';
import { handleStatus, handleStatusMessage, loadProfile, type Profile } from './profile';
import { backend as defaultBackend, type Backend } from './supabase';

export const MIN_PASSWORD = 8;

/** Where links in auth emails come back to: this page, without its query or hash. */
function returnUrl(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

/** A Supabase Auth error, as auth-js returns it: a code on current servers, a message always. */
type AuthFailure = Readonly<{ message: string; code?: string; reasons?: readonly string[] }>;

const TOO_SHORT = `Passwords need at least ${MIN_PASSWORD} characters.`;

/** What's wrong with a new password, in a sentence; null when it's fine (review QA-11). */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD) return TOO_SHORT;
  if (password.trim() === '') return "A password can't be only spaces.";
  return null;
}

/**
 * Why Supabase Auth refused a new password, by its code and reasons (review DEV-7): too
 * short, too simple, found in a data leak, unchanged, or the sign-in is too old to change it.
 */
function passwordRefusal(error: AuthFailure): AccountError | null {
  switch (error.code) {
    case 'weak_password': {
      const reasons = error.reasons ?? [];
      if (reasons.includes('pwned')) return new AccountError('That password has turned up in a data leak. Choose another.', 'password');
      if (reasons.includes('characters')) return new AccountError('Choose a password with a mix of letters, digits and symbols.', 'password');
      return new AccountError(TOO_SHORT, 'password');
    }
    case 'same_password':
      return new AccountError("That's your password already. Choose a new one.", 'password');
    case 'reauthentication_needed':
    case 'reauthentication_not_valid':
      return new AccountError('You signed in more than a day ago. Sign out and sign in again, then change your password.');
    default:
      return null;
  }
}

/** Turn Supabase Auth's refusals into sentences for the player; anything else is logged. */
function authMessage(error: AuthFailure, what: string): AccountError {
  const { code = '', message } = error;
  const password = passwordRefusal(error);
  if (password) return password;
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) return new AccountError("That email and password don't match an account.", 'password');
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) return new AccountError('Confirm your email first: the link is in your inbox.', 'email');
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered|already been registered/i.test(message)) {
    return new AccountError('There is already an account with that email. Sign in instead.', 'email');
  }
  if (code.startsWith('over_') || /rate limit|too many/i.test(message)) return new AccountError('Too many tries. Wait a minute and try again.');
  if (code === 'signup_disabled' || code === 'otp_disabled' || code === 'user_not_found' || /signups not allowed|user not found/i.test(message)) {
    return new AccountError('No account uses that email. Create one first.', 'email');
  }
  if (/database error saving new user/i.test(message)) return new AccountError('That handle was just taken. Try another.', 'handle');
  return requestFailed(what, error);
}

export type SignUpResult = Readonly<{ needsConfirmation: boolean }>;

export async function signUp(backend: Backend, email: string, password: string, handle: string): Promise<SignUpResult> {
  const weak = passwordProblem(password);
  if (weak) throw new AccountError(weak, 'password');
  const problem = handleStatusMessage(await handleStatus(backend, handle));
  if (problem) throw new AccountError(problem, 'handle');
  const { data, error } = await backend.auth.signUp({
    email,
    password,
    options: { data: { handle }, emailRedirectTo: returnUrl() },
  });
  if (error) throw authMessage(error, "Couldn't create your account");
  // With email confirmation on, there is no session until the link is followed.
  return Object.freeze({ needsConfirmation: data.session === null });
}

export async function signIn(backend: Backend, email: string, password: string): Promise<void> {
  const { error } = await backend.auth.signInWithPassword({ email, password });
  if (error) throw authMessage(error, "Couldn't sign you in");
}

/** A one-time sign-in link for an existing account. It never creates one. */
export async function sendMagicLink(backend: Backend, email: string): Promise<void> {
  const { error } = await backend.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: returnUrl() } });
  if (error) throw authMessage(error, "Couldn't send the link");
}

/**
 * A new password. Supabase Auth checks it, not the page (supabase/config.jsonc): it needs
 * the current password (require_current_password), except from a sign-in by email link or
 * code, which proves the inbox; and from a sign-in more than a day old it needs the player
 * to sign in again (secure_password_change, review SEC-1).
 */
export async function changePassword(backend: Backend, current: string, next: string): Promise<void> {
  const weak = passwordProblem(next);
  if (weak) throw new AccountError(weak, 'password');
  const { error } = await backend.auth.updateUser(current ? { password: next, current_password: current } : { password: next });
  if (!error) return;
  if (error.code === 'current_password_required') throw new AccountError('Enter your current password.', 'current');
  if (error.code === 'current_password_invalid') throw new AccountError("That isn't your current password.", 'current');
  throw authMessage(error as AuthFailure, "Couldn't change your password");
}

/**
 * Sign out here and on the server. If the server can't be reached, Supabase keeps the
 * session (it clears it only once the server has answered), so the player is told the
 * sign-out didn't happen rather than shown a button that seemed to do nothing (review DEV-9).
 */
export async function signOut(backend: Backend): Promise<void> {
  const { error } = await backend.auth.signOut();
  if (error) throw requestFailed("Couldn't sign you out", error);
}

/* ------------------------------------------------------- account state */

export type Account =
  /** This build has no Supabase project: guests only, no account screens. */
  | { readonly status: 'off' }
  /** Reading the saved session, or the profile behind it. */
  | { readonly status: 'loading' }
  | { readonly status: 'guest' }
  | { readonly status: 'signedIn'; readonly session: Session; readonly profile: Profile }
  /** Signed in, but the profile couldn't be loaded. */
  | { readonly status: 'error'; readonly session: Session | null; readonly message: string };

/** The account behind this browser, kept in step with sign-ins and sign-outs. */
export function useAccount(backend: Backend | null = defaultBackend): { account: Account; reload: () => Promise<void> } {
  const [session, setSession] = useState<Session | null | undefined>(backend ? undefined : null);
  const [loaded, setLoaded] = useState<{ userId: string; profile: Profile | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!backend) return;
    let live = true;
    backend.auth.getSession().then(({ data }) => {
      if (live) setSession(data.session);
    });
    // Only set state here: calling Supabase from inside this callback can deadlock.
    const { data } = backend.auth.onAuthStateChange((_event, next) => {
      if (live) setSession(next);
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, [backend]);

  const userId = session?.user.id ?? null;
  const reload = useCallback(async () => {
    if (!backend || !userId) return;
    try {
      const profile = await loadProfile(backend);
      setLoaded({ userId, profile, error: profile ? null : 'This account has no profile.' });
    } catch (e) {
      setLoaded({ userId, profile: null, error: e instanceof Error ? e.message : String(e) });
    }
  }, [backend, userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  let account: Account;
  if (!backend) account = { status: 'off' };
  else if (session === undefined) account = { status: 'loading' };
  else if (session === null) account = { status: 'guest' };
  else if (!loaded || loaded.userId !== session.user.id) account = { status: 'loading' };
  else if (loaded.profile) account = { status: 'signedIn', session, profile: loaded.profile };
  else account = { status: 'error', session, message: loaded.error ?? 'Something went wrong.' };
  return { account, reload };
}
