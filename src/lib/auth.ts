// Sign-up, sign-in, magic links and the account state the screens read.
// Supabase Auth with email and password, plus a magic link for existing accounts
// (SPEC.md, "Accounts and data"). A new account gets its profile from a database
// trigger, using the handle sent with the sign-up.
import type { Session } from '@supabase/auth-js';
import { useCallback, useEffect, useState } from 'react';
import { AccountError, handleStatus, handleStatusMessage, loadProfile, type Profile } from './profile';
import { backend as defaultBackend, type Backend } from './supabase';

export const MIN_PASSWORD = 8;

/** Where links in auth emails come back to: this page, without its query or hash. */
function returnUrl(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

/** Turn Supabase Auth's messages into sentences for the player. */
function authMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return "That email and password don't match an account.";
  if (/email not confirmed/i.test(message)) return 'Confirm your email first: the link is in your inbox.';
  if (/already registered|already been registered/i.test(message)) return 'There is already an account with that email. Sign in instead.';
  if (/rate limit|too many/i.test(message)) return 'Too many tries. Wait a minute and try again.';
  if (/signups not allowed|otp_disabled|user not found/i.test(message)) return 'No account uses that email. Create one first.';
  if (/password/i.test(message)) return `Passwords need at least ${MIN_PASSWORD} characters.`;
  if (/database error saving new user/i.test(message)) return 'That handle was just taken. Try another.';
  return message;
}

export type SignUpResult = Readonly<{ needsConfirmation: boolean }>;

export async function signUp(backend: Backend, email: string, password: string, handle: string): Promise<SignUpResult> {
  if (password.length < MIN_PASSWORD) throw new AccountError(`Passwords need at least ${MIN_PASSWORD} characters.`);
  const problem = handleStatusMessage(await handleStatus(backend, handle));
  if (problem) throw new AccountError(problem);
  const { data, error } = await backend.auth.signUp({
    email,
    password,
    options: { data: { handle }, emailRedirectTo: returnUrl() },
  });
  if (error) throw new AccountError(authMessage(error.message));
  // With email confirmation on, there is no session until the link is followed.
  return Object.freeze({ needsConfirmation: data.session === null });
}

export async function signIn(backend: Backend, email: string, password: string): Promise<void> {
  const { error } = await backend.auth.signInWithPassword({ email, password });
  if (error) throw new AccountError(authMessage(error.message));
}

/** A one-time sign-in link for an existing account. It never creates one. */
export async function sendMagicLink(backend: Backend, email: string): Promise<void> {
  const { error } = await backend.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: returnUrl() } });
  if (error) throw new AccountError(authMessage(error.message));
}

/**
 * A new password. The project requires the current one (supabase/config.jsonc,
 * require_current_password) unless this session came from an email link, which proves
 * the player holds the inbox; then Supabase ignores it, so it may be left blank.
 */
export async function changePassword(backend: Backend, current: string, next: string): Promise<void> {
  if (next.length < MIN_PASSWORD) throw new AccountError(`Passwords need at least ${MIN_PASSWORD} characters.`);
  const { error } = await backend.auth.updateUser(current ? { password: next, current_password: current } : { password: next });
  if (!error) return;
  switch (error.code) {
    case 'current_password_required':
      throw new AccountError('Enter your current password.');
    case 'current_password_invalid':
      throw new AccountError("That isn't your current password.");
    case 'same_password':
      throw new AccountError("That's your password already. Choose a new one.");
    case 'weak_password':
      throw new AccountError(`Passwords need at least ${MIN_PASSWORD} characters.`);
    default:
      throw new AccountError(authMessage(error.message));
  }
}

export async function signOut(backend: Backend): Promise<void> {
  const { error } = await backend.auth.signOut();
  if (error) throw new AccountError(error.message);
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
