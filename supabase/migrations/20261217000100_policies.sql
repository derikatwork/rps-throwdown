-- Row-level security and grants (SPEC.md, "Security").
--
-- The rule for the browser: it may read its own rows and nothing else, and it writes
-- nothing directly. Every write goes through a function that checks it:
--   choose_starter   the one first-run pick
--   the play function, with the service role: play_start, play_throw, play_live,
--                    play_context and record_match
-- So there are read policies and no write policies. Without a write grant either, even
-- a policy added by mistake later could not open a table to writes.

/* ------------------------------------------------------- the private schema */

revoke all on schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

-- RLS on with no policies, in case the schema is ever exposed by mistake.
alter table private.roster enable row level security;
alter table private.blocked_words enable row level security;
alter table private.live_matches enable row level security;

/* ----------------------------------------------------------- public tables */

alter table public.profiles enable row level security;
alter table public.unlocks enable row level security;
alter table public.matches enable row level security;

revoke all on public.profiles, public.unlocks, public.matches from public, anon, authenticated;
grant select on public.profiles, public.unlocks, public.matches to authenticated;

create policy "read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create policy "read own unlocks" on public.unlocks
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "read own matches" on public.matches
  for select to authenticated using ((select auth.uid()) = user_id);

/* -------------------------------------------------------------------- views */

-- public.stats filters to the caller's own row; public.leaderboard shows handle,
-- wins and perfects only.
revoke all on public.stats, public.leaderboard from public, anon, authenticated;
grant select on public.stats to authenticated;
grant select on public.leaderboard to anon, authenticated;

/* ---------------------------------------------------------------- functions */

-- Postgres lets everyone execute a new function, and Supabase grants the API roles
-- too, so take it all back and grant each function to exactly who needs it.
revoke all on function public.handle_status(text) from public, anon, authenticated;
revoke all on function public.choose_starter(text) from public, anon, authenticated;
revoke all on function public.record_match(uuid, uuid, text, text, text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.play_context(uuid) from public, anon, authenticated;
revoke all on function public.play_start(uuid, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.play_live(uuid) from public, anon, authenticated;
revoke all on function public.play_throw(uuid, uuid, int, text, boolean, text, text) from public, anon, authenticated;

grant execute on function public.handle_status(text) to anon, authenticated;
grant execute on function public.choose_starter(text) to authenticated;

grant execute on function public.record_match(uuid, uuid, text, text, text, jsonb, boolean) to service_role;
grant execute on function public.play_context(uuid) to service_role;
grant execute on function public.play_start(uuid, text, text, text, text, text, text) to service_role;
grant execute on function public.play_live(uuid) to service_role;
grant execute on function public.play_throw(uuid, uuid, int, text, boolean, text, text) to service_role;
