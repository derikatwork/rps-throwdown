// The play Edge Function against the real database: a ranked match from start to its
// record, and every way a browser might try to bend one. The bot's stored move is read
// with direct SQL, which no player can do, so the tests can play to a known result and
// check that no answer gives the move away early.
import { describe, expect, it } from 'vitest';
import { verifyCommitment } from '../src/game/commit';
import { BEATS } from '../src/game/resolve';
import type { Move } from '../src/game/types';
import { player, play, rest, signUp, sleep, sql, type Player } from './support';

/** The bot's move and nonce for the next throw, as stored. */
function pending(match: string): { move: Move; nonce: string } {
  const [move, nonce] = sql(`select pending_move || ',' || pending_nonce from private.live_matches where id = '${match}'`).split(',');
  return { move: move as Move, nonce: nonce! };
}

/** The pick that beats a move. */
const beat = (move: Move) => (Object.keys(BEATS) as Move[]).find((m) => BEATS[m] === move)!;
/** The pick that loses to a move. */
const lose = (move: Move) => BEATS[move];

/** The play function's rate limit, plus a margin. */
const GAP = 1600;

type Start = { match: { id: string; opponent: string; handle: string }; next: { n: number; commitment: string }; forfeited: string | null };
type Answer = {
  n: number;
  opponent: Move;
  nonce: string;
  outcome: string;
  health: { player: number; opponent: number };
  next: { n: number; commitment: string } | null;
  final: { result: string; perfect: boolean; unlocked: string[] } | null;
};

async function start(p: Player, fighter = 'rei'): Promise<Start> {
  const r = await play(p.token, { action: 'start', fighter });
  expect(r.status, r.text).toBe(200);
  return r.body as Start;
}

async function throwOnce(p: Player, match: string, n: number, pick: Move) {
  return play(p.token, { action: 'throw', match, n, pick, auto: false });
}

describe('a ranked match', () => {
  it('plays to a recorded result, keeping every seal and never sending the bot move early', async () => {
    const p = await player('rei');
    const s = await start(p);
    expect(s.match.opponent).not.toBe('rei');
    let seal = s.next.commitment;
    let answer: Answer | null = null;
    for (let n = 1; n <= 3; n++) {
      const bot = pending(s.match.id);
      // The seal was sent before the pick, and it already binds the stored move.
      expect(await verifyCommitment(seal, s.match.id, n, bot.move, bot.nonce)).toBe(true);
      const r = await throwOnce(p, s.match.id, n, beat(bot.move));
      expect(r.status, r.text).toBe(200);
      answer = r.body as Answer;
      expect(answer).toMatchObject({ n, opponent: bot.move, nonce: bot.nonce, outcome: 'win', health: { player: 3, opponent: 3 - n } });
      if (n < 3) {
        const next = pending(s.match.id);
        expect(r.text).not.toContain(next.nonce);
        seal = answer.next!.commitment;
        await sleep(GAP);
      }
    }
    // 3–0: perfect, and a first perfect win unlocks Mei Lin.
    expect(answer!.next).toBeNull();
    expect(answer!.final).toMatchObject({ result: 'win', perfect: true, unlocked: ['meilin'] });
    expect(sql(`select count(*) from private.live_matches where id = '${s.match.id}'`)).toBe('0');
    const rows = await rest('matches?select=result,rounds_won,rounds_lost,perfect,finisher_landed,forfeit', p.token);
    expect(rows.body).toEqual([{ result: 'win', rounds_won: 3, rounds_lost: 0, perfect: true, finisher_landed: true, forfeit: false }]);

    // The deciding throw can be asked for again (a dropped answer), but nothing after it.
    const again = await throwOnce(p, s.match.id, 3, beat(answer!.opponent));
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ final: { result: 'win', unlocked: ['meilin'] } });
    expect((await throwOnce(p, s.match.id, 3, lose(answer!.opponent))).body).toMatchObject({ error: 'pick_mismatch' });
    expect((await throwOnce(p, s.match.id, 4, 'strike')).body).toMatchObject({ error: 'match_over' });
    expect((await rest('matches?select=id', p.token)).body).toHaveLength(1);
  });

  it('refuses a throw sooner than 1.5 seconds after the last', async () => {
    const p = await player('rei');
    const s = await start(p);
    // A tie keeps the match going whatever the bot's move is.
    expect((await throwOnce(p, s.match.id, 1, pending(s.match.id).move)).status).toBe(200);
    const fast = await throwOnce(p, s.match.id, 2, 'strike');
    expect(fast.status).toBe(429);
    expect(fast.body).toMatchObject({ error: 'too_fast', retryAfterMs: 1500 });
    await sleep(GAP);
    expect((await throwOnce(p, s.match.id, 2, pending(s.match.id).move)).status).toBe(200);
  });

  it('refuses throws out of order, a changed pick, and another account', async () => {
    const [p, other] = await Promise.all([player('rei'), player('rei')]);
    const s = await start(p);
    const first = pending(s.match.id).move;
    expect((await throwOnce(p, s.match.id, 2, 'strike')).body).toMatchObject({ error: 'out_of_order' });
    expect((await throwOnce(other, s.match.id, 1, 'strike')).status).toBe(404);
    const one = await throwOnce(p, s.match.id, 1, first);
    expect(one.status).toBe(200);
    // The same throw again gets the same answer; a different pick for it is refused.
    const replay = await throwOnce(p, s.match.id, 1, first);
    expect(replay.status).toBe(200);
    expect((replay.body as Answer).next?.commitment).toBe((one.body as Answer).next?.commitment);
    expect((await throwOnce(p, s.match.id, 1, lose(first))).body).toMatchObject({ error: 'pick_mismatch' });
    expect((await throwOnce(p, s.match.id, 3, 'strike')).body).toMatchObject({ error: 'out_of_order' });
    // The other account's view of the world is untouched.
    expect((await play(other.token, { action: 'resume' })).body).toEqual({ live: null, expired: null });
  });

  it('picks up a live match after a reload', async () => {
    const p = await player('rei');
    const s = await start(p);
    expect((await throwOnce(p, s.match.id, 1, pending(s.match.id).move)).status).toBe(200);
    const r = await play(p.token, { action: 'resume' });
    const live = (r.body as { live: { id: string; history: unknown[]; next: { n: number; commitment: string }; handle: string } }).live;
    expect(live).toMatchObject({ id: s.match.id, handle: s.match.handle });
    expect(live.history).toHaveLength(1);
    const bot = pending(s.match.id);
    expect(live.next.n).toBe(2);
    expect(await verifyCommitment(live.next.commitment, s.match.id, 2, bot.move, bot.nonce)).toBe(true);
    expect(r.text).not.toContain(bot.nonce);
  });

  it('forfeits a match left for a new one, and one left idle, as losses', async () => {
    const p = await player('rei');
    const first = await start(p);
    // Starts are held to the same pace as throws: each one can record a forfeit.
    const tooSoon = await play(p.token, { action: 'start', fighter: 'rei' });
    expect(tooSoon.status).toBe(429);
    expect(tooSoon.body).toMatchObject({ error: 'too_fast', retryAfterMs: 1500 });
    await sleep(GAP);
    const second = await start(p);
    expect(second.forfeited).toBe(first.match.id);
    expect((await throwOnce(p, first.match.id, 1, 'strike')).body).toMatchObject({ error: 'match_over' });

    // Leave the second one idle past the limit.
    sql(`update private.live_matches set created_at = now() - interval '16 minutes' where id = '${second.match.id}'`);
    expect((await play(p.token, { action: 'resume' })).body).toEqual({ live: null, expired: second.match.id });
    const rows = await rest('matches?select=result,forfeit&order=seq', p.token);
    expect(rows.body).toEqual([
      { result: 'loss', forfeit: true },
      { result: 'loss', forfeit: true },
    ]);
    expect((await rest('stats?select=wins,losses,current_streak', p.token)).body).toEqual([{ wins: 0, losses: 2, current_streak: 0 }]);
  });

  it('refuses an account with no starter, a locked fighter and no session', async () => {
    const fresh = await signUp();
    expect((await play(fresh.token, { action: 'start', fighter: 'rei' })).body).toMatchObject({ error: 'no_starter' });
    const p = await player('rei');
    const locked = await play(p.token, { action: 'start', fighter: 'ravi' });
    expect(locked.status).toBe(403);
    expect(locked.body).toMatchObject({ error: 'fighter_locked' });
    expect((await play(null, { action: 'resume' })).status).toBe(401);
    expect((await play('not-a-token', { action: 'resume' })).status).toBe(401);
  });
});
