// Matches that end a known way, for milestone 6's check: a finisher fires on a perfect
// win and never on a 3–1 or 3–2. A match's seed decides its opponent, their handle and
// every move the bot makes (newMatch in src/App.tsx), so with the seed fixed these throws
// always give these scores. The e2e tests fix the seed by answering the one request the
// game makes for random numbers; src/game/outcomes.test.ts replays each match against the
// real bot, in the order the arena asks it, to prove the scores.
import type { Move } from '../src/game/types';

export const SEED = 20261216;

export type Outcome = Readonly<{
  /** The player's fighter (the first on the select screen) and their throws in order. */
  player: 'rei';
  moves: readonly Move[];
  /** What the seed gives: the opponent and their handle. */
  opponent: 'ana';
  handle: 'SilentPanda_39';
  /** Rounds won and lost. */
  score: readonly [number, number];
  perfect: boolean;
}>;

const base = { player: 'rei', opponent: 'ana', handle: 'SilentPanda_39' } as const;

export const OUTCOMES = Object.freeze({
  /** Win, tie, win, win: 3–0. A tie doesn't spoil a perfect. */
  perfect: { ...base, moves: ['grapple', 'strike', 'grapple', 'guard'], score: [3, 0], perfect: true },
  /** Win, loss, win, win. */
  threeOne: { ...base, moves: ['grapple', 'grapple', 'guard', 'grapple'], score: [3, 1], perfect: false },
  /** Loss, win, win, loss, win. */
  threeTwo: { ...base, moves: ['strike', 'guard', 'guard', 'strike', 'grapple'], score: [3, 2], perfect: false },
} satisfies Record<string, Outcome>);
