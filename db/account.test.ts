// The account page's reads and writes (SPEC.md, "The account page"): each fighter's
// record, a new handle, and deleting the account with every row it owns.
import { describe, expect, it } from 'vitest';
import { KEY, URL as API, asService, authToken, codeSession, message, play, player, rest, rpc, sessionOf, signUp, sql, uniqueHandle, type Player } from './support';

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

const handleOf = async (p: Player) => ((await rest('profiles?select=handle', p.token)).body as { handle: string }[])[0]?.handle;

/** Move a player's last rename, or a handle's release, back in time. */
const ageRename = (p: Player, hours: number) => sql(`update private.handle_changes set changed_at = now() - interval '${hours} hours' where user_id = '${p.id}'`);
const ageRelease = (handle: string, days: number) => sql(`update private.released_handles set released_at = now() - interval '${days} days' where handle_key = lower('${handle}')`);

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

  it('are empty for a player with no matches (review DB-4)', async () => {
    const p = await player('rei');
    expect((await rest('fighter_records?select=*', p.token)).body).toEqual([]);
  });

  it('show only the caller, even to a role that bypasses row-level security (review SEC-5)', async () => {
    const p = await player('rei');
    expect((await record(p, 'rei', [win, win, win])).status).toBe(200);
    // As the database owner, with no player signed in: no rows, though matches exist.
    expect(Number(sql('select count(*) from public.matches'))).toBeGreaterThan(0);
    expect(sql('select count(*) from public.fighter_records')).toBe('0');
    // The service role isn't granted the view at all.
    expect((await asService('fighter_records', {})).status).toBeGreaterThanOrEqual(400);
  });
});

describe('changing a handle', () => {
  it('takes a good handle, keeps the sign-up metadata in step, and holds the old one for its owner (review SEC-3, DB-8)', async () => {
    const [p, other] = await Promise.all([player('rei'), player('nok')]);
    const old = p.handle;
    const next = uniqueHandle('Nw');
    expect((await rpc('change_handle', { p_handle: next }, p.token)).body).toBe('ok');
    expect(await handleOf(p)).toBe(next);
    expect(sql(`select raw_user_meta_data ->> 'handle' from auth.users where id = '${p.id}'`)).toBe(next);
    expect((await rpc('handle_status', { p_handle: next }, null)).body).toBe('taken');
    // The old handle is held: taken for anyone else, at sign-up or on a rename.
    expect((await rpc('handle_status', { p_handle: old }, null)).body).toBe('taken');
    expect((await rpc('handle_status', { p_handle: old }, other.token)).body).toBe('taken');
    expect((await rpc('change_handle', { p_handle: old.toUpperCase() }, other.token)).body).toBe('taken');
    await expect(signUp(old)).rejects.toThrow(/sign-up failed/);
    // ...but not for the player who gave it up.
    expect((await rpc('handle_status', { p_handle: old }, p.token)).body).toBe('ok');
  });

  it('allows one rename a day; a change of case is always allowed (AC-5)', async () => {
    const p = await player('rei');
    const first = uniqueHandle('Nw');
    expect((await rpc('change_handle', { p_handle: first }, p.token)).body).toBe('ok');
    expect((await rpc('change_handle', { p_handle: uniqueHandle('Nw') }, p.token)).body).toBe('too_soon');
    expect((await rpc('change_handle', { p_handle: first.toUpperCase() }, p.token)).body).toBe('ok');
    expect(await handleOf(p)).toBe(first.toUpperCase());
    ageRename(p, 25);
    const second = uniqueHandle('Nw');
    expect((await rpc('change_handle', { p_handle: second }, p.token)).body).toBe('ok');
    expect(await handleOf(p)).toBe(second);
  });

  it('lets the last owner take a held handle back, and frees it for anyone after 30 days', async () => {
    const [p, other] = await Promise.all([player('rei'), player('nok')]);
    const old = p.handle;
    expect((await rpc('change_handle', { p_handle: uniqueHandle('Nw') }, p.token)).body).toBe('ok');
    ageRename(p, 25);
    expect((await rpc('change_handle', { p_handle: old }, p.token)).body).toBe('ok');
    expect(sql(`select count(*) from private.released_handles where handle_key = lower('${old}')`)).toBe('0');

    const next = uniqueHandle('Nw');
    ageRename(p, 25);
    expect((await rpc('change_handle', { p_handle: next }, p.token)).body).toBe('ok');
    ageRelease(old, 31);
    expect((await rpc('handle_status', { p_handle: old }, null)).body).toBe('ok');
    expect((await rpc('change_handle', { p_handle: old }, other.token)).body).toBe('ok');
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
    expect(await handleOf(p)).toBe(p.handle);
  });

  it('refuses look-alike and invisible characters (review DB-4)', async () => {
    const p = await player('rei');
    for (const handle of [
      'Аna_Probe', // Cyrillic A
      'Ｄｂａ_Probe', // fullwidth
      'Kelvin_\u212a', // the Kelvin sign
      'Digits_\u0663\u0663', // Arabic-Indic digits
      'İstanbul',
      'сhit_lord', // a blocked word spelled with a Cyrillic с
      'zero\u200bwidth',
      'soft\u00adhyphen',
      'tab\there',
    ]) {
      expect((await rpc('change_handle', { p_handle: handle }, p.token)).body, JSON.stringify(handle)).toBe('format');
    }
    expect(await handleOf(p)).toBe(p.handle);
  });

  it('gives a handle to one of two players who ask at once (review DB-4)', async () => {
    const [a, b] = await Promise.all([player('rei'), player('nok')]);
    const wanted = uniqueHandle('Rc');
    const answers = await Promise.all([rpc('change_handle', { p_handle: wanted }, a.token), rpc('change_handle', { p_handle: wanted }, b.token)]);
    expect(answers.map((r) => r.body).sort()).toEqual(['ok', 'taken']);
    expect([await handleOf(a), await handleOf(b)].filter((h) => h === wanted)).toHaveLength(1);
  });

  it("allows a change of case to the player's own handle", async () => {
    const p = await player('rei');
    const upper = p.handle.toUpperCase();
    expect((await rpc('change_handle', { p_handle: upper }, p.token)).body).toBe('ok');
    expect(await handleOf(p)).toBe(upper);
  });

  it('is refused without a session', async () => {
    const r = await rpc('change_handle', { p_handle: uniqueHandle() }, null);
    expect(r.status).toBe(401);
  });
});

describe('deleting an account', () => {
  /** Every row anywhere that names this user: its id, or its email (AC-7, review DB-1). */
  const rowsOf = (p: Player) =>
    sql(
      `select (select count(*) from auth.users where id = '${p.id}')
        + (select count(*) from auth.sessions where user_id = '${p.id}')
        + (select count(*) from auth.refresh_tokens where user_id = '${p.id}')
        + (select count(*) from auth.identities where user_id = '${p.id}')
        + (select count(*) from auth.one_time_tokens where user_id = '${p.id}')
        + (select count(*) from auth.mfa_amr_claims c join auth.sessions s on s.id = c.session_id where s.user_id = '${p.id}')
        + (select count(*) from auth.flow_state where user_id = '${p.id}')
        + (select count(*) from auth.audit_log_entries where payload ->> 'actor_id' = '${p.id}' or payload::text like '%${p.email}%')
        + (select count(*) from public.profiles where id = '${p.id}')
        + (select count(*) from public.unlocks where user_id = '${p.id}')
        + (select count(*) from public.matches where user_id = '${p.id}')
        + (select count(*) from private.stats where user_id = '${p.id}')
        + (select count(*) from private.live_matches where user_id = '${p.id}')
        + (select count(*) from private.handle_changes where user_id = '${p.id}')
        + (select count(*) from private.released_handles where user_id = '${p.id}')`,
    );

  it('needs the handle typed exactly, and is refused without a session', async () => {
    const p = await player('rei');
    const token = await codeSession(p);
    for (const typed of ['', 'delete', p.handle.toLowerCase() === p.handle ? p.handle.toUpperCase() : p.handle.toLowerCase(), `${p.handle} `]) {
      expect(message(await rpc('delete_account', { p_confirm: typed }, token)), JSON.stringify(typed)).toBe('confirmation_mismatch');
    }
    expect((await rpc('delete_account', { p_confirm: p.handle }, null)).status).toBe(401);
    expect(Number(rowsOf(p))).toBeGreaterThan(0);
    expect(await handleOf(p)).toBe(p.handle);
  });

  it('is refused for a password sign-in, however fresh: only a code from the inbox counts (AC-2, review SEC-1)', async () => {
    const p = await player('rei');
    expect(message(await rpc('delete_account', { p_confirm: p.handle }, p.token))).toBe('sign_in_again');
    const again = await authToken('password', { email: p.email, password: p.password });
    expect(message(await rpc('delete_account', { p_confirm: p.handle }, (again.body as { access_token: string }).access_token))).toBe('sign_in_again');
    expect(Number(rowsOf(p))).toBeGreaterThan(0);
  });

  it('removes every row that names the account, Auth leftovers included, and holds its handle for nobody (AC-7)', async () => {
    const p = await player('rei');
    expect((await record(p, 'rei', [win, win, win])).status).toBe(200);
    expect((await play(p.token, { action: 'start', fighter: 'rei' })).status).toBe(200); // a live match too
    expect((await rpc('change_handle', { p_handle: uniqueHandle('Nw') }, p.token)).body).toBe('ok'); // and a held handle
    const handle = await handleOf(p);
    const token = await codeSession(p);
    // Supabase Auth logged those sign-ins, by id and by email.
    expect(Number(sql(`select count(*) from auth.audit_log_entries where payload ->> 'actor_id' = '${p.id}'`))).toBeGreaterThan(0);

    const r = await rpc('delete_account', { p_confirm: handle }, token);
    expect(r.status).toBe(204);
    expect(rowsOf(p)).toBe('0');

    // The sessions are over: they can't be refreshed, the play function refuses the
    // token, and the password no longer signs in.
    expect((await authToken('refresh_token', { refresh_token: p.refreshToken })).status).toBe(400);
    expect((await play(token, { action: 'resume' })).status).toBe(401);
    expect((await authToken('password', { email: p.email, password: p.password })).status).toBe(400);
    // Its rows are gone from the API too. Both its handles are held for nobody for now.
    expect((await rest('profiles?select=id', token)).body).toEqual([]);
    for (const h of [handle, p.handle]) {
      expect((await rpc('handle_status', { p_handle: h }, null)).body, h).toBe('taken');
      expect(sql(`select count(*) from private.released_handles where handle_key = lower('${h}') and user_id is null`)).toBe('1');
    }
  });

  it('takes a code sign-in from the last 10 minutes; refreshing an older one does not count', async () => {
    const p = await player('rei');
    const token = await codeSession(p);
    sql(`update auth.mfa_amr_claims set created_at = now() - interval '11 minutes', updated_at = now() - interval '11 minutes' where session_id = '${sessionOf(token)}'`);
    expect(message(await rpc('delete_account', { p_confirm: p.handle }, token))).toBe('sign_in_again');
    expect(Number(rowsOf(p))).toBeGreaterThan(0);
    // A new code does.
    expect((await rpc('delete_account', { p_confirm: p.handle }, await codeSession(p))).status).toBe(204);
    expect(rowsOf(p)).toBe('0');
  });

  it("can't reach another account", async () => {
    const [p, other] = await Promise.all([player('rei'), player('nok')]);
    expect(message(await rpc('delete_account', { p_confirm: other.handle }, await codeSession(p)))).toBe('confirmation_mismatch');
    expect(Number(rowsOf(other))).toBeGreaterThan(0);
  });

  it('deletes nothing if a later Supabase Auth renames a table it clears (review R4)', async () => {
    const p = await player('rei');
    const token = await codeSession(p);
    const claims = JSON.stringify({ sub: p.id, session_id: sessionOf(token), role: 'authenticated' });
    const before = rowsOf(p);
    // The audit log is cleared last but one, after the handle hold and the flow state, so
    // the call has already written before it fails. It runs as one transaction, as each
    // call through the API does, so none of that stays. The rename is undone with it.
    expect(() =>
      sql(`begin;
        alter table auth.audit_log_entries rename to audit_log_entries_gone;
        select set_config('request.jwt.claims', '${claims}', true);
        set local role authenticated;
        select public.delete_account('${p.handle}');
        commit;`, 'supabase_admin'),
    ).toThrow(/relation "auth\.audit_log_entries" does not exist/);
    expect(rowsOf(p)).toBe(before);
    expect(sql(`select count(*) from private.released_handles where handle_key = lower('${p.handle}')`)).toBe('0');
    expect(sql(`select to_regclass('auth.audit_log_entries') is not null`)).toBe('t');
    // With Auth's tables as they are, the same session deletes the account.
    expect((await rpc('delete_account', { p_confirm: p.handle }, token)).status).toBe(204);
    expect(rowsOf(p)).toBe('0');
  });
});

describe('Supabase Auth settings the account page relies on', () => {
  it('moves an email only when both inboxes confirm (AC-4, review SEC-2)', async () => {
    const p = await player('rei');
    const fresh = `db-new-${Date.now().toString(36)}@example.com`;
    const asked = await fetch(`${API}/auth/v1/user`, {
      method: 'PUT',
      headers: { apikey: KEY, authorization: `Bearer ${p.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ email: fresh }),
    });
    expect(asked.status).toBe(200);
    // Confirm the new address alone, as its inbox's link would.
    const token = sql(`select email_change_token_new from auth.users where id = '${p.id}'`);
    expect(token).not.toBe('');
    const v = await fetch(`${API}/auth/v1/verify?type=email_change&token=${token}&redirect_to=http://127.0.0.1:4173/`, { redirect: 'manual' });
    expect(v.status).toBe(303);
    expect(sql(`select email from auth.users where id = '${p.id}'`)).toBe(p.email);
  });

  it('asks a sign-in more than a day old to sign in again before a new password (AC-3, review SEC-1)', async () => {
    const p = await player('rei');
    const put = (token: string, body: object) =>
      fetch(`${API}/auth/v1/user`, {
        method: 'PUT',
        headers: { apikey: KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }).then(async (r) => ({ status: r.status, code: ((await r.json()) as { error_code?: string }).error_code }));
    const code = await codeSession(p);
    sql(`update auth.sessions set created_at = now() - interval '25 hours' where id in ('${sessionOf(p.token)}', '${sessionOf(code)}')`);
    expect(await put(p.token, { password: 'battery-staple-2', current_password: p.password })).toEqual({ status: 400, code: 'reauthentication_needed' });
    expect(await put(code, { password: 'battery-staple-2' })).toEqual({ status: 400, code: 'reauthentication_needed' });
    // A fresh sign-in can.
    const again = await authToken('password', { email: p.email, password: p.password });
    expect((await put((again.body as { access_token: string }).access_token, { password: 'battery-staple-2', current_password: p.password })).status).toBe(200);
  });
});
