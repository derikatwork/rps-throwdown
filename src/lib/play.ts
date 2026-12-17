// Ranked matches: the browser side of the play Edge Function
// (docs/design/server-rounds.md). ServerAuthority is the arena's RoundAuthority for a
// signed-in player. It sends each pick to the server, checks the answer against the seal
// the server sent before the pick, and hands the arena the bot's move. It never knows the
// bot's move before the throw, and it never reports a result: the server records the
// match itself on the deciding throw.
import { RoundRefused, type RoundAuthority, type ThrowAnswer } from '../game/authority';
import { THINKING_MAX_MS, THINKING_MIN_MS } from '../game/bots';
import { verifyCommitment } from '../game/commit';
import { MAX_HEALTH } from '../game/engine';
import { resolve } from '../game/resolve';
import { freshSeed, pickOne, randomInt, seededRng } from '../game/rng';
import { isFighterId } from '../game/roster';
import { MOVES, type Exchange, type Move, type Rng } from '../game/types';
import type { FinalResult, NextThrow, ResumeAnswer, StartAnswer, ThrowAnswerWire } from '../server/play';
import type { Backend } from './supabase';

/** A refusal or failure from the play function, with its HTTP status and code. */
export class PlayCallError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterMs: number | null;
  constructor(status: number, code: string, message: string, retryAfterMs: number | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

/** How long one call may take before it counts as dropped. */
const CALL_TIMEOUT_MS = 6000;
/** Waits before each retry of a dropped throw: about 5 seconds in all (design, failures). */
export const RETRY_DELAYS_MS: readonly number[] = Object.freeze([500, 1500, 3000]);

async function call<T>(backend: Backend, body: unknown): Promise<T> {
  const { data } = await backend.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new PlayCallError(401, 'not_signed_in', 'Sign in to play a ranked match.');
  let res: Response;
  try {
    res = await fetch(`${backend.url}/functions/v1/play`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, apikey: backend.anonKey, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
  } catch {
    throw new PlayCallError(0, 'network', "Couldn't reach the server.");
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string; message?: string; retryAfterMs?: number }) | null;
  if (!res.ok || !json) {
    throw new PlayCallError(res.status, json?.error ?? 'server_error', json?.message ?? `The server answered ${res.status}.`, json?.retryAfterMs ?? null);
  }
  return json;
}

/** Worth sending again: the request may never have arrived, or the server stumbled. */
function retryable(e: unknown): boolean {
  return e instanceof PlayCallError && (e.status === 0 || e.status >= 500);
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Start a ranked match. The server chooses the opponent, their handle and the tier. */
export async function startRanked(backend: Backend, fighter: string, rematch: boolean): Promise<StartAnswer> {
  const answer = await call<StartAnswer>(backend, { action: 'start', fighter, rematch });
  checkMatch(answer.match);
  return answer;
}

/** The player's live match, if one was left mid-way (a reload or a lost connection). */
export async function resumeRanked(backend: Backend): Promise<ResumeAnswer> {
  const answer = await call<ResumeAnswer>(backend, { action: 'resume' });
  if (answer.live) {
    checkMatch(answer.live);
    for (const e of answer.live.history) if (!isMove(e.player) || !isMove(e.opponent)) throw new Error('The server sent an unknown move');
  }
  return answer;
}

/** Fighter ids from the server are checked before anything is drawn (milestone 5 review, R3). */
function checkMatch(m: { fighter: unknown; opponent: unknown; id: unknown; handle: unknown }): void {
  if (!isFighterId(m.fighter) || !isFighterId(m.opponent) || typeof m.id !== 'string' || typeof m.handle !== 'string') {
    throw new Error('The server sent a match the game does not know how to draw');
  }
}

const isMove = (m: unknown): m is Move => typeof m === 'string' && (MOVES as readonly string[]).includes(m);

export class ServerAuthority implements RoundAuthority {
  readonly ranked = true;
  readonly matchId: string;
  readonly #backend: Backend;
  readonly #rng: Rng;
  /** The seal for each throw the server has promised a move for. */
  readonly #seals = new Map<number, string>();
  readonly #answers = new Map<number, Promise<ThrowAnswer>>();
  #health: { player: number; opponent: number };
  #final: FinalResult | null = null;

  constructor(backend: Backend, matchId: string, next: NextThrow, history: readonly Exchange[] = [], rng: Rng = seededRng(freshSeed())) {
    this.#backend = backend;
    this.matchId = matchId;
    this.#rng = rng;
    this.#seals.set(next.n, next.commitment);
    const lost = history.filter((e) => e.outcome === 'loss').length;
    const won = history.filter((e) => e.outcome === 'win').length;
    this.#health = { player: MAX_HEALTH - lost, opponent: MAX_HEALTH - won };
  }

  /** The server committed to its move when it sent this throw's seal. */
  open(): Promise<void> {
    return Promise.resolve();
  }

  play(n: number, pick: Move, auto: boolean): Promise<ThrowAnswer> {
    const known = this.#answers.get(n);
    if (known) return known;
    const answer = this.#send(n, pick, auto);
    this.#answers.set(n, answer);
    // A throw that failed can be sent again: the server gives the same pick the same answer.
    answer.catch(() => this.#answers.delete(n));
    return answer;
  }

  /** The recorded result, once the deciding throw has been answered. */
  final(): FinalResult | null {
    return this.#final;
  }

  thinkingDelayMs(): number {
    return randomInt(this.#rng, THINKING_MIN_MS, THINKING_MAX_MS);
  }

  autoMove(): Move {
    return pickOne(this.#rng, MOVES);
  }

  async #send(n: number, pick: Move, auto: boolean): Promise<ThrowAnswer> {
    const seal = this.#seals.get(n);
    if (!seal) throw new Error(`No seal for throw ${n}`);
    const body = { action: 'throw', match: this.matchId, n, pick, auto };
    let answer: ThrowAnswerWire | null = null;
    for (let attempt = 0; answer === null; attempt++) {
      try {
        answer = await call<ThrowAnswerWire>(this.#backend, body);
      } catch (e) {
        if (e instanceof PlayCallError && e.code === 'too_fast' && attempt < 5) {
          await sleep(e.retryAfterMs ?? 1500);
        } else if (retryable(e) && attempt < RETRY_DELAYS_MS.length) {
          await sleep(RETRY_DELAYS_MS[attempt]!);
        } else if (e instanceof PlayCallError && !retryable(e) && e.code !== 'too_fast') {
          // The server said no (the match is over, the session ended): no retry will help.
          throw new RoundRefused(e.message);
        } else {
          throw e;
        }
      }
    }
    await this.#check(n, pick, seal, answer);
    if (answer.next) this.#seals.set(answer.next.n, answer.next.commitment);
    this.#final = answer.final;
    return Object.freeze({ opponent: answer.opponent });
  }

  /** The answer must keep the seal's promise and add up: the 3×3 rule and both health bars. */
  async #check(n: number, pick: Move, seal: string, a: ThrowAnswerWire): Promise<void> {
    if (a.n !== n || !isMove(a.opponent)) throw new RoundRefused('The server answered a different throw.');
    if (!(await verifyCommitment(seal, this.matchId, n, a.opponent, a.nonce))) {
      throw new RoundRefused("The server's move doesn't match the seal it sent before your pick.");
    }
    const outcome = resolve(pick, a.opponent);
    const health = {
      player: this.#health.player - (outcome === 'loss' ? 1 : 0),
      opponent: this.#health.opponent - (outcome === 'win' ? 1 : 0),
    };
    const over = health.player === 0 || health.opponent === 0;
    if (a.outcome !== outcome || a.health.player !== health.player || a.health.opponent !== health.opponent || over !== (a.final !== null) || (!over && !a.next)) {
      throw new RoundRefused("The server's answer doesn't add up.");
    }
    this.#health = health;
  }
}
