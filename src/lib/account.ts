// The account page's data and controls (SPEC.md, "The account page"): the per-fighter
// record, the last ten matches, changing the handle and deleting the account. Reads go
// through row-level security, so a player only ever sees their own rows. Changes go
// through database functions that act on the signed-in player alone. Every row is checked
// before the page draws it, as profile.ts does: an unknown fighter id is dropped.
import { isFighterId, type FighterId } from '../game/roster';
import { AccountError, handleFormatOk, handleStatusMessage, type HandleStatus } from './profile';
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

const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);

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
  if (records.error) throw new AccountError(`Couldn't load your fighters' records: ${records.error.message}`);
  if (recent.error) throw new AccountError(`Couldn't load your matches: ${recent.error.message}`);
  return Object.freeze({ records: Object.freeze(toRecords(records.data)), recent: Object.freeze(toRecent(recent.data)) });
}

/** A new handle. The server checks the format, the word list and whether it's free. */
export async function changeHandle(backend: Backend, handle: string): Promise<void> {
  if (!handleFormatOk(handle)) throw new AccountError(handleStatusMessage('format')!);
  const { data, error } = await backend.rest.rpc('change_handle', { p_handle: handle });
  if (error) throw new AccountError(`Couldn't change your handle: ${error.message}`);
  const status: HandleStatus = data === 'ok' || data === 'blocked' || data === 'taken' ? data : 'format';
  const problem = handleStatusMessage(status);
  if (problem) throw new AccountError(problem);
}

/**
 * Delete the account and everything in it: the profile, the record, the fighters, every
 * match and any match still being played. The server takes a fresh sign-in (review R1),
 * so this signs in again with the password first; it also checks the typed handle. Then
 * it removes the sign-in, so the session this browser holds is dead; it is cleared here.
 */
export async function deleteAccount(backend: Backend, email: string, password: string, typedHandle: string): Promise<void> {
  if (!password) throw new AccountError('Enter your password.');
  const signIn = await backend.auth.signInWithPassword({ email, password });
  if (signIn.error) {
    if (/invalid login credentials/i.test(signIn.error.message)) throw new AccountError("That isn't your password.");
    throw new AccountError(`Couldn't check your password: ${signIn.error.message}`);
  }
  const { error } = await backend.rest.rpc('delete_account', { p_confirm: typedHandle });
  if (error) {
    if (error.message === 'confirmation_mismatch') throw new AccountError('Type your handle exactly as it appears to confirm.');
    if (error.message === 'sign_in_again') throw new AccountError('Sign in again, then delete your account.');
    throw new AccountError(`Couldn't delete your account: ${error.message}`);
  }
  // The server has already ended the session: only this browser's copy is left to clear.
  await backend.auth.signOut({ scope: 'local' });
}
