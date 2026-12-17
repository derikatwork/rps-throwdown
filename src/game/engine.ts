import { resolve } from './resolve.ts';
import { pickOne } from './rng.ts';
import { MOVES, type Exchange, type Move, type Rng } from './types.ts';

/** Best of five: first to take three segments off the other side wins. */
export const ROUNDS_TO_WIN = 3;
/** Health segments per side. Losing a round shatters one. */
export const MAX_HEALTH = ROUNDS_TO_WIN;
/** Seconds the player has to pick before the engine throws for them. */
export const PICK_SECONDS = 5;

export type MatchStatus = 'playing' | 'won' | 'lost';

export type MatchState = Readonly<{
  /** 1-based round counter. A tie replays the round, so it does not advance this. */
  round: number;
  playerHealth: number;
  opponentHealth: number;
  /** Every exchange in this match, ties included, oldest first. */
  history: readonly Exchange[];
  status: MatchStatus;
}>;

export type MatchResult = Readonly<{
  result: 'win' | 'loss';
  roundsWon: number;
  roundsLost: number;
  perfect: boolean;
  /** The finisher plays on every perfect win. */
  finisherLanded: boolean;
}>;

/**
 * The other side of a match. Today that is always a bot. A networked player
 * can implement the same method later without changes to the arena, which is
 * why the return type also allows a Promise: the arena awaits it.
 */
export interface Opponent {
  /** Receives completed exchanges only. The player's pick for the current round is never passed in. */
  chooseMove(history: readonly Exchange[]): Move | Promise<Move>;
}

/** An opponent that answers immediately. Bots are synchronous. */
export interface SyncOpponent extends Opponent {
  chooseMove(history: readonly Exchange[]): Move;
}

export function createMatch(): MatchState {
  return Object.freeze({
    round: 1,
    playerHealth: MAX_HEALTH,
    opponentHealth: MAX_HEALTH,
    history: Object.freeze([]) as readonly Exchange[],
    status: 'playing',
  });
}

/** Resolve one exchange and return the next match state. Never mutates `state`. */
export function playExchange(
  state: MatchState,
  player: Move,
  opponent: Move,
  options: { playerAuto?: boolean } = {},
): MatchState {
  if (state.status !== 'playing') throw new Error('The match is already over');

  const outcome = resolve(player, opponent);
  const exchange: Exchange = Object.freeze({ player, opponent, outcome, playerAuto: options.playerAuto ?? false });
  const history = Object.freeze([...state.history, exchange]);

  if (outcome === 'tie') return Object.freeze({ ...state, history });

  const playerHealth = state.playerHealth - (outcome === 'loss' ? 1 : 0);
  const opponentHealth = state.opponentHealth - (outcome === 'win' ? 1 : 0);
  const status: MatchStatus = opponentHealth <= 0 ? 'won' : playerHealth <= 0 ? 'lost' : 'playing';

  return Object.freeze({
    round: status === 'playing' ? state.round + 1 : state.round,
    playerHealth,
    opponentHealth,
    history,
    status,
  });
}

export function roundsWon(state: MatchState): number {
  return MAX_HEALTH - state.opponentHealth;
}

export function roundsLost(state: MatchState): number {
  return MAX_HEALTH - state.playerHealth;
}

/** A perfect is a 3–0 win with every health segment intact. Ties don't break it. */
export function isPerfect(state: MatchState): boolean {
  return state.status === 'won' && state.playerHealth === MAX_HEALTH;
}

export function matchResult(state: MatchState): MatchResult {
  if (state.status === 'playing') throw new Error('The match is still being played');
  const perfect = isPerfect(state);
  return Object.freeze({
    result: state.status === 'won' ? 'win' : 'loss',
    roundsWon: roundsWon(state),
    roundsLost: roundsLost(state),
    perfect,
    finisherLanded: perfect,
  });
}

/** When the pick timer runs out, the engine throws for the player at random. */
export function autoMove(rng: Rng): Move {
  return pickOne(rng, MOVES);
}

/**
 * Play one round synchronously. The opponent commits its move first, from the
 * completed history alone; only then is the player's pick taken. Used by tests
 * and balance simulations. The arena follows the same order with real timing.
 */
export function playRound(
  state: MatchState,
  opponent: SyncOpponent,
  pickPlayerMove: (history: readonly Exchange[]) => Move,
): MatchState {
  const opponentMove = opponent.chooseMove(state.history);
  const playerMove = pickPlayerMove(state.history);
  return playExchange(state, playerMove, opponentMove);
}

/** Play a whole match synchronously. */
export function simulateMatch(
  opponent: SyncOpponent,
  pickPlayerMove: (history: readonly Exchange[]) => Move,
  maxExchanges = 500,
): MatchState {
  let state = createMatch();
  while (state.status === 'playing') {
    if (state.history.length >= maxExchanges) throw new Error(`No result after ${maxExchanges} exchanges`);
    state = playRound(state, opponent, pickPlayerMove);
  }
  return state;
}
