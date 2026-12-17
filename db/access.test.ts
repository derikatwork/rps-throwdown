// What a browser can and can't do with the database (SPEC.md milestone 7): a player reads
// their own rows and no one else's, writes nothing directly, and can't reach the
// functions that record matches or change unlocks.
import { beforeAll, describe, expect, it } from 'vitest';
import { asService, message, player, rest, rpc, signUp, sql, uniqueHandle, type Player } from './support';

let a: Player;
let b: Player;

const win = { player: 'strike', opponent: 'grapple', outcome: 'win' };
const loss = { player: 'strike', opponent: 'guard', outcome: 'loss' };
const tie = { player: 'guard', opponent: 'guard', outcome: 'tie' };
/** A 3–1 win: not perfect, so Mei Lin's one-perfect rule stays out of the way. */
const close = [loss, win, win, win];

/** Record a match for a player as the play function would, with the service role. */
const record = (p: Player, fighter: string, throws: object[], forfeit = false) =>
  asService('record_match', {
    p_user: p.id,
    p_live_match: crypto.randomUUID(),
    p_fighter: fighter,
    p_opponent: fighter === 'ana' ? 'rei' : 'ana',
    p_handle: 'IronCrane_47',
    p_throws: throws,
    p_forfeit: forfeit,
  });

beforeAll(async () => {
  [a, b] = await Promise.all([player('nok'), signUp()]);
  // A has a match on record, so there is something of A's to try to read.
  const r = await record(a, 'nok', close);
  expect(r.status).toBe(200);
  expect(r.body).toEqual([]);
});

describe('reading', () => {
  it("gives a player their own profile, unlocks, matches and stats, and no one else's", async () => {
    const own = await rest('profiles?select=id,handle,starter_id', a.token);
    expect(own.body).toEqual([{ id: a.id, handle: a.handle, starter_id: 'nok' }]);
    expect((await rest('unlocks?select=fighter_id', a.token)).body).toEqual([{ fighter_id: 'nok' }]);
    expect((await rest('matches?select=result,perfect', a.token)).body).toEqual([{ result: 'win', perfect: false }]);
    expect((await rest('stats?select=user_id,wins', a.token)).body).toEqual([{ user_id: a.id, wins: 1 }]);

    for (const table of ['profiles', 'unlocks', 'matches', 'stats']) {
      const all = await rest(`${table}?select=*`, b.token);
      expect(all.status).toBe(200);
      expect(JSON.stringify(all.body)).not.toContain(a.id);
      const aimed = await rest(`${table}?select=*&${table === 'profiles' ? 'id' : 'user_id'}=eq.${a.id}`, b.token);
      expect(aimed.body).toEqual([]);
    }
  });

  it('gives a visitor with no session nothing but the leaderboard', async () => {
    for (const table of ['profiles', 'unlocks', 'matches', 'stats']) {
      const r = await rest(`${table}?select=*`, null);
      expect(r.status, table).toBe(401);
    }
    const board = await rest('leaderboard?select=*', null);
    expect(board.status).toBe(200);
    const row = (board.body as Record<string, unknown>[]).find((r) => r.handle === a.handle);
    expect(row).toEqual({ handle: a.handle, wins: 1, perfects: 0 });
  });

  it('keeps the private schema out of reach: live matches, stats, the roster and the word list', async () => {
    for (const table of ['live_matches', 'roster', 'blocked_words']) {
      expect((await rest(`${table}?select=*`, a.token)).status, table).toBe(404);
    }
    for (const table of ['live_matches', 'stats', 'roster', 'blocked_words']) {
      const asked = await rest(`${table}?select=*`, a.token, { headers: { 'accept-profile': 'private' } });
      expect(asked.status, table).toBe(406);
    }
  });
});

describe('writing', () => {
  it('refuses every direct write to the tables, and changes nothing', async () => {
    const attempts: [string, RequestInit][] = [
      ['unlocks', { method: 'POST', body: JSON.stringify({ user_id: a.id, fighter_id: 'ravi' }) }],
      ['unlocks?fighter_id=eq.nok', { method: 'DELETE' }],
      ['matches', { method: 'POST', body: JSON.stringify({ user_id: a.id, fighter_id: 'nok', opponent_fighter_id: 'ana', opponent_handle: 'IronCrane_47', result: 'win', rounds_won: 3, rounds_lost: 0 }) }],
      ['matches?user_id=eq.' + a.id, { method: 'PATCH', body: JSON.stringify({ result: 'win' }) }],
      ['matches?user_id=eq.' + a.id, { method: 'DELETE' }],
      ['profiles?id=eq.' + a.id, { method: 'PATCH', body: JSON.stringify({ starter_id: 'rei' }) }],
      ['profiles?id=eq.' + a.id, { method: 'PATCH', body: JSON.stringify({ handle: 'Renamed_99' }) }],
      ['profiles?id=eq.' + a.id, { method: 'DELETE' }],
      ['profiles', { method: 'POST', body: JSON.stringify({ id: a.id, handle: 'Another_99' }) }],
    ];
    for (const [path, init] of attempts) {
      const r = await rest(path, a.token, init);
      expect(r.status, `${init.method} ${path}`).toBe(403);
      const anon = await rest(path, null, init);
      expect(anon.status, `anon ${init.method} ${path}`).toBe(401);
    }
    expect((await rest('unlocks?select=fighter_id', a.token)).body).toEqual([{ fighter_id: 'nok' }]);
    expect((await rest('profiles?select=handle,starter_id', a.token)).body).toEqual([{ handle: a.handle, starter_id: 'nok' }]);
    expect((await rest('matches?select=result', a.token)).body).toEqual([{ result: 'win' }]);
  });

  it('keeps the functions that record matches and run them from players and visitors', async () => {
    const id = crypto.randomUUID();
    const calls: [string, Record<string, unknown>][] = [
      ['record_match', { p_user: a.id, p_live_match: id, p_fighter: 'nok', p_opponent: 'ana', p_handle: 'IronCrane_47', p_throws: [win, win, win], p_forfeit: false }],
      ['play_context', { p_user: a.id }],
      ['play_start', { p_user: a.id, p_fighter: 'nok', p_opponent: 'ana', p_handle: 'IronCrane_47', p_tier: 'novice', p_move: 'strike', p_nonce: 'ab'.repeat(16) }],
      ['play_live', { p_user: a.id }],
      ['play_throw', { p_user: a.id, p_match: id, p_n: 1, p_pick: 'strike', p_auto: false, p_next_move: 'strike', p_next_nonce: 'ab'.repeat(16) }],
    ];
    for (const [name, args] of calls) {
      expect((await rpc(name, args, a.token)).status, name).toBe(403);
      expect((await rpc(name, args, null)).status, `anon ${name}`).toBe(401);
    }
    // And none of the private helpers is reachable under its own name.
    for (const name of ['evaluate_unlocks', 'forfeit', 'handle_problem']) {
      expect((await rpc(name, { p_user: a.id }, a.token)).status, name).toBe(404);
    }
    expect((await rest('matches?select=id', a.token)).body).toHaveLength(1);
  });
});

describe('the starter pick', () => {
  it('takes one starter, once, and unlocks exactly that fighter', async () => {
    const p = await signUp();
    expect((await rest('unlocks?select=fighter_id', p.token)).body).toEqual([]);
    expect(message(await rpc('choose_starter', { p_fighter: 'ravi' }, p.token))).toBe('not_a_starter');
    expect(message(await rpc('choose_starter', { p_fighter: 'nobody' }, p.token))).toBe('not_a_starter');
    expect((await rpc('choose_starter', { p_fighter: 'jiwoo' }, p.token)).status).toBe(204);
    expect(message(await rpc('choose_starter', { p_fighter: 'rei' }, p.token))).toBe('starter_already_chosen');
    expect(message(await rpc('choose_starter', { p_fighter: 'jiwoo' }, p.token))).toBe('starter_already_chosen');
    expect((await rest('unlocks?select=fighter_id', p.token)).body).toEqual([{ fighter_id: 'jiwoo' }]);
    expect((await rest('profiles?select=starter_id', p.token)).body).toEqual([{ starter_id: 'jiwoo' }]);
  });

  it('is refused without a session', async () => {
    expect((await rpc('choose_starter', { p_fighter: 'rei' }, null)).status).toBe(401);
  });
});

describe('handles', () => {
  it('refuses a blocked handle, and one taken in any case, at sign-up', async () => {
    await expect(signUp('Sh1t_Lord')).rejects.toThrow(/sign-up failed/);
    await expect(signUp(a.handle.toUpperCase())).rejects.toThrow(/sign-up failed/);
    await expect(signUp('no spaces')).rejects.toThrow(/sign-up failed/);
  });

  it('answers handle_status for visitors', async () => {
    const status = async (h: string) => (await rpc('handle_status', { p_handle: h }, null)).body;
    expect(await status(a.handle.toLowerCase())).toBe('taken');
    expect(await status('B1tch_Queen')).toBe('blocked');
    expect(await status('ab')).toBe('format');
    expect(await status(uniqueHandle())).toBe('ok');
  });
});

describe('record_match', () => {
  it('works out the result itself and refuses throws that do not add up', async () => {
    const p = await player('rei');
    expect(message(await record(p, 'rei', [{ ...win, outcome: 'loss' }, win, win]))).toBe('bad_throws');
    expect(message(await record(p, 'rei', [win, win]))).toBe('bad_throws');
    expect(message(await record(p, 'rei', [win, win, win, win]))).toBe('bad_throws');
    expect(message(await record(p, 'rei', [{ player: 'rock', opponent: 'guard', outcome: 'win' }, win, win]))).toBe('bad_throws');
    expect(message(await record(p, 'rei', [win, win, win], true))).toBe('bad_throws');
    expect(message(await record(p, 'ravi', [win, win, win]))).toBe('fighter_locked');
    expect((await rest('matches?select=id', p.token)).body).toEqual([]);

    expect((await record(p, 'rei', [loss, tie, win, win, win])).status).toBe(200);
    expect((await record(p, 'rei', [loss, loss], true)).status).toBe(200);
    const rows = await rest('matches?select=result,rounds_won,rounds_lost,perfect,finisher_landed,forfeit&order=seq', p.token);
    expect(rows.body).toEqual([
      { result: 'win', rounds_won: 3, rounds_lost: 1, perfect: false, finisher_landed: false, forfeit: false },
      { result: 'loss', rounds_won: 0, rounds_lost: 2, perfect: false, finisher_landed: false, forfeit: true },
    ]);
  });

  it('records each live match once', async () => {
    const p = await player('rei');
    const args = { p_user: p.id, p_live_match: crypto.randomUUID(), p_fighter: 'rei', p_opponent: 'ana', p_handle: 'IronCrane_47', p_throws: [win, win, win], p_forfeit: false };
    expect((await asService('record_match', args)).status).toBe(200);
    expect((await asService('record_match', args)).body).toEqual([]);
    expect((await rest('matches?select=id', p.token)).body).toHaveLength(1);
  });

  it('unlocks an unchosen starter at its win count, and not before', async () => {
    // Nok first: Rei unlocks after 2 wins, Ji-woo after 4. Losses in between keep the
    // streak rule (3 in a row) out of the way.
    const p = await player('nok');
    const lost = [loss, loss, loss];
    expect((await record(p, 'nok', close)).body).toEqual([]);
    expect((await record(p, 'nok', lost)).body).toEqual([]);
    expect((await record(p, 'nok', close)).body).toEqual(['rei']);
    expect((await record(p, 'nok', lost)).body).toEqual([]);
    expect((await record(p, 'nok', close)).body).toEqual([]);
    expect((await record(p, 'nok', lost)).body).toEqual([]);
    expect((await record(p, 'rei', close)).body).toEqual(['jiwoo']);
    const unlocks = await rest('unlocks?select=fighter_id&order=fighter_id', p.token);
    expect(unlocks.body).toEqual([{ fighter_id: 'jiwoo' }, { fighter_id: 'nok' }, { fighter_id: 'rei' }]);
    const stats = await rest('stats?select=wins,losses,perfects,best_streak,current_streak', p.token);
    expect(stats.body).toEqual([{ wins: 4, losses: 3, perfects: 0, best_streak: 1, current_streak: 1 }]);
  });
});

describe('objects added by later migrations', () => {
  it('start closed to the browser, so a forgotten revoke opens nothing', () => {
    sql('create function public.zz_later() returns int language sql as $$ select 1 $$; create table public.zz_later_t (id int)');
    try {
      const can = sql(
        "select has_function_privilege('anon', 'public.zz_later()', 'execute') or has_function_privilege('authenticated', 'public.zz_later()', 'execute')" +
          " or has_table_privilege('anon', 'public.zz_later_t', 'select') or has_table_privilege('authenticated', 'public.zz_later_t', 'insert')",
      );
      expect(can).toBe('f');
    } finally {
      sql('drop function public.zz_later(); drop table public.zz_later_t');
    }
  });
});
