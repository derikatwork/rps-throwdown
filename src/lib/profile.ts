// The signed-in player's profile and unlocks, read through row-level security: the
// browser can see its own rows and no one else's. The only write it can make is the
// one-time starter pick, through the choose_starter function. Everything that arrives
// from the database is checked against the roster before the screens draw it
// (milestone 5 review, R3): an unknown fighter id is dropped, never drawn.
import type { Backend } from './supabase';
import { NO_STATS, type PlayerStats } from '../game/progress';
import { isFighterId, type FighterId } from '../game/roster';

export type Profile = Readonly<{
  id: string;
  handle: string;
  /** Null until the first-run pick. */
  starterId: FighterId | null;
  createdAt: string;
  /** Unlocked fighters, starter included. */
  unlocked: readonly FighterId[];
  /** The player's record, for progress toward each locked fighter. */
  stats: PlayerStats;
}>;

/** A failure worth showing the player, in a sentence they can act on. */
export class AccountError extends Error {}

export async function loadProfile(backend: Backend): Promise<Profile | null> {
  const [profile, unlocks, stats] = await Promise.all([
    backend.rest.from('profiles').select('id, handle, starter_id, created_at').maybeSingle(),
    backend.rest.from('unlocks').select('fighter_id'),
    backend.rest.from('stats').select('wins, losses, perfects, finishers, best_streak, current_streak, fighters_beaten').maybeSingle(),
  ]);
  if (profile.error) throw new AccountError(`Couldn't load your profile: ${profile.error.message}`);
  if (unlocks.error) throw new AccountError(`Couldn't load your fighters: ${unlocks.error.message}`);
  if (stats.error) throw new AccountError(`Couldn't load your record: ${stats.error.message}`);
  const row = profile.data as { id: string; handle: string; starter_id: string | null; created_at: string } | null;
  if (!row) return null;
  const unlocked = (unlocks.data as { fighter_id: unknown }[]).map((u) => u.fighter_id).filter(isFighterId);
  return Object.freeze({
    id: row.id,
    handle: row.handle,
    starterId: isFighterId(row.starter_id) ? row.starter_id : null,
    createdAt: row.created_at,
    unlocked: Object.freeze(unlocked),
    stats: toStats(stats.data),
  });
}

/** A count from the database, or 0 for anything that isn't a whole number of at least 0. */
const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);

/** The stats row, or no record at all for a player who hasn't finished a match. */
export function toStats(row: unknown): PlayerStats {
  if (!row || typeof row !== 'object') return NO_STATS;
  const r = row as Record<string, unknown>;
  return Object.freeze({
    wins: count(r.wins),
    losses: count(r.losses),
    perfects: count(r.perfects),
    finishers: count(r.finishers),
    bestStreak: count(r.best_streak),
    currentStreak: count(r.current_streak),
    fightersBeaten: count(r.fighters_beaten),
  });
}

/** The one-time starter pick. The server refuses a second pick and anything but a starter. */
export async function chooseStarter(backend: Backend, fighterId: FighterId): Promise<void> {
  const { error } = await backend.rest.rpc('choose_starter', { p_fighter: fighterId });
  if (!error) return;
  if (error.message === 'starter_already_chosen') throw new AccountError('You have already picked your starter.');
  if (error.message === 'not_a_starter') throw new AccountError('Pick Rei, Nok or Ji-woo.');
  throw new AccountError(`Couldn't save your pick: ${error.message}`);
}

/* ---------------------------------------------------------------- handles */

export type HandleStatus = 'ok' | 'format' | 'blocked' | 'taken';

export const HANDLE_RULE = '3 to 16 letters, digits or underscores';

/** The format check, run in the browser for instant feedback. The server checks again. */
export function handleFormatOk(handle: string): boolean {
  return /^[A-Za-z0-9_]{3,16}$/.test(handle);
}

/** Whether the server will take a handle: its format, its word list and whether it's free. */
export async function handleStatus(backend: Backend, handle: string): Promise<HandleStatus> {
  if (!handleFormatOk(handle)) return 'format';
  const { data, error } = await backend.rest.rpc('handle_status', { p_handle: handle });
  if (error) throw new AccountError(`Couldn't check that handle: ${error.message}`);
  return data === 'ok' || data === 'blocked' || data === 'taken' ? data : 'format';
}

export function handleStatusMessage(status: HandleStatus): string | null {
  switch (status) {
    case 'ok':
      return null;
    case 'format':
      return `Handles are ${HANDLE_RULE}.`;
    case 'blocked':
      return "That handle isn't allowed. Try another.";
    case 'taken':
      return 'That handle is taken. Try another.';
  }
}
