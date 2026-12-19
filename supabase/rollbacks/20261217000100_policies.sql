-- Rollback of 20261217000100_policies.sql: row-level security off, the policies gone, and
-- the grants back to what Postgres and Supabase give a new object. This opens every table
-- to the API roles again: apply it only on the way to rolling back the schema itself
-- (20261217000000_schema.sql), never on its own on a live project.
-- The Supabase CLI has no down migrations: on a deployed project, apply this as a new
-- forward migration. Tested forward, back and forward: scripts/rollback-check.sh.

alter default privileges for role postgres grant execute on functions to public;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated;
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated;

grant all on function public.handle_status(text) to public, anon, authenticated;
grant all on function public.choose_starter(text) to public, anon, authenticated;
grant all on function public.record_match(uuid, uuid, text, text, text, jsonb, boolean) to public, anon, authenticated;
grant all on function public.play_context(uuid) to public, anon, authenticated;
grant all on function public.play_start(uuid, text, text, text, text, text, text) to public, anon, authenticated;
grant all on function public.play_live(uuid) to public, anon, authenticated;
grant all on function public.play_throw(uuid, uuid, int, text, boolean, text, text) to public, anon, authenticated;

grant all on public.stats, public.leaderboard to anon, authenticated;

drop policy "read own matches" on public.matches;
drop policy "read own unlocks" on public.unlocks;
drop policy "read own profile" on public.profiles;
grant all on public.profiles, public.unlocks, public.matches to anon, authenticated;

alter table public.matches disable row level security;
alter table public.unlocks disable row level security;
alter table public.profiles disable row level security;

alter table private.stats disable row level security;
alter table private.live_matches disable row level security;
alter table private.blocked_words disable row level security;
alter table private.roster disable row level security;

grant execute on all functions in schema private to public;
