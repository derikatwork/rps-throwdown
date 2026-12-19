// The account controls' client side, against a stub backend (review DEV-6, QA-2): each
// answer Supabase can give becomes the right sentence, the field at fault is named, the
// calls go in the right order, and nothing raw reaches the player.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CodeExpired, HandleChanged, changeHandle, confirmDeletionCode, deleteAccount, sendDeletionCode } from './account';
import { changePassword, passwordProblem, sendMagicLink, signIn, signOut, signUp } from './auth';
import { AccountError, CHECK_CONNECTION, OUR_SIDE, requestFailed } from './errors';
import type { Backend } from './supabase';

type Answer = Readonly<{ data?: unknown; error?: unknown }>;
type Call = Readonly<{ what: string; args: unknown }>;

/** A backend whose every call is recorded and answered from the given table. */
function stub(answers: Readonly<Record<string, Answer | ((args: unknown) => Answer)>>) {
  const calls: Call[] = [];
  const answer = (what: string, args: unknown) => {
    calls.push({ what, args });
    const a = answers[what];
    const got = typeof a === 'function' ? a(args) : a;
    return Promise.resolve({ data: got?.data ?? null, error: got?.error ?? null });
  };
  const backend = {
    url: 'http://stub',
    anonKey: 'stub',
    rest: { rpc: (name: string, args: unknown) => answer(`rpc:${name}`, args) },
    auth: {
      signInWithOtp: (args: unknown) => answer('signInWithOtp', args),
      verifyOtp: (args: unknown) => answer('verifyOtp', args),
      signOut: (args: unknown) => answer('signOut', args),
      updateUser: (args: unknown) => answer('updateUser', args),
      signInWithPassword: (args: unknown) => answer('signInWithPassword', args),
      signUp: (args: unknown) => answer('signUp', args),
    },
  } as unknown as Backend;
  return { backend, calls, names: () => calls.map((c) => c.what) };
}

/** The AccountError a call fails with. */
async function failure(p: Promise<unknown>): Promise<AccountError> {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(AccountError);
  return e as AccountError;
}

const offline = new TypeError('Failed to fetch');
const serverError = { message: 'internal error', code: 'unexpected_failure' };

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('window', { location: { origin: 'http://game', pathname: '/' } });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('plain messages (review DEV-8)', () => {
  it('says what didn\'t happen and what to do, and logs the detail', () => {
    expect(requestFailed("Couldn't load your matches", offline).message).toBe(`Couldn't load your matches. ${CHECK_CONNECTION}`);
    expect(requestFailed("Couldn't load your matches", serverError).message).toBe(`Couldn't load your matches. ${OUR_SIDE}`);
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});

describe('changeHandle (AC-14, review QA-2)', () => {
  it('saves a handle the server accepts', async () => {
    const s = stub({ 'rpc:change_handle': { data: 'ok' } });
    await changeHandle(s.backend, 'NewName_1');
    expect(s.calls).toEqual([{ what: 'rpc:change_handle', args: { p_handle: 'NewName_1' } }]);
  });

  it.each([
    ['taken', 'That handle is taken'],
    ['blocked', "That handle isn't allowed"],
    ['format', 'Handles are 3 to 16'],
    ['too_soon', 'less than 24 hours ago'],
  ])('names the handle for "%s"', async (answer, text) => {
    const e = await failure(changeHandle(stub({ 'rpc:change_handle': { data: answer } }).backend, 'NewName_1'));
    expect(e.message).toContain(text);
    expect(e.field).toBe('handle');
  });

  it('checks the format before asking the server', async () => {
    const s = stub({});
    const e = await failure(changeHandle(s.backend, 'no spaces allowed'));
    expect(e.field).toBe('handle');
    expect(s.calls).toEqual([]);
  });

  it("doesn't blame the handle for an answer it doesn't know, or a failed request (review DEV-7)", async () => {
    const odd = await failure(changeHandle(stub({ 'rpc:change_handle': { data: 'what' } }).backend, 'NewName_1'));
    expect(odd.message).toBe(`Couldn't change your handle. ${OUR_SIDE}`);
    expect(odd.field).toBeUndefined();
    const down = await failure(changeHandle(stub({ 'rpc:change_handle': { error: offline } }).backend, 'NewName_1'));
    expect(down.message).toBe(`Couldn't change your handle. ${CHECK_CONNECTION}`);
  });
});

describe('deleting the account (AC-2, review SEC-1, QA-8)', () => {
  it('sends a code that never creates an account', async () => {
    const s = stub({ signInWithOtp: {} });
    await sendDeletionCode(s.backend, 'p@example.com');
    expect(s.calls).toEqual([{ what: 'signInWithOtp', args: { email: 'p@example.com', options: { shouldCreateUser: false } } }]);
  });

  it('asks the player to wait when a code was sent a moment ago', async () => {
    const e = await failure(sendDeletionCode(stub({ signInWithOtp: { error: { code: 'over_email_send_rate_limit', message: 'For security purposes, you can only request this after 42 seconds.' } } }).backend, 'p@example.com'));
    expect(e.message).toBe('A code was sent a moment ago. Wait a minute, then send another.');
  });

  it('checks the code from the email, spaces and all, as an email code', async () => {
    const s = stub({ verifyOtp: {} });
    await confirmDeletionCode(s.backend, 'p@example.com', ' 123 456 ');
    expect(s.calls).toEqual([{ what: 'verifyOtp', args: { email: 'p@example.com', token: '123456', type: 'email' } }]);
  });

  it.each(['', '12345', '1234567', 'abcdef'])('refuses "%s" before asking the server', async (code) => {
    const s = stub({});
    const e = await failure(confirmDeletionCode(s.backend, 'p@example.com', code));
    expect(e.message).toBe('Enter the 6-digit code from the email.');
    expect(e.field).toBe('code');
    expect(s.calls).toEqual([]);
  });

  it('says a wrong or old code is wrong, and an unreachable server is unreachable', async () => {
    const wrong = await failure(confirmDeletionCode(stub({ verifyOtp: { error: { code: 'otp_expired', message: 'Token has expired or is invalid' } } }).backend, 'p@example.com', '123456'));
    expect(wrong.message).toBe("That code isn't right, or it has expired. Check the newest email, or send a new code.");
    expect(wrong.field).toBe('code');
    const down = await failure(confirmDeletionCode(stub({ verifyOtp: { error: offline } }).backend, 'p@example.com', '123456'));
    expect(down.message).toBe(`Couldn't check the code. ${CHECK_CONNECTION}`);
  });

  it('deletes with the typed handle, then clears this browser', async () => {
    const s = stub({ 'rpc:delete_account': {}, signOut: { error: { status: 403, message: 'User not found' } } });
    await deleteAccount(s.backend, 'Player_1');
    expect(s.calls).toEqual([
      { what: 'rpc:delete_account', args: { p_confirm: 'Player_1' } },
      { what: 'signOut', args: { scope: 'local' } },
    ]);
  });

  it('tells a changed handle and an old proof apart, and keeps the session when nothing was deleted', async () => {
    const changed = stub({ 'rpc:delete_account': { error: { message: 'confirmation_mismatch' } } });
    const e1 = await failure(deleteAccount(changed.backend, 'OldName_1'));
    expect(e1).toBeInstanceOf(HandleChanged);
    expect(e1.field).toBe('confirm');
    const stale = stub({ 'rpc:delete_account': { error: { message: 'sign_in_again' } } });
    const e2 = await failure(deleteAccount(stale.backend, 'Player_1'));
    expect(e2).toBeInstanceOf(CodeExpired);
    expect(e2.message).toBe('That code has expired. Send a new one.');
    const down = stub({ 'rpc:delete_account': { error: offline } });
    expect((await failure(deleteAccount(down.backend, 'Player_1'))).message).toBe(`Couldn't delete your account. ${CHECK_CONNECTION}`);
    for (const s of [changed, stale, down]) expect(s.names()).not.toContain('signOut');
  });
});

describe('passwords (review DEV-7, QA-11)', () => {
  it('refuses a short or blank password before asking the server', () => {
    expect(passwordProblem('short')).toBe('Passwords need at least 8 characters.');
    expect(passwordProblem('        ')).toBe("A password can't be only spaces.");
    expect(passwordProblem('correct-horse')).toBeNull();
  });

  it('sends the current password with the new one, or the new one alone', async () => {
    const s = stub({ updateUser: {} });
    await changePassword(s.backend, 'old-password', 'new-password');
    await changePassword(s.backend, '', 'new-password');
    expect(s.calls.map((c) => c.args)).toEqual([{ password: 'new-password', current_password: 'old-password' }, { password: 'new-password' }]);
  });

  it.each([
    [{ code: 'same_password', message: 'New password should be different from the old password.' }, "That's your password already. Choose a new one.", 'password'],
    [{ code: 'weak_password', message: 'Password is known to be weak', reasons: ['pwned'] }, 'That password has turned up in a data leak. Choose another.', 'password'],
    [{ code: 'weak_password', message: 'Password should contain', reasons: ['characters'] }, 'Choose a password with a mix of letters, digits and symbols.', 'password'],
    [{ code: 'weak_password', message: 'Password should be at least 8 characters.', reasons: ['length'] }, 'Passwords need at least 8 characters.', 'password'],
    [{ code: 'current_password_required', message: 'Current password required' }, 'Enter your current password.', 'current'],
    [{ code: 'current_password_invalid', message: 'Invalid current password' }, "That isn't your current password.", 'current'],
    [{ code: 'reauthentication_needed', message: 'Password update requires reauthentication' }, 'You signed in more than a day ago. Sign out and sign in again, then change your password.', undefined],
  ])('names the refusal %o', async (error, text, field) => {
    const e = await failure(changePassword(stub({ updateUser: { error } }).backend, '', 'new-password'));
    expect(e.message).toBe(text);
    expect(e.field).toBe(field);
  });

  it("doesn't call an unknown refusal a length problem (review DEV-7)", async () => {
    const e = await failure(changePassword(stub({ updateUser: { error: { code: 'something_new', message: 'Password whatever' } } }).backend, '', 'new-password'));
    expect(e.message).toBe(`Couldn't change your password. ${OUR_SIDE}`);
  });
});

describe('sign-in, sign-up and sign-out (review UX-16, DEV-9)', () => {
  it('names the field for each refusal', async () => {
    const wrong = await failure(signIn(stub({ signInWithPassword: { error: { code: 'invalid_credentials', message: 'Invalid login credentials' } } }).backend, 'p@example.com', 'x'));
    expect([wrong.message, wrong.field]).toEqual(["That email and password don't match an account.", 'password']);
    const unconfirmed = await failure(signIn(stub({ signInWithPassword: { error: { code: 'email_not_confirmed', message: 'Email not confirmed' } } }).backend, 'p@example.com', 'x'));
    expect(unconfirmed.field).toBe('email');
    const nobody = await failure(sendMagicLink(stub({ signInWithOtp: { error: { code: 'otp_disabled', message: 'Signups not allowed for otp' } } }).backend, 'p@example.com'));
    expect([nobody.message, nobody.field]).toEqual(['No account uses that email. Create one first.', 'email']);
  });

  it('checks the handle and the password before creating an account', async () => {
    const taken = stub({ 'rpc:handle_status': { data: 'taken' } });
    const e = await failure(signUp(taken.backend, 'p@example.com', 'correct-horse', 'Taken_1'));
    expect(e.field).toBe('handle');
    expect(taken.names()).toEqual(['rpc:handle_status']);
    const blank = stub({});
    expect((await failure(signUp(blank.backend, 'p@example.com', '        ', 'Fine_1'))).field).toBe('password');
    expect(blank.calls).toEqual([]);
  });

  it('reports a sign-out that never reached the server', async () => {
    await expect(signOut(stub({ signOut: {} }).backend)).resolves.toBeUndefined();
    const e = await failure(signOut(stub({ signOut: { error: offline } }).backend));
    expect(e.message).toBe(`Couldn't sign you out. ${CHECK_CONNECTION}`);
  });
});
