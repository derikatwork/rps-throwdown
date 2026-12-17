// The arena's round flow as a pure state machine. The screen owns the clock and
// dispatches events; this module decides what each event may do, so the races the
// prototype had (input before the round starts, resolving a round twice) can't happen.
//
//   intro ──begin──▶ picking ──(player picked + opponent ready)──▶ pumping ──stall──▶ awaiting
//     ▲                                                              │ throw               │ throw
//     │ tie                                                          ▼                     │
//     ├──────────────────────────── revealed ◀──────────────────── reveal ◀────────────────┘
//     │                                │ win or loss
//     └────────── impactDone ◀──── impact ──impactDone (match over)──▶ over
//                                      │
//                                      └──impactDone (a perfect win)──▶ finisher
//
// A perfect win (3–0, the player's bar still full) ends in the finisher instead of the
// plain match-over beat; nothing else ever reaches it (SPEC, Finishers).
//
// Awaiting: the pumps have finished but whoever runs the rounds hasn't answered yet (a
// slow server). The fighters hold until the opponent's move arrives.
import { createMatch, isPerfect, playExchange, type MatchState } from './engine.ts';
import type { Exchange, Move } from './types.ts';

export type Phase = 'intro' | 'picking' | 'pumping' | 'awaiting' | 'reveal' | 'impact' | 'over' | 'finisher';

export type RoundState = Readonly<{
  match: MatchState;
  phase: Phase;
  /** The player's pick for this exchange, once made. It can't be changed. */
  pick: Move | null;
  /** True when the timer ran out and the engine picked for the player. */
  auto: boolean;
  /**
   * The opponent has decided. Its move is deliberately not stored here: the caller
   * holds it until the throw, so nothing rendered from this state can reveal it early.
   */
  opponentReady: boolean;
  /** The exchange just thrown, from the reveal until the next pick phase. */
  last: Exchange | null;
  /** Exchanges thrown so far in this match, ties included. */
  throws: number;
}>;

export type RoundEvent =
  | { type: 'begin' }
  | { type: 'pick'; move: Move }
  | { type: 'timeout'; move: Move }
  | { type: 'opponentReady' }
  | { type: 'stall' }
  | { type: 'throw'; opponent: Move }
  | { type: 'revealed' }
  | { type: 'impactDone' };

/** A fresh match, or one picked up part-way (a reloaded ranked match), from its intro. */
export function startRounds(match: MatchState = createMatch()): RoundState {
  return Object.freeze({ match, phase: 'intro', pick: null, auto: false, opponentReady: false, last: null, throws: match.history.length });
}

/** Both sides are locked in: start pumping. */
function lockedIn(state: RoundState): RoundState {
  return state.pick !== null && state.opponentReady ? Object.freeze({ ...state, phase: 'pumping' }) : state;
}

/**
 * Apply one event. Events that don't fit the current phase are ignored and the same
 * state object comes back, so callers can tell nothing happened.
 */
export function step(state: RoundState, event: RoundEvent): RoundState {
  switch (event.type) {
    case 'begin':
      if (state.phase !== 'intro') return state;
      return Object.freeze({ ...state, phase: 'picking', pick: null, auto: false, opponentReady: false, last: null });

    case 'pick':
    case 'timeout':
      if (state.phase !== 'picking' || state.pick !== null) return state;
      return lockedIn(Object.freeze({ ...state, pick: event.move, auto: event.type === 'timeout' }));

    case 'opponentReady':
      if (state.phase !== 'picking' || state.opponentReady) return state;
      return lockedIn(Object.freeze({ ...state, opponentReady: true }));

    case 'stall':
      if (state.phase !== 'pumping') return state;
      return Object.freeze({ ...state, phase: 'awaiting' });

    case 'throw': {
      if ((state.phase !== 'pumping' && state.phase !== 'awaiting') || state.pick === null) return state;
      const match = playExchange(state.match, state.pick, event.opponent, { playerAuto: state.auto });
      const last = match.history[match.history.length - 1] ?? null;
      return Object.freeze({ ...state, match, phase: 'reveal', last, throws: state.throws + 1 });
    }

    case 'revealed':
      if (state.phase !== 'reveal' || !state.last) return state;
      return Object.freeze({ ...state, phase: state.last.outcome === 'tie' ? 'intro' : 'impact' });

    case 'impactDone':
      if (state.phase !== 'impact') return state;
      return Object.freeze({ ...state, phase: state.match.status === 'playing' ? 'intro' : isPerfect(state.match) ? 'finisher' : 'over' });
  }
}

/** Whether the player's throw buttons and keys should respond. */
export function canPick(state: RoundState): boolean {
  return state.phase === 'picking' && state.pick === null;
}

/**
 * The moves the screen may show. Each is null (a closed fist) until the throw, so
 * neither pick can be read from the page early (review R4). The finisher shows none:
 * the winner makes their finisher's own fists.
 */
export function shownMoves(state: RoundState): { player: Move | null; opponent: Move | null } {
  const revealed = (state.phase === 'reveal' || state.phase === 'impact' || state.phase === 'over') && state.last;
  return revealed ? { player: state.last!.player, opponent: state.last!.opponent } : { player: null, opponent: null };
}
