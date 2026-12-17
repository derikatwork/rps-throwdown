-- Milestone 8: the account page (SPEC.md, "The account page").
--
-- What the page reads, beyond the profile, unlocks, matches and stats it can already see:
--   fighter_records  each fighter the player has played: matches, wins and perfects
-- What it can change, each through a function that checks it:
--   change_handle    a new handle, held to the same rules as at sign-up
--   delete_account   the account and every row it owns, after a typed confirmation and
--                    a fresh sign-in
--
-- As before, the browser gets no write grant or write policy on any table.

/* ------------------------------------------------------------ fighter records */

-- Matches played, won and perfect with each fighter. It runs with the caller's rights,
-- so the read policy on matches limits it to the caller's own rows.
create view public.fighter_records with (security_invoker = true) as
  select
    fighter_id,
    count(*)::int as played,
    (count(*) filter (where result = 'win'))::int as won,
    (count(*) filter (where perfect))::int as perfects
  from public.matches
  group by fighter_id;

/* ----------------------------------------------------------------- handles */

-- A new handle for the signed-in player: 'ok', or why not ('format', 'blocked' or
-- 'taken'), the same answers as handle_status. Changing only the case of the current
-- handle is allowed. The profiles trigger checks the handle again on the way in.
create function public.change_handle(p_handle text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  problem text;
  changed int;
begin
  if v_user is null then
    raise exception 'not_signed_in';
  end if;
  problem := private.handle_problem(p_handle);
  if problem is not null then
    return problem;
  end if;
  begin
    update public.profiles set handle = p_handle where id = v_user;
    get diagnostics changed = row_count;
  exception when unique_violation then
    return 'taken';
  end;
  if changed = 0 then
    raise exception 'no_profile';
  end if;
  return 'ok';
end
$$;

/* ---------------------------------------------------------- deleting an account */

-- Delete the signed-in player's account. The player types their handle to confirm, and
-- it must match exactly. Deleting the auth user cascades to the profile, and from there
-- to unlocks, matches, stats and any live match; Supabase Auth's own rows (sessions,
-- refresh tokens, identities) go with it, so the session can't be refreshed afterwards.
--
-- It also takes a fresh sign-in (milestone 8 review, R1): the session making the call
-- must have signed in within the last 10 minutes. A session left open on a shared
-- computer, or a stolen token, can't delete the account; the page signs in again with
-- the password first. Supabase Auth records when each session signed in, by password,
-- link or code, in auth.mfa_amr_claims, and refreshing a session doesn't change it.
create function public.delete_account(p_confirm text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_session text := auth.jwt() ->> 'session_id';
  v_handle text;
begin
  if v_user is null then
    raise exception 'not_signed_in';
  end if;
  select handle::text into v_handle from public.profiles where id = v_user;
  if not found then
    raise exception 'no_profile';
  end if;
  if p_confirm is distinct from v_handle then
    raise exception 'confirmation_mismatch';
  end if;
  if not exists (
    select 1
    from auth.sessions s
    join auth.mfa_amr_claims c on c.session_id = s.id
    where s.id::text = v_session and s.user_id = v_user and c.updated_at > now() - interval '10 minutes'
  ) then
    raise exception 'sign_in_again';
  end if;
  delete from auth.users where id = v_user;
end
$$;

/* ------------------------------------------------------------------- grants */

-- New objects start closed (policies.sql); open exactly these.
revoke all on public.fighter_records from public, anon, authenticated;
grant select on public.fighter_records to authenticated;

revoke all on function public.change_handle(text) from public, anon, authenticated;
revoke all on function public.delete_account(text) from public, anon, authenticated;
grant execute on function public.change_handle(text) to authenticated;
grant execute on function public.delete_account(text) to authenticated;
