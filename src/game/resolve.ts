import type { Move, Outcome } from './types.ts';

/** Each move mapped to the move it beats. */
export const BEATS: Readonly<Record<Move, Move>> = Object.freeze({
  strike: 'grapple',
  grapple: 'guard',
  guard: 'strike',
});

const COUNTER: Readonly<Record<Move, Move>> = Object.freeze({
  strike: 'guard',
  grapple: 'strike',
  guard: 'grapple',
});

/** The result of throwing `mine` against `theirs`, from `mine`'s side. */
export function resolve(mine: Move, theirs: Move): Outcome {
  if (mine === theirs) return 'tie';
  return BEATS[mine] === theirs ? 'win' : 'loss';
}

/** The move that beats `move`. */
export function counterTo(move: Move): Move {
  return COUNTER[move];
}
