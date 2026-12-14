/** The three throws: strike is rock, guard is paper, grapple is scissors. */
export type Move = 'strike' | 'guard' | 'grapple';

export const MOVES: readonly Move[] = Object.freeze(['strike', 'guard', 'grapple'] as const);

/** A round's outcome, always from the player's side. */
export type Outcome = 'win' | 'loss' | 'tie';

/**
 * A random source returning floats in [0, 1). Game code takes one of these as
 * an argument and never calls Math.random itself, so every run can be replayed
 * from a seed.
 */
export type Rng = () => number;

/** One completed throw exchange. Ties are recorded too. */
export type Exchange = Readonly<{
  player: Move;
  opponent: Move;
  outcome: Outcome;
  /** True when the pick timer ran out and the engine threw for the player. */
  playerAuto: boolean;
}>;
