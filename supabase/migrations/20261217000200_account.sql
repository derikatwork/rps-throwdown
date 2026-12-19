-- Milestone 8: the account page (SPEC.md, "The account page").
--
-- What the page reads, beyond the profile, unlocks, matches and stats it can already see:
--   fighter_records  each fighter the player has played: matches, wins and perfects
-- What it can change, each through a function that checks it:
--   change_handle    a new handle, held to the same rules as at sign-up, at most once a day
--   delete_account   the account and every row it owns, after a typed confirmation and
--                    a code from the account's inbox
-- A handle given up is kept for its last owner for 30 days, so nobody else can take a
-- known name the moment it is let go (review SEC-3).
--
-- As before, the browser gets no write grant or write policy on any table.
-- Rollback: supabase/rollbacks/20261217000200_account.sql.

/* ------------------------------------------------------------ fighter records */

-- Matches played, won and perfect with each fighter. It runs with the caller's rights and
-- filters on the caller itself, as public.stats does, so it shows the caller's own rows
-- even to a role that bypasses row-level security (review SEC-5).
create view public.fighter_records with (security_invoker = true) as
  select
    fighter_id,
    count(*)::int as played,
    (count(*) filter (where result = 'win'))::int as won,
    (count(*) filter (where perfect))::int as perfects
  from public.matches
  where user_id = (select auth.uid())
  group by fighter_id;

-- The view reads only these columns, so it is served from the index alone (review DB-7).
create index matches_user_fighter on public.matches (user_id, fighter_id) include (result, perfect);

/* ----------------------------------------------------------------- handles */

-- How long a player waits between renames, and how long a handle given up stays theirs.
create function private.handle_cooldown() returns interval
language sql immutable set search_path = '' as $$ select interval '24 hours' $$;

create function private.handle_hold() returns interval
language sql immutable set search_path = '' as $$ select interval '30 days' $$;

-- Each player's last rename. Written by change_handle alone.
create table private.handle_changes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  changed_at timestamptz not null
);

-- Handles given up: by a rename, kept for the player who gave it up; by a deletion, kept
-- for nobody, and the deleted account's id is not kept (review DB-1). Keyed in lower case,
-- as handles are unique regardless of case.
create table private.released_handles (
  handle_key text primary key check (handle_key = lower(handle_key)),
  user_id uuid references auth.users (id) on delete set null,
  released_at timestamptz not null
);
create index released_handles_released_at on private.released_handles (released_at);

-- Whether a handle is held for someone other than p_user. A handle held for nobody (its
-- account was deleted) is held against everyone, signed in or not.
create function private.handle_held(h text, p_user uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from private.released_handles r
    where r.handle_key = lower(h)
      and r.released_at > now() - private.handle_hold()
      and (r.user_id is null or r.user_id is distinct from p_user)
  )
$$;

-- Holds past their time, cleared as handles change. No row outlives its hold by much.
create function private.sweep_released_handles() returns void
language sql set search_path = '' as $$
  delete from private.released_handles where released_at <= now() - private.handle_hold()
$$;

-- The profiles trigger refuses a held handle too, at sign-up and on a rename. This
-- replaces milestone 7's version, which checked the format and the word list only.
create or replace function private.check_handle() returns trigger
language plpgsql set search_path = '' as $$
declare
  problem text := private.handle_problem(new.handle::text);
begin
  if problem is not null then
    raise exception 'handle_%', problem using hint = 'Handles are 3–16 letters, digits or underscores.';
  end if;
  if private.handle_held(new.handle::text, new.id) then
    raise exception 'handle_taken' using hint = 'That handle was given up recently and is still held.';
  end if;
  return new;
end
$$;

-- As milestone 7's, and a held handle reads as taken, so the sign-up form says so.
create or replace function public.handle_status(p_handle text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  problem text := private.handle_problem(p_handle);
begin
  if problem is not null then
    return problem;
  end if;
  -- citext's own operator: with an empty search_path a bare = would compare as plain,
  -- case-sensitive text.
  if exists (select 1 from public.profiles where handle operator(extensions.=) p_handle::extensions.citext)
     or private.handle_held(p_handle, (select auth.uid())) then
    return 'taken';
  end if;
  return 'ok';
end
$$;

-- A new handle for the signed-in player: 'ok', or why not: 'format', 'blocked' or
-- 'taken', as handle_status answers, or 'too_soon' within a day of the last rename.
-- Changing only the case of the current handle is allowed at any time. The old handle is
-- held for this player for 30 days; taking it back clears the hold.
create function public.change_handle(p_handle text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_old text;
  problem text;
begin
  if v_user is null then
    raise exception 'not_signed_in';
  end if;
  problem := private.handle_problem(p_handle);
  if problem is not null then
    return problem;
  end if;
  -- One rename at a time per player; also the lock every account change takes first.
  select handle::text into v_old from public.profiles where id = v_user for update;
  if not found then
    raise exception 'no_profile';
  end if;
  if v_old = p_handle then
    return 'ok';
  end if;
  if lower(v_old) <> lower(p_handle) then
    if exists (select 1 from private.handle_changes where user_id = v_user and changed_at > now() - private.handle_cooldown()) then
      return 'too_soon';
    end if;
    if private.handle_held(p_handle, v_user) then
      return 'taken';
    end if;
  end if;
  begin
    update public.profiles set handle = p_handle where id = v_user;
  exception when unique_violation then
    return 'taken';
  end;
  -- The handle sent at sign-up stays in the account's metadata, and so in every token.
  -- Nothing reads it after sign-up; keep it in step rather than leave the old one there (review DB-8).
  update auth.users set raw_user_meta_data = jsonb_set(coalesce(raw_user_meta_data, '{}'), '{handle}', to_jsonb(p_handle)) where id = v_user;
  if lower(v_old) <> lower(p_handle) then
    perform private.sweep_released_handles();
    delete from private.released_handles where handle_key = lower(p_handle);
    insert into private.released_handles (handle_key, user_id, released_at) values (lower(v_old), v_user, now())
      on conflict (handle_key) do update set user_id = excluded.user_id, released_at = excluded.released_at;
    insert into private.handle_changes (user_id, changed_at) values (v_user, now())
      on conflict (user_id) do update set changed_at = excluded.changed_at;
  end if;
  return 'ok';
end
$$;

/* ---------------------------------------------------------- deleting an account */

-- How a sign-in proved the player holds the account's inbox, as Supabase Auth records it
-- in auth.mfa_amr_claims: an emailed code or link. A password doesn't count: it can be
-- reset from a session left open (review SEC-1).
create function private.inbox_methods() returns text[]
language sql immutable set search_path = '' as $$ select array['otp', 'magiclink'] $$;

-- Delete the signed-in player's account. The player types their handle to confirm, and it
-- must match exactly. The session making the call must have signed in with a code from
-- the account's inbox within the last 10 minutes: the page emails one and checks it just
-- before calling this, so a session left open, or a stolen token, can't delete the account.
-- Supabase Auth records each session's sign-ins in auth.mfa_amr_claims; refreshing a
-- session doesn't change them.
--
-- Deleting the auth user cascades to the profile, and from there to unlocks, matches,
-- stats and any live match; Supabase Auth's own rows (sessions, refresh tokens,
-- identities, one-time tokens) go with it. Two of Auth's tables have no foreign key to
-- the user and are cleared here: the PKCE flow state, and the audit log, which names the
-- account's id and email (review DB-1). The handle is held for nobody for 30 days.
create function public.delete_account(p_confirm text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v_handle text;
begin
  if v_user is null then
    raise exception 'not_signed_in';
  end if;
  -- The profile first, as every function that writes a player's rows locks it (review DB-3).
  select handle::text into v_handle from public.profiles where id = v_user for update;
  if not found then
    raise exception 'no_profile';
  end if;
  if p_confirm is distinct from v_handle then
    raise exception 'confirmation_mismatch';
  end if;
  if v_session is null or not exists (
    select 1
    from auth.sessions s
    join auth.mfa_amr_claims c on c.session_id = s.id
    where s.id = v_session
      and s.user_id = v_user
      and c.authentication_method = any (private.inbox_methods())
      and c.updated_at > now() - interval '10 minutes'
  ) then
    raise exception 'sign_in_again';
  end if;
  perform private.sweep_released_handles();
  insert into private.released_handles (handle_key, user_id, released_at) values (lower(v_handle), null, now())
    on conflict (handle_key) do update set user_id = null, released_at = excluded.released_at;
  delete from auth.flow_state where user_id = v_user;
  -- As the actor (its own sign-ins and changes), or as the subject of an admin's action.
  delete from auth.audit_log_entries where payload ->> 'actor_id' = v_user::text or payload -> 'traits' ->> 'user_id' = v_user::text;
  delete from auth.users where id = v_user;
end
$$;

/* ------------------------------------------------------------------- grants */

-- New objects start closed (policies.sql); open exactly these. Supabase grants its
-- service role everything by default: that is closed too, as nothing server-side uses them
-- (review DB-10).
revoke all on public.fighter_records from public, anon, authenticated, service_role;
grant select on public.fighter_records to authenticated;

revoke all on function public.change_handle(text) from public, anon, authenticated, service_role;
revoke all on function public.delete_account(text) from public, anon, authenticated, service_role;
grant execute on function public.change_handle(text) to authenticated;
grant execute on function public.delete_account(text) to authenticated;

revoke all on function private.handle_cooldown(), private.handle_hold(), private.handle_held(text, uuid),
  private.sweep_released_handles(), private.inbox_methods() from public, anon, authenticated;
