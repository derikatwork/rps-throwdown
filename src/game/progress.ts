// What a locked fighter asks of the player, in plain language, and how far along they
// are (SPEC.md, "Locked characters in select"): "Win 3 matches in a row", "2 of 5 wins".
// Display only. Unlocks are granted by the database's own copy of the rules after each
// match, never from anything worked out here.
import type { UnlockRule } from './fighter.ts';
import { ROSTER_IDS } from './roster.ts';

/** A player's record, as the database keeps it (public.stats). */
export type PlayerStats = Readonly<{
  wins: number;
  losses: number;
  perfects: number;
  finishers: number;
  bestStreak: number;
  currentStreak: number;
  fightersBeaten: number;
}>;

/** A player with no matches has no stats row yet. */
export const NO_STATS: PlayerStats = Object.freeze({
  wins: 0,
  losses: 0,
  perfects: 0,
  finishers: 0,
  bestStreak: 0,
  currentStreak: 0,
  fightersBeaten: 0,
});

/** "Beat every other fighter": wins over every fighter but one, since you never face your own. */
export const BEAT_ALL = ROSTER_IDS.length - 1;

const matches = (n: number) => (n === 1 ? 'a match' : `${n} matches`);

/** The condition, as the player reads it under a locked fighter. */
export function unlockCondition(rule: UnlockRule): string {
  switch (rule.kind) {
    case 'starter':
      return `Win ${matches(rule.winsIfNotChosen)}`;
    case 'totalWins':
      return `Win ${matches(rule.n)}`;
    case 'perfectWins':
      // "Perfect" is the word the record, the tag and the progress count use (review UX-14).
      return `Win ${rule.n === 1 ? 'a perfect match' : `${rule.n} perfect matches`} (no round lost)`;
    case 'winStreak':
      return `Win ${rule.n} matches in a row`;
    case 'finishersLanded':
      return rule.n === 1 ? 'Land a finisher' : `Land ${rule.n} finishers`;
    case 'beatAll':
      return 'Beat every other fighter at least once';
  }
}

export type Progress = Readonly<{ have: number; need: number; text: string }>;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * How far the player is toward a condition, where it can be counted: "2 of 5 wins".
 * A one-off condition (a single perfect win) has nothing to count, so it gives null.
 * A win streak counts the run the player is on now, since that is what the next win adds to.
 */
export function unlockProgress(rule: UnlockRule, stats: PlayerStats): Progress | null {
  const of = (have: number, need: number, unit: string): Progress => {
    const shown = Math.min(Math.max(0, have), need);
    return Object.freeze({ have: shown, need, text: `${shown} of ${need} ${unit}` });
  };
  switch (rule.kind) {
    case 'starter':
      return of(stats.wins, rule.winsIfNotChosen, plural(rule.winsIfNotChosen, 'win', 'wins'));
    case 'totalWins':
      return of(stats.wins, rule.n, plural(rule.n, 'win', 'wins'));
    case 'perfectWins':
      return rule.n === 1 ? null : of(stats.perfects, rule.n, 'perfect wins');
    case 'winStreak':
      return of(stats.currentStreak, rule.n, 'in a row');
    case 'finishersLanded':
      return rule.n === 1 ? null : of(stats.finishers, rule.n, 'finishers');
    case 'beatAll':
      return of(stats.fightersBeaten, BEAT_ALL, 'fighters beaten');
  }
}

/** Wins as a share of matches played, as a whole percentage, or null before the first match. */
export function winRate(stats: PlayerStats): number | null {
  const played = stats.wins + stats.losses;
  if (played === 0) return null;
  // 100% only with no losses, 0% only with no wins: rounding alone would show 100% for
  // 999 wins and a loss (review QA-3).
  const rate = Math.round((stats.wins / played) * 100);
  if (stats.losses > 0 && stats.wins > 0) return Math.min(99, Math.max(1, rate));
  return rate;
}
