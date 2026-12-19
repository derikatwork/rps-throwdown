-- Rollback of 20261217000000_schema.sql: milestone 7's tables, views and functions.
-- This deletes every player's game data: profiles, unlocks, matches, stats and live
-- matches. Supabase Auth's users stay. Take a backup first (docs/database.md).
-- The citext extension stays: it holds no data, and something else may use it.
-- The Supabase CLI has no down migrations: on a deployed project, apply this as a new
-- forward migration. Tested forward, back and forward: scripts/rollback-check.sh.

drop trigger on_auth_user_created on auth.users;

drop view public.leaderboard;
drop view public.stats;

drop function public.play_throw;
drop function public.play_live;
drop function public.play_start;
drop function public.play_context;
drop function public.choose_starter;
drop function public.handle_status;
drop function public.record_match;

-- The private schema first: its tables hang off profiles, and the public tables' triggers
-- and fighter references go with it.
drop schema private cascade;

drop table public.matches;
drop table public.unlocks;
drop table public.profiles;
