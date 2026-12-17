// The roster as game data: ids, how each fighter's bot throws, and how each is
// unlocked. No drawings, so the play Edge Function can import it on Deno. The fighter
// records in src/fighters carry the same fields for the screens; roster.test.ts fails
// if they, this file or the database's copy of the unlock rules ever disagree.
import type { PersonalityStyle } from './bots.ts';
import type { UnlockRule } from './fighter.ts';

/** Every fighter, starters first, in the spec's order. */
export const ROSTER_IDS = Object.freeze(['rei', 'nok', 'jiwoo', 'ana', 'meilin', 'dmitri', 'tetsuya', 'ravi'] as const);

export type FighterId = (typeof ROSTER_IDS)[number];

/** The three a new account chooses between. */
export const STARTER_IDS: readonly FighterId[] = Object.freeze(['rei', 'nok', 'jiwoo'] as const);

export type RosterRules = Readonly<{ personality: PersonalityStyle; unlock: UnlockRule }>;

export const ROSTER_RULES: Readonly<Record<FighterId, RosterRules>> = Object.freeze({
  rei: Object.freeze({ personality: 'striker', unlock: Object.freeze({ kind: 'starter', winsIfNotChosen: 2 }) }),
  nok: Object.freeze({ personality: 'striker', unlock: Object.freeze({ kind: 'starter', winsIfNotChosen: 3 }) }),
  jiwoo: Object.freeze({ personality: 'striker', unlock: Object.freeze({ kind: 'starter', winsIfNotChosen: 4 }) }),
  ana: Object.freeze({ personality: 'evasive', unlock: Object.freeze({ kind: 'totalWins', n: 5 }) }),
  meilin: Object.freeze({ personality: 'structure', unlock: Object.freeze({ kind: 'perfectWins', n: 1 }) }),
  dmitri: Object.freeze({ personality: 'grappler', unlock: Object.freeze({ kind: 'winStreak', n: 3 }) }),
  tetsuya: Object.freeze({ personality: 'pressure', unlock: Object.freeze({ kind: 'finishersLanded', n: 5 }) }),
  ravi: Object.freeze({ personality: 'grappler', unlock: Object.freeze({ kind: 'beatAll' }) }),
} satisfies Record<FighterId, RosterRules>);

/** True for one of the eight ids. Use it on any id that arrives from outside the code. */
export function isFighterId(id: unknown): id is FighterId {
  return typeof id === 'string' && (ROSTER_IDS as readonly string[]).includes(id);
}
