// The play Edge Function: the server runs a signed-in player's match
// (docs/design/server-rounds.md). This file is its whole logic, with no Deno APIs, so
// Vitest can run it as well as Deno; supabase/functions/play/index.ts only wires it to
// Deno.serve and the environment.
//
// The browser sends one pick per throw. The bot's move for that throw was decided, and
// sealed, before the pick arrived; the answer reveals it with the outcome, both health
// values and the seal for the next throw. Every write happens in one Postgres function
// call (play_start or play_throw), which checks the throw again before it stores it, and
// the deciding throw records the match there too. The browser never holds the bot's next
// move and never reports a result.
import { PERSONALITIES, TIERS, botHandle, buildBotContext, chooseMove, pickBotFighter, tierFor, type TierName } from '../game/bots.ts';
import { commitment, randomNonce } from '../game/commit.ts';
import { resolve } from '../game/resolve.ts';
import { cryptoRng } from '../game/rng.ts';
import { ROSTER_IDS, ROSTER_RULES, isFighterId, type FighterId } from '../game/roster.ts';
import { MOVES, type Exchange, type Move, type Outcome } from '../game/types.ts';

/* --------------------------------------------------------------- the wire */

export type PlayRequest =
  | { action: 'start'; fighter: string; rematch?: boolean }
  | { action: 'throw'; match: string; n: number; pick: Move; auto: boolean }
  | { action: 'resume' };

/** The seal for the next throw. Its move stays on the server until the pick arrives. */
export type NextThrow = Readonly<{ n: number; commitment: string }>;

export type StartAnswer = Readonly<{
  match: Readonly<{ id: string; fighter: FighterId; opponent: FighterId; handle: string; tier: TierName }>;
  next: NextThrow;
  /** A live match this start forfeited, if there was one. It counted as a loss. */
  forfeited: string | null;
}>;

export type FinalResult = Readonly<{
  result: 'win' | 'loss';
  roundsWon: number;
  roundsLost: number;
  perfect: boolean;
  finisherLanded: boolean;
  /** Fighters this match unlocked, in roster order. */
  unlocked: readonly FighterId[];
}>;

export type ThrowAnswerWire = Readonly<{
  n: number;
  opponent: Move;
  /** Reveals the seal sent for this throw. */
  nonce: string;
  outcome: Outcome;
  health: Readonly<{ player: number; opponent: number }>;
  next: NextThrow | null;
  final: FinalResult | null;
}>;

export type ResumeAnswer = Readonly<{
  live: Readonly<{
    id: string;
    fighter: FighterId;
    opponent: FighterId;
    handle: string;
    tier: TierName;
    history: readonly Exchange[];
    next: NextThrow;
  }> | null;
  /** A live match that sat idle too long and was recorded as a loss instead. */
  expired: string | null;
}>;

/** A refusal the browser can act on: an HTTP status, a stable code and a sentence. */
export class PlayError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** What the database's refusals mean to the player. Anything else is a server error. */
const DB_REFUSALS: Readonly<Record<string, [number, string]>> = Object.freeze({
  fighter_locked: [403, "That fighter isn't unlocked on this account yet."],
  no_profile: [403, 'This account has no profile.'],
  no_live_match: [404, 'There is no match in progress with that id.'],
  match_over: [409, 'That match is already over.'],
  out_of_order: [409, 'That throw is out of order.'],
  pick_mismatch: [409, 'That throw was already made with a different pick.'],
  too_fast: [429, 'That came in faster than the game can play. Wait a moment and try again.'],
  too_many_throws: [409, 'This match has gone on too long.'],
  bad_pick: [400, 'Pick rock, paper or scissors.'],
});

/** How long the browser should wait after a too_fast refusal. Matches the database's limit on throws and starts. */
export const MIN_THROW_GAP_MS = 1500;

/* ------------------------------------------------------------- the database */

export interface PlayDb {
  rpc<T>(name: string, args: Record<string, unknown>): Promise<T>;
}

type LiveRow = {
  id: string;
  fighter_id: string;
  opponent_fighter_id: string;
  opponent_handle: string;
  tier: string;
  history: StoredThrow[];
  player_health: number;
  opponent_health: number;
  pending_move: string;
  pending_nonce: string;
};

type StoredThrow = { n: number; player: Move; opponent: Move; outcome: Outcome; auto: boolean; nonce: string };

type ThrowRow = {
  entry: StoredThrow;
  health: { player: number; opponent: number };
  pending?: { move: Move; nonce: string };
  final?: {
    result: 'win' | 'loss';
    rounds_won: number;
    rounds_lost: number;
    perfect: boolean;
    finisher_landed: boolean;
    unlocked: string[] | null;
  };
};

type Context = {
  starter: string | null;
  unlocked: string[];
  completed: number;
  live: boolean;
  last: { fighter: string; opponent: string; handle: string } | null;
};

/** PostgREST, as the service role. The key never leaves the function's environment. */
export function postgrestDb(url: string, serviceKey: string, fetchFn: typeof fetch = fetch): PlayDb {
  return {
    async rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
      const res = await fetchFn(`${url}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: { ...serviceHeaders(serviceKey), 'content-type': 'application/json' },
        body: JSON.stringify(args),
      });
      const text = await res.text();
      if (!res.ok) {
        const message = parseJson<{ message?: string }>(text)?.message ?? '';
        const refusal = DB_REFUSALS[message];
        if (refusal) throw new PlayError(refusal[0], message, refusal[1]);
        throw new Error(`${name} failed with ${res.status}: ${text.slice(0, 300)}`);
      }
      return (text ? JSON.parse(text) : null) as T;
    },
  };
}

/** The new secret keys go in apikey alone; the older service-role JWT also as a bearer token. */
function serviceHeaders(key: string): Record<string, string> {
  return key.startsWith('sb_secret_') ? { apikey: key } : { apikey: key, authorization: `Bearer ${key}` };
}

/** The signed-in user behind a session token, asked of Supabase Auth itself, or null. */
export async function userFromToken(url: string, serviceKey: string, token: string, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const res = await fetchFn(`${url}/auth/v1/user`, { headers: { apikey: serviceKey, authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const user = parseJson<{ id?: unknown }>(await res.text());
  return typeof user?.id === 'string' && UUID.test(user.id) ? user.id : null;
}

/* ---------------------------------------------------------------- actions */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isMove = (m: unknown): m is Move => typeof m === 'string' && (MOVES as readonly string[]).includes(m);
const isTier = (t: unknown): t is TierName => t === 'novice' || t === 'veteran' || t === 'master';

/** Check a request body's shape. Anything unexpected is refused before the database sees it. */
export function parseRequest(body: unknown): PlayRequest {
  const bad = (why: string) => new PlayError(400, 'bad_request', why);
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw bad('Send a JSON object.');
  const b = body as Record<string, unknown>;
  switch (b.action) {
    case 'start':
      if (typeof b.fighter !== 'string') throw bad('Name a fighter.');
      if (b.rematch !== undefined && typeof b.rematch !== 'boolean') throw bad('rematch is true or false.');
      return { action: 'start', fighter: b.fighter, rematch: b.rematch === true };
    case 'throw':
      if (typeof b.match !== 'string' || !UUID.test(b.match)) throw bad('Name the match.');
      if (typeof b.n !== 'number' || !Number.isInteger(b.n) || b.n < 1 || b.n > 100) throw bad('Number the throw from 1.');
      if (!isMove(b.pick)) throw bad('Pick rock, paper or scissors.');
      if (b.auto !== undefined && typeof b.auto !== 'boolean') throw bad('auto is true or false.');
      return { action: 'throw', match: b.match.toLowerCase(), n: b.n, pick: b.pick, auto: b.auto === true };
    case 'resume':
      return { action: 'resume' };
    default:
      throw bad('Unknown action.');
  }
}

export async function handleRequest(db: PlayDb, user: string, req: PlayRequest): Promise<StartAnswer | ThrowAnswerWire | ResumeAnswer> {
  switch (req.action) {
    case 'start':
      return start(db, user, req.fighter, req.rematch === true);
    case 'throw':
      return playThrow(db, user, req.match, req.n, req.pick, req.auto);
    case 'resume':
      return resume(db, user);
  }
}

/**
 * Start a match: the server picks the opponent, the handle and the tier, and the bot's
 * first move, then stores the live match. Any match the player left unfinished is
 * forfeited in the same step (D2).
 */
export async function start(db: PlayDb, user: string, fighter: string, rematch: boolean): Promise<StartAnswer> {
  const ctx = await db.rpc<Context | null>('play_context', { p_user: user });
  if (!ctx) throw new PlayError(403, 'no_profile', 'This account has no profile.');
  if (!ctx.starter) throw new PlayError(409, 'no_starter', 'Pick your starter first.');
  if (!isFighterId(fighter) || !ctx.unlocked.includes(fighter)) {
    throw new PlayError(403, 'fighter_locked', "That fighter isn't unlocked on this account yet.");
  }

  const rng = cryptoRng();
  // A rematch faces the last match's opponent again, as the browser's rematch does. The
  // server looks it up: the browser never names an opponent.
  const last = ctx.last;
  const again = rematch && last && last.fighter === fighter && isFighterId(last.opponent) && last.opponent !== fighter;
  const opponent = (again ? last.opponent : pickBotFighter(rng, ROSTER_IDS, fighter)) as FighterId;
  const handle = again ? last.handle : botHandle(rng);

  // Tier from the account's match count. A live match about to be forfeited counts.
  const locked = ROSTER_IDS.filter((id) => !ctx.unlocked.includes(id));
  const tier = tierFor(ctx.completed + (ctx.live ? 1 : 0), locked.length === 1 && locked[0] === opponent);
  const move = chooseMove(buildBotContext(tier, [], PERSONALITIES[ROSTER_RULES[opponent].personality], rng));
  const nonce = randomNonce();

  const row = await db.rpc<{ id: string; forfeited: string | null }>('play_start', {
    p_user: user,
    p_fighter: fighter,
    p_opponent: opponent,
    p_handle: handle,
    p_tier: tier.name,
    p_move: move,
    p_nonce: nonce,
  });
  return Object.freeze({
    match: Object.freeze({ id: row.id, fighter, opponent, handle, tier: tier.name }),
    next: Object.freeze({ n: 1, commitment: await commitment(row.id, 1, move, nonce) }),
    forfeited: row.forfeited,
  });
}

/**
 * Play throw n. The bot's move for it is the one already stored and sealed. If the match
 * goes on, the bot decides its next move now, from the completed throws only, and the
 * answer carries that move's seal.
 */
export async function playThrow(db: PlayDb, user: string, match: string, n: number, pick: Move, auto: boolean): Promise<ThrowAnswerWire> {
  const live = await db.rpc<LiveRow | { expired: string } | null>('play_live', { p_user: user });
  if (live && 'expired' in live) throw new PlayError(409, 'match_over', 'That match sat idle too long and counted as a loss.');

  let nextMove: Move | null = null;
  let nextNonce: string | null = null;
  if (live && live.id === match && n === live.history.length + 1 && isMove(live.pending_move) && isTier(live.tier) && isFighterId(live.opponent_fighter_id)) {
    const outcome = resolve(pick, live.pending_move);
    const playerHealth = live.player_health - (outcome === 'loss' ? 1 : 0);
    const opponentHealth = live.opponent_health - (outcome === 'win' ? 1 : 0);
    if (playerHealth > 0 && opponentHealth > 0) {
      const history: Exchange[] = [...live.history.map(toExchange), { player: pick, opponent: live.pending_move, outcome, playerAuto: auto }];
      const personality = PERSONALITIES[ROSTER_RULES[live.opponent_fighter_id].personality];
      nextMove = chooseMove(buildBotContext(TIERS[live.tier], history, personality, cryptoRng()));
      nextNonce = randomNonce();
    }
  }

  const row = await db.rpc<ThrowRow>('play_throw', {
    p_user: user,
    p_match: match,
    p_n: n,
    p_pick: pick,
    p_auto: auto,
    p_next_move: nextMove,
    p_next_nonce: nextNonce,
  });
  const final = row.final
    ? Object.freeze({
        result: row.final.result,
        roundsWon: row.final.rounds_won,
        roundsLost: row.final.rounds_lost,
        perfect: row.final.perfect,
        finisherLanded: row.final.finisher_landed,
        unlocked: Object.freeze((row.final.unlocked ?? []).filter(isFighterId)),
      })
    : null;
  const next = row.pending && !final ? Object.freeze({ n: n + 1, commitment: await commitment(match, n + 1, row.pending.move, row.pending.nonce) }) : null;
  return Object.freeze({
    n,
    opponent: row.entry.opponent,
    nonce: row.entry.nonce,
    outcome: row.entry.outcome,
    health: Object.freeze({ player: row.health.player, opponent: row.health.opponent }),
    next,
    final,
  });
}

/** The player's live match, to pick up after a reload, with the seal for its next throw. */
export async function resume(db: PlayDb, user: string): Promise<ResumeAnswer> {
  const live = await db.rpc<LiveRow | { expired: string } | null>('play_live', { p_user: user });
  if (!live) return Object.freeze({ live: null, expired: null });
  if ('expired' in live) return Object.freeze({ live: null, expired: live.expired });
  if (!isFighterId(live.fighter_id) || !isFighterId(live.opponent_fighter_id) || !isTier(live.tier) || !isMove(live.pending_move)) {
    throw new Error('A live match has a field the game does not know');
  }
  const n = live.history.length + 1;
  return Object.freeze({
    live: Object.freeze({
      id: live.id,
      fighter: live.fighter_id,
      opponent: live.opponent_fighter_id,
      handle: live.opponent_handle,
      tier: live.tier,
      history: Object.freeze(live.history.map(toExchange)),
      next: Object.freeze({ n, commitment: await commitment(live.id, n, live.pending_move, live.pending_nonce) }),
    }),
    expired: null,
  });
}

function toExchange(t: StoredThrow): Exchange {
  return Object.freeze({ player: t.player, opponent: t.opponent, outcome: t.outcome, playerAuto: t.auto === true });
}

/* ------------------------------------------------------------------- HTTP */

export type PlayConfig = Readonly<{
  /** The project URL as the function sees it. */
  url: string;
  /** The service-role (or secret) key, from the function's environment. */
  serviceKey: string;
  fetch?: typeof fetch;
}>;

/**
 * The browser calls this from the game's own origin with its session token, never with
 * cookies, so any origin may ask: a request without a valid session gets nowhere.
 */
const CORS: Readonly<Record<string, string>> = Object.freeze({
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-max-age': '600',
});

/** The largest request body accepted. A throw is well under 200 bytes. */
const MAX_BODY = 2048;

export function createPlayHandler(config: PlayConfig): (req: Request) => Promise<Response> {
  const fetchFn = config.fetch ?? fetch;
  const db = postgrestDb(config.url, config.serviceKey, fetchFn);
  return async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed', message: 'Use POST.' });
    try {
      const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
      const user = token ? await userFromToken(config.url, config.serviceKey, token, fetchFn) : null;
      if (!user) throw new PlayError(401, 'not_signed_in', 'Sign in to play a ranked match.');
      // Refuse an oversized body before reading it, when it says how big it is.
      if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) throw new PlayError(413, 'too_large', 'That request is too large.');
      const text = await req.text();
      if (text.length > MAX_BODY) throw new PlayError(413, 'too_large', 'That request is too large.');
      const answer = await handleRequest(db, user, parseRequest(parseJson(text)));
      return reply(200, answer);
    } catch (e) {
      if (e instanceof PlayError) {
        const extra = e.code === 'too_fast' ? { retryAfterMs: MIN_THROW_GAP_MS } : {};
        return reply(e.status, { error: e.code, message: e.message, ...extra });
      }
      console.error(e);
      return reply(500, { error: 'server_error', message: 'Something went wrong on the server.' });
    }
  };
}

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

function parseJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
