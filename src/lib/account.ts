// The account page's data and controls (SPEC.md, "The account page"): the per-fighter
// record, the last ten matches, changing the handle and deleting the account. Reads go
// through row-level security, so a player only ever sees their own rows. Changes go
// through database functions that act on the signed-in player alone. Every row is checked
// before the page draws it, as profile.ts does: an unknown fighter id is dropped.
import { isFighterId, type FighterId } from '../game/roster';
import { AccountError, isNetworkFailure, requestFailed } from './errors';
import { count, handleFormatOk, handleStatusMessage, type HandleStatus } from './profile';
import type { Backend } from './supabase';

/** Matches played, won and perfect with one fighter. */
export type FighterRecord = Readonly<{ fighterId: FighterId; played: number; won: number; perfects: number }>;

export type RecentMatch = Readonly<{
  seq: number;
  playedAt: string;
  fighterId: FighterId;
  opponentId: FighterId;
  opponentHandle: string;
  result: 'win' | 'loss';
  roundsWon: number;
  roundsLost: number;
  perfect: boolean;
  forfeit: boolean;
}>;

export type AccountPage = Readonly<{ records: readonly FighterRecord[]; recent: readonly RecentMatch[] }>;

/** How many matches the page lists, newest first. */
export const RECENT_MATCHES = 10;

export function toRecords(rows: unknown): FighterRecord[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((r: Record<string, unknown>) =>
    isFighterId(r?.fighter_id) ? [Object.freeze({ fighterId: r.fighter_id, played: count(r.played), won: count(r.won), perfects: count(r.perfects) })] : [],
  );
}

export function toRecent(rows: unknown): RecentMatch[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((r: Record<string, unknown>) => {
    if (!r || !isFighterId(r.fighter_id) || !isFighterId(r.opponent_fighter_id)) return [];
    if (r.result !== 'win' && r.result !== 'loss') return [];
    if (typeof r.played_at !== 'string' || typeof r.opponent_handle !== 'string') return [];
    return [
      Object.freeze({
        seq: count(r.seq),
        playedAt: r.played_at,
        fighterId: r.fighter_id,
        opponentId: r.opponent_fighter_id,
        opponentHandle: r.opponent_handle,
        result: r.result,
        roundsWon: count(r.rounds_won),
        roundsLost: count(r.rounds_lost),
        perfect: r.perfect === true,
        forfeit: r.forfeit === true,
      }),
    ];
  });
}

export async function loadAccountPage(backend: Backend): Promise<AccountPage> {
  const [records, recent] = await Promise.all([
    backend.rest.from('fighter_records').select('fighter_id, played, won, perfects'),
    backend.rest
      .from('matches')
      .select('seq, played_at, fighter_id, opponent_fighter_id, opponent_handle, result, rounds_won, rounds_lost, perfect, forfeit')
      .order('seq', { ascending: false })
      .limit(RECENT_MATCHES),
  ]);
  if (records.error) throw requestFailed("Couldn't load your fighters' records", records.error);
  if (recent.error) throw requestFailed("Couldn't load your matches", recent.error);
  return Object.freeze({ records: Object.freeze(toRecords(records.data)), recent: Object.freeze(toRecent(recent.data)) });
}

/** How long a player waits between handle changes, and how long a freed handle is held (review SEC-3). */
export const HANDLE_COOLDOWN = '24 hours';
export const HANDLE_HOLD_DAYS = 30;

/** A new handle. The server checks the format, the word list, whether it's free and the cool-down. */
export async function changeHandle(backend: Backend, handle: string): Promise<void> {
  if (!handleFormatOk(handle)) throw new AccountError(handleStatusMessage('format')!, 'handle');
  const { data, error } = await backend.rest.rpc('change_handle', { p_handle: handle });
  if (error) throw requestFailed("Couldn't change your handle", error);
  if (data === 'too_soon') throw new AccountError(`You changed your handle less than ${HANDLE_COOLDOWN} ago. Try again later.`, 'handle');
  if (data === 'ok' || data === 'format' || data === 'blocked' || data === 'taken') {
    const problem = handleStatusMessage(data satisfies HandleStatus);
    if (problem) throw new AccountError(problem, 'handle');
    return;
  }
  // An answer this page doesn't know: don't blame the handle (review DEV-7).
  throw requestFailed("Couldn't change your handle", data);
}

/** The emailed code's length: supabase/config.jsonc, auth.email.otp_length. */
export const CODE_LENGTH = 6;

/**
 * The first step of deleting an account: email a one-time code to the account's address.
 * Entering it proves the player holds the inbox, which a browser left signed in doesn't
 * (review SEC-1). It never creates an account.
 */
export async function sendDeletionCode(backend: Backend, email: string): Promise<void> {
  const { error } = await backend.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (!error) return;
  if (error.code === 'over_email_send_rate_limit' || /rate limit|too many|seconds/i.test(error.message)) {
    throw new AccountError('A code was sent a moment ago. Wait a minute, then send another.');
  }
  throw requestFailed("Couldn't send the code", error);
}

/** Thrown when the typed handle no longer matches: the handle changed somewhere else. */
export class HandleChanged extends AccountError {}

/**
 * The second step: check the emailed code. It signs this browser in afresh from the inbox,
 * which the server accepts as proof for 10 minutes. Checked once: a code works only once,
 * so a retry after a changed handle doesn't need another.
 */
export async function confirmDeletionCode(backend: Backend, email: string, code: string): Promise<void> {
  const token = code.replace(/\s/g, '');
  if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(token)) throw new AccountError(`Enter the ${CODE_LENGTH}-digit code from the email.`, 'code');
  const { error } = await backend.auth.verifyOtp({ email, token, type: 'email' });
  if (!error) return;
  if (isNetworkFailure(error)) throw requestFailed("Couldn't check the code", error);
  // A wrong or used code is the player's to fix, not a failure: the browser has already
  // logged the server's refusal.
  throw new AccountError("That code isn't right, or it has expired. Check the newest email, or send a new code.", 'code');
}

/** Thrown when the inbox proof is more than 10 minutes old: the player needs a new code. */
export class CodeExpired extends AccountError {}

/**
 * Delete the account and everything in it: the profile, the record, the fighters, every
 * match and any match still being played. The server deletes only for an inbox sign-in
 * from the last 10 minutes (confirmDeletionCode), and checks the typed handle. The deletion
 * removes every sign-in, so the session this browser holds is dead; its copy is cleared here.
 */
export async function deleteAccount(backend: Backend, typedHandle: string): Promise<void> {
  const { error } = await backend.rest.rpc('delete_account', { p_confirm: typedHandle });
  if (error) {
    if (error.message === 'confirmation_mismatch') throw new HandleChanged('Your handle changed since this page opened. Type the handle shown now to confirm.', 'confirm');
    if (error.message === 'sign_in_again') throw new CodeExpired('That code has expired. Send a new one.', 'code');
    throw requestFailed("Couldn't delete your account", error);
  }
  // With scope 'local', auth-js clears this browser's copy of the session first, then asks
  // the server to revoke it. The server answers 403, as the user is gone, and auth-js takes
  // that as signed out (milestone 8's Q5, review DEV-11).
  await backend.auth.signOut({ scope: 'local' });
}
