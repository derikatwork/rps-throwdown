-- Rollback of 20261217000200_account.sql: removes the account page's view, index and
-- functions, the handle cool-down and holds, and puts milestone 7's handle checks back.
-- The Supabase CLI has no down migrations: on a deployed project, apply this as a new
-- forward migration. Tested forward, back and forward: scripts/rollback-check.sh.
--
-- What it can't undo: an account deleted with delete_account is gone, and comes back only
-- from a backup (docs/database.md, "Backups and recovery"). The record of each player's
-- last rename and the held handles are dropped with their tables.

drop function public.delete_account(text);
drop function public.change_handle(text);
drop function private.inbox_methods();

-- Milestone 7's versions, from 20261217000000_schema.sql.
create or replace function private.check_handle() returns trigger
language plpgsql set search_path = '' as $$
declare
  problem text := private.handle_problem(new.handle::text);
begin
  if problem is not null then
    raise exception 'handle_%', problem using hint = 'Handles are 3–16 letters, digits or underscores.';
  end if;
  return new;
end
$$;

-- Whether a handle can be taken: 'ok', 'format', 'blocked' or 'taken'. Lets the
-- sign-up form explain a refusal before the account is created.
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
  if exists (select 1 from public.profiles where handle operator(extensions.=) p_handle::extensions.citext) then
    return 'taken';
  end if;
  return 'ok';
end
$$;

drop function private.sweep_released_handles();
drop function private.handle_held(text, uuid);
drop table private.released_handles;
drop table private.handle_changes;
drop function private.handle_hold();
drop function private.handle_cooldown();

drop index public.matches_user_fighter;
drop view public.fighter_records;
