// The play function's logic, with a fake database standing in for Postgres. The
// database's own checks (throw order, rate limit, recording) are tested against a real
// stack in db/; these tests cover what the function decides itself: request shapes, the
// opponent and tier, the seal it sends and what it never sends.
import { describe, expect, it } from 'vitest';
import { verifyCommitment } from '../game/commit';
import { ROSTER_IDS } from '../game/roster';
import { createPlayHandler, parseRequest, playThrow, PlayError, postgrestDb, resume, start, type PlayDb } from './play';

const USER = '11111111-1111-4111-8111-111111111111';
const MATCH = '22222222-2222-4222-8222-222222222222';
const NONCE = 'ab'.repeat(16);

type Call = { name: string; args: Record<string, unknown> };

/** A database that answers each function from a table and remembers what it was asked. */
function fakeDb(answers: Record<string, (args: Record<string, unknown>) => unknown>): PlayDb & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    async rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
      calls.push({ name, args });
      const answer = answers[name];
      if (!answer) throw new Error(`unexpected rpc ${name}`);
      return answer(args) as T;
    },
  };
}

const context = (over: Record<string, unknown> = {}) => ({
  starter: 'rei',
  unlocked: ['rei'],
  completed: 0,
  live: false,
  last: null,
  ...over,
});

const startDb = (ctx: unknown) =>
  fakeDb({
    play_context: () => ctx,
    play_start: () => ({ id: MATCH, forfeited: null }),
  });

describe('parseRequest', () => {
  it('accepts the three actions', () => {
    expect(parseRequest({ action: 'start', fighter: 'rei' })).toEqual({ action: 'start', fighter: 'rei', rematch: false });
    expect(parseRequest({ action: 'start', fighter: 'rei', rematch: true })).toEqual({ action: 'start', fighter: 'rei', rematch: true });
    expect(parseRequest({ action: 'throw', match: MATCH.toUpperCase(), n: 3, pick: 'guard', auto: true })).toEqual({
      action: 'throw',
      match: MATCH,
      n: 3,
      pick: 'guard',
      auto: true,
    });
    expect(parseRequest({ action: 'throw', match: MATCH, n: 1, pick: 'strike' })).toMatchObject({ auto: false });
    expect(parseRequest({ action: 'resume' })).toEqual({ action: 'resume' });
  });

  it.each([
    null,
    [],
    'start',
    {},
    { action: 'record' },
    { action: 'start' },
    { action: 'start', fighter: 7 },
    { action: 'start', fighter: 'rei', rematch: 'yes' },
    { action: 'throw', match: 'not-a-uuid', n: 1, pick: 'strike' },
    { action: 'throw', match: MATCH, n: 0, pick: 'strike' },
    { action: 'throw', match: MATCH, n: 101, pick: 'strike' },
    { action: 'throw', match: MATCH, n: 1.5, pick: 'strike' },
    { action: 'throw', match: MATCH, n: '1', pick: 'strike' },
    { action: 'throw', match: MATCH, n: 1, pick: 'rock' },
    { action: 'throw', match: MATCH, n: 1, pick: 'strike', auto: 1 },
  ])('refuses %j with a 400', (body) => {
    expect(() => parseRequest(body)).toThrow(PlayError);
    try {
      parseRequest(body);
    } catch (e) {
      expect((e as PlayError).status).toBe(400);
    }
  });
});

describe('start', () => {
  it('refuses an account with no profile, no starter or a locked fighter', async () => {
    await expect(start(startDb(null), USER, 'rei', false)).rejects.toMatchObject({ status: 403, code: 'no_profile' });
    await expect(start(startDb(context({ starter: null, unlocked: [] })), USER, 'rei', false)).rejects.toMatchObject({
      status: 409,
      code: 'no_starter',
    });
    await expect(start(startDb(context()), USER, 'ravi', false)).rejects.toMatchObject({ status: 403, code: 'fighter_locked' });
    await expect(start(startDb(context()), USER, 'nobody', false)).rejects.toMatchObject({ status: 403, code: 'fighter_locked' });
  });

  it('never matches the player against their own fighter', async () => {
    for (let i = 0; i < 40; i++) {
      const db = startDb(context());
      const answer = await start(db, USER, 'rei', false);
      expect(answer.match.opponent).not.toBe('rei');
      expect(ROSTER_IDS).toContain(answer.match.opponent);
      expect(answer.match.handle).toMatch(/^[A-Za-z]{2,24}_[0-9]{2}$/);
    }
  });

  it('stores the first move with its nonce and sends only the seal for it', async () => {
    const db = startDb(context());
    const answer = await start(db, USER, 'rei', false);
    const stored = db.calls.find((c) => c.name === 'play_start')!.args;
    expect(stored).toMatchObject({ p_user: USER, p_fighter: 'rei', p_opponent: answer.match.opponent, p_handle: answer.match.handle });
    expect(stored.p_nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(answer.next.n).toBe(1);
    expect(await verifyCommitment(answer.next.commitment, MATCH, 1, stored.p_move as never, stored.p_nonce as string)).toBe(true);
    // Nothing the browser receives names the move or the nonce.
    const wire = JSON.stringify(answer);
    expect(wire).not.toContain(stored.p_nonce as string);
    expect(wire).not.toMatch(/strike|guard|grapple/);
  });

  it('sets the tier from the match count, counting a live match about to be forfeited', async () => {
    const tierOf = async (ctx: unknown) => {
      const db = startDb(ctx);
      await start(db, USER, 'rei', false);
      return db.calls.find((c) => c.name === 'play_start')!.args.p_tier;
    };
    // Rei alone is unlocked, so seven are locked and none is "the last locked fighter".
    expect(await tierOf(context({ completed: 0 }))).toBe('novice');
    expect(await tierOf(context({ completed: 2 }))).toBe('novice');
    expect(await tierOf(context({ completed: 2, live: true }))).toBe('veteran');
    expect(await tierOf(context({ completed: 9 }))).toBe('veteran');
    expect(await tierOf(context({ completed: 10 }))).toBe('master');
  });

  it('plays the last locked fighter at master from the first match', async () => {
    const unlocked = ROSTER_IDS.filter((id) => id !== 'ravi');
    for (let i = 0; i < 30; i++) {
      const db = startDb(context({ unlocked, completed: 0 }));
      const answer = await start(db, USER, 'rei', false);
      expect(answer.match.tier).toBe(answer.match.opponent === 'ravi' ? 'master' : 'novice');
    }
  });

  it('faces the last opponent again on a rematch, and only then', async () => {
    const last = { fighter: 'rei', opponent: 'dmitri', handle: 'GrimMoth_48' };
    for (let i = 0; i < 10; i++) {
      const again = await start(startDb(context({ last })), USER, 'rei', true);
      expect(again.match).toMatchObject({ opponent: 'dmitri', handle: 'GrimMoth_48' });
    }
    // Not a rematch: a fresh draw, which over 40 tries is not always Dmitri.
    const fresh = await Promise.all(Array.from({ length: 40 }, () => start(startDb(context({ last })), USER, 'rei', false)));
    expect(new Set(fresh.map((a) => a.match.opponent)).size).toBeGreaterThan(1);
    // A "rematch" with another fighter, or after a bad row, is a fresh draw too.
    const otherFighter = await start(startDb(context({ last, unlocked: ['rei', 'nok'] })), USER, 'nok', true);
    expect(otherFighter.match.opponent).not.toBe('nok');
    const mirror = await start(startDb(context({ last: { fighter: 'rei', opponent: 'rei', handle: 'X_10' } })), USER, 'rei', true);
    expect(mirror.match.opponent).not.toBe('rei');
  });
});

describe('playThrow', () => {
  const live = (over: Record<string, unknown> = {}) => ({
    id: MATCH,
    fighter_id: 'rei',
    opponent_fighter_id: 'nok',
    opponent_handle: 'GrimMoth_48',
    tier: 'novice',
    history: [],
    player_health: 3,
    opponent_health: 3,
    pending_move: 'guard',
    pending_nonce: NONCE,
    ...over,
  });

  it('decides the next move when the match goes on, and seals it', async () => {
    const db = fakeDb({
      play_live: () => live(),
      play_throw: (args) => ({
        entry: { n: 1, player: 'strike', opponent: 'guard', outcome: 'loss', auto: false, nonce: NONCE },
        health: { player: 2, opponent: 3 },
        pending: { move: args.p_next_move, nonce: args.p_next_nonce },
      }),
    });
    const answer = await playThrow(db, USER, MATCH, 1, 'strike', false);
    const sent = db.calls.find((c) => c.name === 'play_throw')!.args;
    expect(sent).toMatchObject({ p_user: USER, p_match: MATCH, p_n: 1, p_pick: 'strike', p_auto: false });
    expect(['strike', 'guard', 'grapple']).toContain(sent.p_next_move);
    expect(sent.p_next_nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(answer).toMatchObject({ n: 1, opponent: 'guard', nonce: NONCE, outcome: 'loss', health: { player: 2, opponent: 3 }, final: null });
    expect(answer.next?.n).toBe(2);
    expect(await verifyCommitment(answer.next!.commitment, MATCH, 2, sent.p_next_move as never, sent.p_next_nonce as string)).toBe(true);
    expect(JSON.stringify(answer)).not.toContain(sent.p_next_nonce as string);
  });

  it('decides no next move on the deciding throw, and reports the final result', async () => {
    const db = fakeDb({
      play_live: () => live({ history: [{}, {}, {}, {}], player_health: 3, opponent_health: 1, pending_move: 'grapple' }),
      play_throw: () => ({
        entry: { n: 5, player: 'strike', opponent: 'grapple', outcome: 'win', auto: false, nonce: NONCE },
        health: { player: 3, opponent: 0 },
        final: { result: 'win', rounds_won: 3, rounds_lost: 0, perfect: true, finisher_landed: false, unlocked: ['nok', 'not-a-fighter'] },
      }),
    });
    const answer = await playThrow(db, USER, MATCH, 5, 'strike', false);
    const sent = db.calls.find((c) => c.name === 'play_throw')!.args;
    expect(sent.p_next_move).toBeNull();
    expect(sent.p_next_nonce).toBeNull();
    expect(answer.next).toBeNull();
    expect(answer.final).toEqual({ result: 'win', roundsWon: 3, roundsLost: 0, perfect: true, finisherLanded: false, unlocked: ['nok'] });
  });

  it('leaves a replayed or out-of-order throw to the database, deciding nothing', async () => {
    const db = fakeDb({
      play_live: () => live({ history: [{ n: 1, player: 'strike', opponent: 'guard', outcome: 'loss', auto: false, nonce: NONCE }] }),
      play_throw: () => {
        throw new PlayError(409, 'out_of_order', 'That throw is out of order.');
      },
    });
    await expect(playThrow(db, USER, MATCH, 3, 'strike', false)).rejects.toMatchObject({ status: 409, code: 'out_of_order' });
    expect(db.calls.find((c) => c.name === 'play_throw')!.args).toMatchObject({ p_next_move: null, p_next_nonce: null });
  });

  it('refuses a throw for a match that expired', async () => {
    const db = fakeDb({ play_live: () => ({ expired: MATCH }) });
    await expect(playThrow(db, USER, MATCH, 2, 'strike', false)).rejects.toMatchObject({ status: 409, code: 'match_over' });
    expect(db.calls.map((c) => c.name)).toEqual(['play_live']);
  });
});

describe('resume', () => {
  it('returns the live match with the seal for its next throw', async () => {
    const history = [{ n: 1, player: 'strike', opponent: 'guard', outcome: 'loss', auto: true, nonce: NONCE }];
    const db = fakeDb({
      play_live: () => ({
        id: MATCH,
        fighter_id: 'rei',
        opponent_fighter_id: 'nok',
        opponent_handle: 'GrimMoth_48',
        tier: 'veteran',
        history,
        player_health: 2,
        opponent_health: 3,
        pending_move: 'grapple',
        pending_nonce: NONCE,
      }),
    });
    const answer = await resume(db, USER);
    expect(answer.expired).toBeNull();
    expect(answer.live).toMatchObject({ id: MATCH, fighter: 'rei', opponent: 'nok', handle: 'GrimMoth_48', tier: 'veteran' });
    expect(answer.live!.history).toEqual([{ player: 'strike', opponent: 'guard', outcome: 'loss', playerAuto: true }]);
    expect(answer.live!.next.n).toBe(2);
    expect(await verifyCommitment(answer.live!.next.commitment, MATCH, 2, 'grapple', NONCE)).toBe(true);
    // The pending move and nonce stay on the server.
    expect(JSON.stringify(answer)).not.toContain('grapple');
  });

  it('reports no match, or one that expired', async () => {
    expect(await resume(fakeDb({ play_live: () => null }), USER)).toEqual({ live: null, expired: null });
    expect(await resume(fakeDb({ play_live: () => ({ expired: MATCH }) }), USER)).toEqual({ live: null, expired: MATCH });
  });
});

/* ------------------------------------------------------------------- HTTP */

const URL_ = 'http://stack.test';

/** A fetch that plays Supabase Auth and PostgREST for the handler. */
function fakeSupabase(rpc: (name: string, body: Record<string, unknown>) => Response) {
  const seen: { url: string; headers: Headers }[] = [];
  const fetchFn: typeof fetch = async (input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    seen.push({ url, headers });
    if (url === `${URL_}/auth/v1/user`) {
      return headers.get('authorization') === 'Bearer good-token' ? Response.json({ id: USER }) : new Response('{}', { status: 401 });
    }
    const name = url.replace(`${URL_}/rest/v1/rpc/`, '');
    return rpc(name, JSON.parse(String(init?.body ?? '{}')));
  };
  return { fetchFn, seen };
}

const post = (body: unknown, token = 'good-token') =>
  new Request('http://fn.test/play', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('the HTTP handler', () => {
  it('answers a preflight and refuses other methods', async () => {
    const handler = createPlayHandler({ url: URL_, serviceKey: 'sb_secret_x', fetch: fakeSupabase(() => new Response('null')).fetchFn });
    const pre = await handler(new Request('http://fn.test/play', { method: 'OPTIONS' }));
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-headers')).toContain('authorization');
    expect((await handler(new Request('http://fn.test/play'))).status).toBe(405);
  });

  it('refuses a request without a valid session before reading it', async () => {
    const { fetchFn, seen } = fakeSupabase(() => new Response('null'));
    const handler = createPlayHandler({ url: URL_, serviceKey: 'sb_secret_x', fetch: fetchFn });
    const res = await handler(post({ action: 'resume' }, 'stolen'));
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: 'not_signed_in' });
    expect(seen.some((s) => s.url.includes('/rest/'))).toBe(false);
    const none = await handler(new Request('http://fn.test/play', { method: 'POST', body: '{}' }));
    expect(none.status).toBe(401);
  });

  it('refuses an oversized or malformed body', async () => {
    const handler = createPlayHandler({ url: URL_, serviceKey: 'sb_secret_x', fetch: fakeSupabase(() => new Response('null')).fetchFn });
    expect((await handler(post({ action: 'resume', pad: 'x'.repeat(3000) }))).status).toBe(413);
    // A body that says it is too big is refused without being read.
    const claimed = post({ action: 'resume' });
    claimed.headers.set('content-length', '10000000');
    expect((await handler(claimed)).status).toBe(413);
    expect((await handler(post('not json'))).status).toBe(400);
    expect((await handler(post({ action: 'throw', match: MATCH, n: 1, pick: 'rock' }))).status).toBe(400);
  });

  it('answers a resume, with no-store and CORS headers', async () => {
    const handler = createPlayHandler({ url: URL_, serviceKey: 'sb_secret_x', fetch: fakeSupabase(() => new Response('null')).fetchFn });
    const res = await handler(post({ action: 'resume' }));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(await res.json()).toEqual({ live: null, expired: null });
  });

  it('passes on the database refusals, with a wait after too_fast', async () => {
    const live = { id: MATCH, fighter_id: 'rei', opponent_fighter_id: 'nok', opponent_handle: 'GrimMoth_48', tier: 'novice', history: [], player_health: 3, opponent_health: 3, pending_move: 'guard', pending_nonce: NONCE };
    const handler = createPlayHandler({
      url: URL_,
      serviceKey: 'sb_secret_x',
      fetch: fakeSupabase((name) =>
        name === 'play_live' ? Response.json(live) : Response.json({ message: 'too_fast' }, { status: 400 }),
      ).fetchFn,
    });
    const res = await handler(post({ action: 'throw', match: MATCH, n: 1, pick: 'strike' }));
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: 'too_fast', retryAfterMs: 1500 });
  });

  it('hides any other database error behind a 500', async () => {
    const handler = createPlayHandler({
      url: URL_,
      serviceKey: 'sb_secret_x',
      fetch: fakeSupabase(() => Response.json({ message: 'relation "private.secret" does not exist' }, { status: 400 })).fetchFn,
    });
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (e: unknown) => errors.push(e);
    try {
      const res = await handler(post({ action: 'resume' }));
      expect(res.status).toBe(500);
      expect(JSON.stringify(await res.json())).not.toContain('private');
      expect(errors).toHaveLength(1);
    } finally {
      console.error = original;
    }
  });
});

describe('postgrestDb', () => {
  it('sends a secret key as apikey alone, and a legacy key as a bearer token too', async () => {
    const { fetchFn, seen } = fakeSupabase(() => new Response('null'));
    await postgrestDb(URL_, 'sb_secret_abc', fetchFn).rpc('play_live', {});
    expect(seen[0]!.headers.get('apikey')).toBe('sb_secret_abc');
    expect(seen[0]!.headers.has('authorization')).toBe(false);
    await postgrestDb(URL_, 'eyJ.legacy.jwt', fetchFn).rpc('play_live', {});
    expect(seen[1]!.headers.get('authorization')).toBe('Bearer eyJ.legacy.jwt');
  });
});
