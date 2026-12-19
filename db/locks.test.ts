// One lock order for every function that writes a player's rows (review DB-3, DB-5): the
// player's profile row first, then the live match. With the profile locked elsewhere, as
// delete_account and play_start lock it, a throw and a resume must wait for it before
// touching the match; in the old order they took the match first, and a deciding throw
// could deadlock with a deletion.
import { describe, expect, it } from 'vitest';
import { BEATS } from '../src/game/resolve';
import type { Move } from '../src/game/types';
import { asService, codeSession, play, player, rpc, sleep, sql, sqlAsync, type Player } from './support';

const beat = (move: Move) => (Object.keys(BEATS) as Move[]).find((m) => BEATS[m] === move)!;
/** A nonce in the stored format. */
const nonce = () => crypto.randomUUID().replace(/-/g, '');
const pendingMove = (match: string) => sql(`select pending_move from private.live_matches where id = '${match}'`) as Move;

async function start(p: Player): Promise<string> {
  const r = await play(p.token, { action: 'start', fighter: 'rei' });
  expect(r.status).toBe(200);
  return (r.body as { match: { id: string } }).match.id;
}

/** Hold the player's profile row, as a deletion does, for `ms`. */
const holdProfile = (p: Player, ms: number) =>
  sqlAsync(`begin; select 1 from public.profiles where id = '${p.id}' for update; select pg_sleep(${ms / 1000}); commit;`);

/** How long a call took, in ms. */
async function timed<T>(work: () => Promise<T>): Promise<{ ms: number; value: T }> {
  const t0 = Date.now();
  const value = await work();
  return { ms: Date.now() - t0, value };
}

const HOLD = 2000;

describe('lock order (AC-8)', () => {
  it('a resume waits for the profile lock before it reads the match', async () => {
    const p = await player('rei');
    await start(p);
    const holding = holdProfile(p, HOLD);
    await sleep(400);
    const { ms, value } = await timed(() => asService('play_live', { p_user: p.id }));
    await holding;
    expect(value.status).toBe(200);
    expect(ms).toBeGreaterThan(HOLD - 800);
  });

  it('a throw waits for the profile lock before it locks the match', async () => {
    const p = await player('rei');
    const match = await start(p);
    const holding = holdProfile(p, HOLD);
    await sleep(400);
    const args = { p_user: p.id, p_match: match, p_n: 1, p_pick: beat(pendingMove(match)), p_auto: false, p_next_move: 'strike', p_next_nonce: nonce() };
    const { ms, value } = await timed(() => asService('play_throw', args));
    await holding;
    expect(value.status).toBe(200);
    expect(ms).toBeGreaterThan(HOLD - 800);
  });

  it('a deciding throw and a deletion at the same moment both finish, with no deadlock', async () => {
    const p = await player('rei');
    const match = await start(p);
    // Two wins, then the third throw races the deletion.
    for (const n of [1, 2]) {
      const r = await asService('play_throw', { p_user: p.id, p_match: match, p_n: n, p_pick: beat(pendingMove(match)), p_auto: false, p_next_move: 'strike', p_next_nonce: nonce() });
      expect(r.status).toBe(200);
      await sleep(1600);
    }
    const token = await codeSession(p);
    const [deciding, deletion] = await Promise.all([
      asService('play_throw', { p_user: p.id, p_match: match, p_n: 3, p_pick: beat(pendingMove(match)), p_auto: false, p_next_move: 'strike', p_next_nonce: nonce() }),
      rpc('delete_account', { p_confirm: p.handle }, token),
    ]);
    expect(deletion.status).toBe(204);
    // The throw went first and was recorded, then deleted with the account; or the
    // deletion went first and the throw found no match. Never a deadlock.
    expect(deciding.text).not.toMatch(/deadlock/i);
    expect([200, 400]).toContain(deciding.status);
    expect(sql(`select count(*) from public.matches where user_id = '${p.id}'`)).toBe('0');
  });
});
