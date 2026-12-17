// The account page's reads and writes (SPEC.md, "The account page"): each fighter's
// record, a new handle, and deleting the account with every row it owns.
import { describe, expect, it } from 'vitest';
import { asService, authToken, message, play, player, rest, rpc, signUp, sql, uniqueHandle, type Player } from './support';

const win = { player: 'strike', opponent: 'grapple', outcome: 'win' };
const loss = { player: 'strike', opponent: 'guard', outcome: 'loss' };

const record = (p: Player, fighter: string, throws: object[]) =>
  asService('record_match', {
    p_user: p.id,
    p_live_match: crypto.randomUUID(),
    p_fighter: fighter,
    p_opponent: 'ana',
    p_handle: 'IronCrane_47',
    p_throws: throws,
    p_forfeit: false,
  });

describe('fighter records', () => {
  it("count each fighter's matches, wins and perfects, for the player alone", async () => {
    const [a, b] = await Promise.all([player('rei'), player('rei')]);
    for (const throws of [
      [win, win, win],
      [loss, win, win, win],
      [loss, loss, loss],
    ]) {
      expect((await record(a, 'rei', throws)).status).toBe(200);
    }
    expect((await record(b, 'rei', [win, win, win])).status).toBe(200);

    expect((await rest('fighter_records?select=fighter_id,played,won,perfects', a.token)).body).toEqual([
      { fighter_id: 'rei', played: 3, won: 2, perfects: 1 },
    ]);
    expect((await rest('fighter_records?select=fighter_id,played,won,perfects', b.token)).body).toEqual([
      { fighter_id: 'rei', played: 1, won: 1, perfects: 1 },
    ]);
    // A visitor gets nothing, not even an empty list.
    expect((await rest('fighter_records?select=*', null)).status).toBe(401);
  });
});

describe('changing a handle', () => {
  it('takes a good handle and frees the old one', async () => {
    const p = await player('rei');
    const next = uniqueHandle('Nw');
    expect((await rpc('change_handle', { p_handle: next }, p.token)).body).toBe('ok');
    expect((await rest('profiles?select=handle', p.token)).body).toEqual([{ handle: next }]);
    expect((await rpc('handle_status', { p_handle: p.handle }, null)).body).toBe('ok');
    expect((await rpc('handle_status', { p_handle: next }, null)).body).toBe('taken');
  });

  it('refuses a bad, blocked or taken handle with a reason, and changes nothing', async () => {
    const [p, other] = await Promise.all([player('rei'), signUp()]);
    for (const [handle, why] of [
      ['ab', 'format'],
      ['has space', 'format'],
      ['x'.repeat(17), 'format'],
      ['Sh1t_Lord', 'blocked'],
      [other.handle.toLowerCase(), 'taken'],
    ] as const) {
      expect((await rpc('change_handle', { p_handle: handle }, p.token)).body, handle).toBe(why);
    }
    expect((await rest('profiles?select=handle', p.token)).body).toEqual([{ handle: p.handle }]);
  });

  it("allows a change of case to the player's own handle", async () => {
    const p = await player('rei');
    const upper = p.handle.toUpperCase();
    expect((await rpc('change_handle', { p_handle: upper }, p.token)).body).toBe('ok');
    expect((await rest('profiles?select=handle', p.token)).body).toEqual([{ handle: upper }]);
  });

  it('is refused without a session', async () => {
    const r = await rpc('change_handle', { p_handle: uniqueHandle() }, null);
    expect(r.status).toBe(401);
  });
});

describe('deleting an account', () => {
  /** Every row anywhere that belongs to this user. */
  const rowsOf = (id: string) =>
    sql(
      `select (select count(*) from auth.users where id = '${id}')
        + (select count(*) from auth.sessions where user_id = '${id}')
        + (select count(*) from auth.refresh_tokens where user_id = '${id}')
        + (select count(*) from auth.identities where user_id = '${id}')
        + (select count(*) from public.profiles where id = '${id}')
        + (select count(*) from public.unlocks where user_id = '${id}')
        + (select count(*) from public.matches where user_id = '${id}')
        + (select count(*) from private.stats where user_id = '${id}')
        + (select count(*) from private.live_matches where user_id = '${id}')`,
    );

  it('needs the handle typed exactly, and is refused without a session', async () => {
    const p = await player('rei');
    for (const typed of ['', 'delete', p.handle.toLowerCase() === p.handle ? p.handle.toUpperCase() : p.handle.toLowerCase(), `${p.handle} `]) {
      expect(message(await rpc('delete_account', { p_confirm: typed }, p.token)), JSON.stringify(typed)).toBe('confirmation_mismatch');
    }
    expect((await rpc('delete_account', { p_confirm: p.handle }, null)).status).toBe(401);
    expect(Number(rowsOf(p.id))).toBeGreaterThan(0);
    expect((await rest('profiles?select=handle', p.token)).body).toEqual([{ handle: p.handle }]);
  });

  it('removes every row the account owns, ends its sessions, and frees its email and handle', async () => {
    const p = await player('rei');
    expect((await record(p, 'rei', [win, win, win])).status).toBe(200);
    expect((await play(p.token, { action: 'start', fighter: 'rei' })).status).toBe(200); // a live match too
    expect(Number(sql(`select count(*) from private.live_matches where user_id = '${p.id}'`))).toBe(1);

    const r = await rpc('delete_account', { p_confirm: p.handle }, p.token);
    expect(r.status).toBe(204);
    expect(rowsOf(p.id)).toBe('0');

    // The session is over: it can't be refreshed, the play function refuses its token,
    // and the password no longer signs in.
    expect((await authToken('refresh_token', { refresh_token: p.refreshToken })).status).toBe(400);
    expect((await play(p.token, { action: 'resume' })).status).toBe(401);
    expect((await authToken('password', { email: p.email, password: p.password })).status).toBe(400);
    // Its rows are gone from the API too, and its handle is free again.
    expect((await rest('profiles?select=id', p.token)).body).toEqual([]);
    expect((await rpc('handle_status', { p_handle: p.handle }, null)).body).toBe('ok');
  });

  it('takes a fresh sign-in: a session that signed in over 10 minutes ago is refused (review R1)', async () => {
    const p = await player('rei');
    // The session id is in the token. Reading it needs no signature check: the database
    // only trusts the token PostgREST has verified.
    const sessionOf = (token: string) => (JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as { session_id: string }).session_id;
    const age = (session: string) =>
      sql(
        `update auth.mfa_amr_claims set created_at = now() - interval '11 minutes', updated_at = now() - interval '11 minutes' where session_id = '${session}'`,
      );
    age(sessionOf(p.token));
    expect(message(await rpc('delete_account', { p_confirm: p.handle }, p.token))).toBe('sign_in_again');
    // Refreshing the session doesn't make it fresh.
    const refreshed = await authToken('refresh_token', { refresh_token: p.refreshToken });
    const token = (refreshed.body as { access_token: string }).access_token;
    expect(sessionOf(token)).toBe(sessionOf(p.token));
    expect(message(await rpc('delete_account', { p_confirm: p.handle }, token))).toBe('sign_in_again');
    expect(Number(rowsOf(p.id))).toBeGreaterThan(0);
    // Signing in again with the password does.
    const again = await authToken('password', { email: p.email, password: p.password });
    expect((await rpc('delete_account', { p_confirm: p.handle }, (again.body as { access_token: string }).access_token)).status).toBe(204);
    expect(rowsOf(p.id)).toBe('0');
  });

  it("can't reach another account", async () => {
    const [p, other] = await Promise.all([player('rei'), player('nok')]);
    expect(message(await rpc('delete_account', { p_confirm: other.handle }, p.token))).toBe('confirmation_mismatch');
    expect(Number(rowsOf(other.id))).toBeGreaterThan(0);
  });
});
