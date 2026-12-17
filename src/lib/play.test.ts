// The browser's side of a ranked match, against a fake play function. ServerAuthority
// must refuse any answer that breaks the seal sent before the pick or doesn't add up,
// retry what may never have arrived, and never retry a refusal.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commitment } from '../game/commit';
import { resolve } from '../game/resolve';
import type { Exchange, Move } from '../game/types';
import type { ThrowAnswerWire } from '../server/play';
import { RoundRefused } from '../game/authority';
import { PlayCallError, ServerAuthority, resumeRanked, startRanked } from './play';
import type { Backend } from './supabase';

const MATCH = '22222222-2222-4222-8222-222222222222';

function backend(token: string | null = 'session-token'): Backend {
  const auth = { getSession: async () => ({ data: { session: token ? { access_token: token } : null } }) };
  return { auth, rest: null, url: 'http://stack.test', anonKey: 'sb_publishable_x' } as unknown as Backend;
}

/** The server's side of one match: the bot's moves, sealed in advance. */
function fakeServer(moves: readonly Move[]) {
  const nonces = moves.map((_, i) => (i + 1).toString(16).padStart(32, '0'));
  const health = { player: 3, opponent: 3 };
  return {
    seal: (n: number) => commitment(MATCH, n, moves[n - 1]!, nonces[n - 1]!),
    async answer(n: number, pick: Move): Promise<ThrowAnswerWire> {
      const opponent = moves[n - 1]!;
      const outcome = resolve(pick, opponent);
      if (outcome === 'loss') health.player--;
      if (outcome === 'win') health.opponent--;
      const over = health.player === 0 || health.opponent === 0;
      return {
        n,
        opponent,
        nonce: nonces[n - 1]!,
        outcome,
        health: { ...health },
        next: over ? null : { n: n + 1, commitment: await commitment(MATCH, n + 1, moves[n]!, nonces[n]!) },
        final: over
          ? { result: health.opponent === 0 ? 'win' : 'loss', roundsWon: 3 - health.opponent, roundsLost: 3 - health.player, perfect: health.player === 3, finisherLanded: false, unlocked: [] }
          : null,
      };
    },
  };
}

type Handler = (body: { n: number; pick: Move }) => Promise<Response> | Response;

/** Route the play function's URL to a handler, counting the calls. */
function serve(handler: Handler) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    expect(String(input)).toBe('http://stack.test/functions/v1/play');
    const headers = new Headers(init?.headers);
    expect(headers.get('authorization')).toBe('Bearer session-token');
    expect(headers.get('apikey')).toBe('sb_publishable_x');
    return handler(JSON.parse(String(init?.body)));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Run a promise while letting the retry waits pass. */
async function settle<T>(p: Promise<T>): Promise<T> {
  const done = p.then(
    (v) => ({ ok: true as const, v }),
    (e: unknown) => ({ ok: false as const, e }),
  );
  for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(1000);
  const r = await done;
  if (!r.ok) throw r.e;
  return r.v;
}

describe('ServerAuthority', () => {
  it('plays a match through, checking every seal, and keeps the final result', async () => {
    const server = fakeServer(['grapple', 'grapple', 'strike', 'grapple', 'grapple']);
    serve(async (b) => Response.json(await server.answer(b.n, b.pick)));
    const authority = new ServerAuthority(backend(), MATCH, { n: 1, commitment: await server.seal(1) });
    expect(authority.ranked).toBe(true);
    // strike beats grapple: win, win, draw, win.
    expect(await authority.play(1, 'strike', false)).toEqual({ opponent: 'grapple' });
    expect(await authority.play(2, 'strike', false)).toEqual({ opponent: 'grapple' });
    expect(await authority.play(3, 'strike', false)).toEqual({ opponent: 'strike' });
    expect(authority.final()).toBeNull();
    expect(await authority.play(4, 'strike', false)).toEqual({ opponent: 'grapple' });
    expect(authority.final()).toMatchObject({ result: 'win', roundsWon: 3, roundsLost: 0, perfect: true });
  });

  it('asks the server once per throw, however often the arena asks', async () => {
    const server = fakeServer(['guard', 'guard']);
    const fetchMock = serve(async (b) => Response.json(await server.answer(b.n, b.pick)));
    const authority = new ServerAuthority(backend(), MATCH, { n: 1, commitment: await server.seal(1) });
    const [a, b] = await Promise.all([authority.play(1, 'grapple', false), authority.play(1, 'grapple', false)]);
    expect(a).toBe(b);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses a move that breaks the seal sent before the pick', async () => {
    const server = fakeServer(['guard', 'guard']);
    serve(async (b) => {
      const honest = await server.answer(b.n, b.pick);
      // The server "changes its mind" to the move that beats the pick.
      return Response.json({ ...honest, opponent: 'strike', outcome: 'loss' });
    });
    const authority = new ServerAuthority(backend(), MATCH, { n: 1, commitment: await server.seal(1) });
    const err = await authority.play(1, 'grapple', false).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RoundRefused);
    expect((err as Error).message).toMatch(/seal/);
  });

  it("refuses an answer whose outcome or health doesn't add up", async () => {
    const server = fakeServer(['guard', 'guard']);
    serve(async (b) => {
      const honest = await server.answer(b.n, b.pick);
      return Response.json({ ...honest, health: { player: 3, opponent: 1 } });
    });
    const authority = new ServerAuthority(backend(), MATCH, { n: 1, commitment: await server.seal(1) });
    await expect(authority.play(1, 'grapple', false)).rejects.toThrow(/add up/);
  });

  it('refuses an answer for another throw, and a throw it holds no seal for', async () => {
    const server = fakeServer(['guard', 'guard']);
    serve(async (b) => Response.json({ ...(await server.answer(b.n, b.pick)), n: 7 }));
    const authority = new ServerAuthority(backend(), MATCH, { n: 1, commitment: await server.seal(1) });
    await expect(authority.play(1, 'grapple', false)).rejects.toThrow(/different throw/);
    await expect(authority.play(5, 'grapple', false)).rejects.toThrow(/No seal/);
  });

  it('counts health from the history when it picks up a resumed match', async () => {
    // Two throws lost already: one more loss ends it.
    const history: Exchange[] = [
      { player: 'guard', opponent: 'grapple', outcome: 'loss', playerAuto: false },
      { player: 'guard', opponent: 'grapple', outcome: 'loss', playerAuto: false },
    ];
    const moves: Move[] = ['grapple', 'grapple', 'grapple', 'grapple'];
    const nonce = 'f'.repeat(32);
    serve(async () =>
      Response.json({
        n: 3,
        opponent: 'grapple',
        nonce,
        outcome: 'loss',
        health: { player: 0, opponent: 3 },
        next: null,
        final: { result: 'loss', roundsWon: 0, roundsLost: 3, perfect: false, finisherLanded: false, unlocked: [] },
      }),
    );
    const authority = new ServerAuthority(backend(), MATCH, { n: 3, commitment: await commitment(MATCH, 3, moves[2]!, nonce) }, history);
    expect(await authority.play(3, 'guard', false)).toEqual({ opponent: 'grapple' });
    expect(authority.final()).toMatchObject({ result: 'loss' });
  });

  it('sends a dropped throw again, and the same pick gets the same answer', async () => {
    const server = fakeServer(['guard', 'guard']);
    let calls = 0;
    const fetchMock = serve(async (b) => {
      calls++;
      if (calls === 1) throw new TypeError('Failed to fetch');
      if (calls === 2) return Response.json({ error: 'server_error' }, { status: 503 });
      return Response.json(await server.answer(b.n, b.pick));
    });
    const authority = new ServerAuthority(backend(), MATCH, { n: 1, commitment: await server.seal(1) });
    expect(await settle(authority.play(1, 'grapple', false))).toEqual({ opponent: 'guard' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('gives up after three retries, then lets the arena try the throw again', async () => {
    const server = fakeServer(['guard', 'guard']);
    let down = true;
    const fetchMock = serve(async (b) => (down ? Response.json({ error: 'server_error' }, { status: 500 }) : Response.json(await server.answer(b.n, b.pick))));
    const authority = new ServerAuthority(backend(), MATCH, { n: 1, commitment: await server.seal(1) });
    const err = await settle(authority.play(1, 'grapple', false)).catch((e: unknown) => e);
    // Not a refusal: the arena offers Try again.
    expect(err).toBeInstanceOf(PlayCallError);
    expect(err).not.toBeInstanceOf(RoundRefused);
    expect(err).toMatchObject({ status: 500 });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    down = false;
    expect(await settle(authority.play(1, 'grapple', false))).toEqual({ opponent: 'guard' });
  });

  it('waits and resends after too_fast, and never resends a refusal', async () => {
    const server = fakeServer(['guard', 'guard']);
    let calls = 0;
    const fetchMock = serve(async (b) => {
      calls++;
      if (calls === 1) return Response.json({ error: 'too_fast', retryAfterMs: 1500 }, { status: 429 });
      return Response.json(await server.answer(b.n, b.pick));
    });
    const authority = new ServerAuthority(backend(), MATCH, { n: 1, commitment: await server.seal(1) });
    expect(await settle(authority.play(1, 'grapple', false))).toEqual({ opponent: 'guard' });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const refusing = serve(() => Response.json({ error: 'pick_mismatch', message: 'That throw was already made with a different pick.' }, { status: 409 }));
    const again = new ServerAuthority(backend(), MATCH, { n: 1, commitment: await server.seal(1) });
    const err = await settle(again.play(1, 'strike', false)).catch((e: unknown) => e);
    // A refusal is final: the arena offers to leave the match, not to try again.
    expect(err).toBeInstanceOf(RoundRefused);
    expect((err as Error).message).toBe('That throw was already made with a different pick.');
    expect(refusing).toHaveBeenCalledTimes(1);
  });

  it('sends nothing without a session', async () => {
    const fetchMock = serve(() => Response.json({}));
    const authority = new ServerAuthority(backend(null), MATCH, { n: 1, commitment: 'x' });
    await expect(authority.play(1, 'strike', false)).rejects.toThrow(RoundRefused);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('startRanked and resumeRanked', () => {
  const match = { id: MATCH, fighter: 'rei', opponent: 'nok', handle: 'GrimMoth_48', tier: 'novice' };

  it('accept a match the game can draw', async () => {
    serve(() => Response.json({ match, next: { n: 1, commitment: 'c' }, forfeited: null }));
    expect((await startRanked(backend(), 'rei', false)).match).toEqual(match);
  });

  it('refuse a fighter or a move the game does not know', async () => {
    serve(() => Response.json({ match: { ...match, opponent: '<img src=x>' }, next: { n: 1, commitment: 'c' }, forfeited: null }));
    await expect(startRanked(backend(), 'rei', false)).rejects.toThrow(/does not know/);
    serve(() =>
      Response.json({
        live: { ...match, history: [{ player: 'rock', opponent: 'guard', outcome: 'loss', playerAuto: false }], next: { n: 2, commitment: 'c' } },
        expired: null,
      }),
    );
    await expect(resumeRanked(backend())).rejects.toThrow(/unknown move/);
  });

  it('pass on the server refusal as a PlayCallError', async () => {
    serve(() => Response.json({ error: 'fighter_locked', message: "That fighter isn't unlocked on this account yet." }, { status: 403 }));
    await expect(startRanked(backend(), 'ravi', false)).rejects.toMatchObject({ status: 403, code: 'fighter_locked' });
  });
});
