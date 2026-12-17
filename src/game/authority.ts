// Who runs the rounds. The arena never decides an exchange itself: it asks a
// RoundAuthority for the opponent's move once the player has picked.
//
//   LocalAuthority   today's engine and bot, in the browser. Guests and unranked
//                    matches, and the tests. Nothing is saved.
//   ServerAuthority  (src/lib/play.ts) the play Edge Function. The bot's move stays on
//                    the server until the pick arrives, and the server records the result.
//
// The spec's Opponent interface is unchanged: a LocalAuthority wraps one.
import type { Opponent } from './engine.ts';
import type { Exchange, Move, Rng } from './types.ts';
import { autoMove } from './engine.ts';

export type ThrowAnswer = Readonly<{ opponent: Move }>;

/**
 * The authority won't answer this throw, and asking again won't change that: the match
 * is already over, or the answer broke the promise sealed before the pick. Any other
 * failure (a dropped connection) is worth trying again.
 */
export class RoundRefused extends Error {}

export interface RoundAuthority {
  /** True when the result is recorded on the player's account. */
  readonly ranked: boolean;
  /**
   * The picking phase opens with these completed exchanges. The opponent commits to its
   * move now, before the pick, and the promise settles once it has.
   */
  open(history: readonly Exchange[]): Promise<void>;
  /** Throw `n` (1-based, ties included) with the player's pick. Settles with the opponent's move. */
  play(n: number, pick: Move, auto: boolean): Promise<ThrowAnswer>;
  /** How long the opponent appears to think, in ms. */
  thinkingDelayMs(): number;
  /** The pick the engine makes when the timer runs out. */
  autoMove(): Move;
}

/** A bot, or any Opponent, run in the browser. */
export class LocalAuthority implements RoundAuthority {
  readonly ranked = false;
  readonly #opponent: Opponent & { thinkingDelayMs?: () => number };
  readonly #rng: Rng;
  #committed: { history: readonly Exchange[]; move: Promise<Move> } | null = null;
  #answered: { n: number; answer: Promise<ThrowAnswer> } | null = null;

  constructor(opponent: Opponent & { thinkingDelayMs?: () => number }, rng: Rng) {
    this.#opponent = opponent;
    this.#rng = rng;
  }

  open(history: readonly Exchange[]): Promise<void> {
    // An opponent that fails still throws something.
    const move = Promise.resolve()
      .then(() => this.#opponent.chooseMove(history))
      .catch(() => autoMove(this.#rng));
    this.#committed = { history, move };
    return move.then(() => undefined);
  }

  play(n: number, _pick: Move, _auto: boolean): Promise<ThrowAnswer> {
    // Asking again for the same throw gets the same answer, as it does from the server.
    if (this.#answered?.n === n) return this.#answered.answer;
    // The move was chosen in open(), from the history before this throw. Throw n follows
    // n - 1 completed exchanges; anything else is a caller bug.
    const committed = this.#committed;
    if (!committed || committed.history.length !== n - 1) return Promise.reject(new Error(`Throw ${n} was never opened`));
    this.#committed = null;
    const answer = committed.move.then((opponent) => Object.freeze({ opponent }));
    this.#answered = { n, answer };
    return answer;
  }

  thinkingDelayMs(): number {
    return this.#opponent.thinkingDelayMs?.() ?? 0;
  }

  autoMove(): Move {
    return autoMove(this.#rng);
  }
}
