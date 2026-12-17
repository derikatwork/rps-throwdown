-- Rock Paper Scissors Throwdown: the schema (SPEC.md, "Accounts and data").
--
-- Two schemas:
--   public   What the API exposes: profiles, unlocks, matches, the stats and leaderboard
--            views, and the functions the browser or the play function may call.
--   private  Never exposed by the API: the roster's unlock rules, the handle word list,
--            live matches (which hold the bot's next move) and every player's stats.
--
-- Nothing here trusts the browser. Matches are played by the `play` Edge Function
-- (docs/design/server-rounds.md), which calls play_start and play_throw with the
-- service-role key; play_throw records the finished match through record_match. The
-- browser can read its own rows and call only handle_status and choose_starter.
-- Row-level security and grants are in the next migration, policies.sql.

create extension if not exists citext with schema extensions;

create schema if not exists private;

/* ------------------------------------------------------------------ helpers */

-- The three throws and who beats whom: the same rule as src/game/resolve.ts.
create function private.is_move(m text) returns boolean
language sql immutable set search_path = '' as $$
  select m in ('strike', 'guard', 'grapple')
$$;

create function private.outcome(player text, opponent text) returns text
language sql immutable set search_path = '' as $$
  select case
    when player = opponent then 'tie'
    when (player, opponent) in (('strike', 'grapple'), ('grapple', 'guard'), ('guard', 'strike')) then 'win'
    else 'loss'
  end
$$;

/* ------------------------------------------------------------------- roster */

-- The eight fighters and how each is unlocked. This is the server's copy of the rules;
-- the `unlock` field in each src/fighters record is display text only, and
-- src/game/roster.test.ts fails if the two disagree.
--   starter          one of the three first picks; if not chosen, unlocks after n wins
--   totalWins        n match wins
--   perfectWins      n perfect (3–0) wins
--   winStreak        n match wins in a row
--   finishersLanded  n finishers
--   beatAll          a win over every fighter but one (you never face your own)
create table private.roster (
  fighter_id text primary key check (fighter_id ~ '^[a-z]{2,16}$'),
  position smallint not null unique,
  rule text not null check (rule in ('starter', 'totalWins', 'perfectWins', 'winStreak', 'finishersLanded', 'beatAll')),
  n integer check (n > 0),
  constraint rule_has_n check ((rule = 'beatAll') = (n is null))
);

insert into private.roster (fighter_id, position, rule, n) values
  ('rei', 1, 'starter', 2),
  ('nok', 2, 'starter', 3),
  ('jiwoo', 3, 'starter', 4),
  ('ana', 4, 'totalWins', 5),
  ('meilin', 5, 'perfectWins', 1),
  ('dmitri', 6, 'winStreak', 3),
  ('tetsuya', 7, 'finishersLanded', 5),
  ('ravi', 8, 'beatAll', null);

/* ------------------------------------------------------------------ handles */

-- Words a handle may not contain. `contains` words are blocked anywhere in the handle;
-- `part` words are short enough to sit inside ordinary words ("class", "title"), so they
-- are blocked only as a whole handle or a whole underscore-separated part. The list
-- is checked after folding case and common digit swaps (0→o, 1→i, 3→e, 4→a, 5→s, 7→t).
create table private.blocked_words (
  word text primary key check (word ~ '^[a-z]+$'),
  match text not null check (match in ('contains', 'part'))
);

insert into private.blocked_words (word, match) values
  ('fuck', 'contains'), ('fuk', 'contains'), ('shit', 'contains'), ('cunt', 'contains'),
  ('bitch', 'contains'), ('whore', 'contains'), ('slut', 'contains'), ('bastard', 'contains'),
  ('asshole', 'contains'), ('arsehole', 'contains'), ('dickhead', 'contains'), ('motherf', 'contains'),
  ('nigger', 'contains'), ('nigga', 'contains'), ('faggot', 'contains'), ('retard', 'contains'),
  ('tranny', 'contains'), ('kike', 'contains'), ('wetback', 'contains'), ('raghead', 'contains'),
  ('coon', 'part'), ('spic', 'part'), ('chink', 'part'), ('gook', 'part'), ('fag', 'part'), ('dyke', 'part'),
  ('nazi', 'contains'), ('hitler', 'contains'), ('kkk', 'contains'), ('rapist', 'contains'), ('rape', 'part'),
  ('pedo', 'contains'), ('paedo', 'contains'), ('molest', 'contains'),
  ('penis', 'contains'), ('vagina', 'contains'), ('dildo', 'contains'), ('porn', 'contains'),
  ('wank', 'contains'), ('twat', 'contains'), ('bollock', 'contains'), ('jizz', 'contains'),
  ('blowjob', 'contains'), ('handjob', 'contains'), ('cumshot', 'contains'), ('pussy', 'contains'),
  ('ass', 'part'), ('arse', 'part'), ('cum', 'part'), ('tit', 'part'), ('tits', 'part'), ('cock', 'part'),
  ('dick', 'part'), ('sex', 'part'), ('anal', 'part'), ('boob', 'part'), ('boobs', 'part'), ('piss', 'part');

-- Why a handle can't be used, or null if it can (uniqueness aside). The format matches
-- SPEC.md: 3–16 letters, digits and underscores.
create function private.handle_problem(h text) returns text
language plpgsql stable set search_path = '' as $$
declare
  folded text;
begin
  if h is null or h !~ '^[A-Za-z0-9_]{3,16}$' then
    return 'format';
  end if;
  folded := translate(lower(h), '013457', 'oieast');
  if exists (
    select 1 from private.blocked_words w
    where (w.match = 'contains' and strpos(replace(folded, '_', ''), w.word) > 0)
       or (w.match = 'part' and (w.word = replace(folded, '_', '') or w.word = any (string_to_array(folded, '_'))))
  ) then
    return 'blocked';
  end if;
  return null;
end
$$;

/* ------------------------------------------------------------------- tables */

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle extensions.citext not null unique,
  -- Null until the first-run pick; choose_starter sets it once and nothing changes it.
  starter_id text references private.roster (fighter_id),
  created_at timestamptz not null default now()
);

create function private.check_handle() returns trigger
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

create trigger profiles_check_handle
  before insert or update of handle on public.profiles
  for each row execute function private.check_handle();

-- One profile per user, made at sign-up from the handle the sign-up form sends in the
-- user metadata. A missing or unusable handle fails the sign-up itself, so there is
-- never an account without a profile.
create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, handle) values (new.id, new.raw_user_meta_data ->> 'handle');
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.create_profile();

-- Insert-only: a fighter, once unlocked, stays unlocked. Rows go only when the account does.
create table public.unlocks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  fighter_id text not null references private.roster (fighter_id),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, fighter_id)
);

create function private.refuse_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% rows cannot be changed', tg_table_name;
end
$$;

create trigger unlocks_insert_only before update on public.unlocks
  for each row execute function private.refuse_update();

-- One row per finished match, written only by record_match. Beyond the spec's columns:
--   seq            orders matches for streaks, even two in the same instant
--   forfeit        a match left unfinished, counted as a loss (design decision D2)
--   live_match_id  the live match it came from; unique, so a match is recorded once
--   throws         every exchange, ties included, for audits and replays
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  user_id uuid not null references public.profiles (id) on delete cascade,
  fighter_id text not null references private.roster (fighter_id),
  opponent_fighter_id text not null references private.roster (fighter_id),
  opponent_handle text not null check (opponent_handle ~ '^[A-Za-z]{2,24}_[0-9]{2}$'),
  result text not null check (result in ('win', 'loss')),
  rounds_won smallint not null check (rounds_won between 0 and 3),
  rounds_lost smallint not null check (rounds_lost between 0 and 3),
  perfect boolean not null,
  finisher_landed boolean not null,
  forfeit boolean not null default false,
  played_at timestamptz not null default now(),
  live_match_id uuid not null unique,
  throws jsonb not null check (jsonb_typeof(throws) = 'array'),
  constraint different_fighters check (fighter_id <> opponent_fighter_id),
  constraint finished_score check (
    case
      when forfeit then result = 'loss' and rounds_won < 3 and rounds_lost < 3
      when result = 'win' then rounds_won = 3 and rounds_lost < 3
      else rounds_lost = 3 and rounds_won < 3
    end
  ),
  -- A perfect is a 3–0 win; the finisher fires on every perfect and nowhere else.
  constraint perfect_is_three_nil check (perfect = (result = 'win' and rounds_lost = 0)),
  constraint finisher_on_perfect check (finisher_landed = perfect)
);

create index matches_user_seq on public.matches (user_id, seq);

create trigger matches_insert_only before update on public.matches
  for each row execute function private.refuse_update();

-- A match being played. Holds the bot's next move and the nonce that seals it, so it
-- lives in the private schema, which the API never exposes. One per account.
create table private.live_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  fighter_id text not null references private.roster (fighter_id),
  opponent_fighter_id text not null references private.roster (fighter_id),
  opponent_handle text not null check (opponent_handle ~ '^[A-Za-z]{2,24}_[0-9]{2}$'),
  tier text not null check (tier in ('novice', 'veteran', 'master')),
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  player_health smallint not null default 3 check (player_health between 1 and 3),
  opponent_health smallint not null default 3 check (opponent_health between 1 and 3),
  pending_move text not null check (private.is_move(pending_move)),
  pending_nonce text not null check (pending_nonce ~ '^[0-9a-f]{32}$'),
  created_at timestamptz not null default now(),
  last_throw_at timestamptz,
  check (fighter_id <> opponent_fighter_id)
);

/* -------------------------------------------------------------------- stats */

-- Every player's record. The spec has a materialized view refreshed after each match,
-- but a refresh recomputes every player's record and takes a lock that makes every
-- other match wait for it: at 200,000 matches, recording one took 0.9 s. So this is a
-- table with the same columns, and record_match rewrites only the one player's row.
create table private.stats (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  wins int not null default 0,
  losses int not null default 0,
  perfects int not null default 0,
  finishers int not null default 0,
  best_streak int not null default 0,
  current_streak int not null default 0,
  fighters_beaten int not null default 0
);

-- One player's record, worked out from their matches. A win streak is the run of wins
-- since the last loss: each loss starts a new run, so `run` numbers them.
create function private.player_stats(p_user uuid) returns private.stats
language sql stable set search_path = '' as $$
  with m as (
    select result, perfect, finisher_landed, opponent_fighter_id,
           sum((result = 'loss')::int) over (order by seq) as run
    from public.matches
    where user_id = p_user
  ),
  runs as (
    select run, count(*) filter (where result = 'win') as wins_in_run
    from m
    group by run
  )
  select
    p_user,
    (count(*) filter (where m.result = 'win'))::int,
    (count(*) filter (where m.result = 'loss'))::int,
    (count(*) filter (where m.perfect))::int,
    (count(*) filter (where m.finisher_landed))::int,
    coalesce((select max(r.wins_in_run) from runs r), 0)::int,
    coalesce((select r.wins_in_run from runs r order by r.run desc limit 1), 0)::int,
    (count(distinct m.opponent_fighter_id) filter (where m.result = 'win'))::int
  from m
$$;

-- The signed-in player's own record. A player with no matches has no row yet.
create view public.stats with (security_barrier = true) as
  select user_id, wins, losses, perfects, finishers, best_streak, current_streak, fighters_beaten
  from private.stats
  where user_id = (select auth.uid());

-- The public leaderboard: handle, wins and perfects only. Never ids or emails.
create view public.leaderboard with (security_barrier = true) as
  select p.handle::text as handle, s.wins, s.perfects
  from private.stats s
  join public.profiles p on p.id = s.user_id
  where s.wins > 0
  order by s.wins desc, s.perfects desc, p.handle;

/* ------------------------------------------------------------------ unlocks */

-- Unlock every fighter whose rule the player's record now meets, and return the new
-- ones in roster order. Nothing unlocks before the starter pick.
create function private.evaluate_unlocks(p_user uuid) returns text[]
language plpgsql set search_path = '' as $$
declare
  s private.stats;
  roster_size int;
  unlocked text[];
begin
  if not exists (select 1 from public.profiles where id = p_user and starter_id is not null) then
    return '{}';
  end if;
  select * into s from private.stats where user_id = p_user;
  if not found then
    return '{}';
  end if;
  select count(*) into roster_size from private.roster;

  with granted as (
    insert into public.unlocks (user_id, fighter_id)
    select p_user, r.fighter_id
    from private.roster r
    where case r.rule
      when 'starter' then s.wins >= r.n
      when 'totalWins' then s.wins >= r.n
      when 'perfectWins' then s.perfects >= r.n
      when 'winStreak' then s.best_streak >= r.n
      when 'finishersLanded' then s.finishers >= r.n
      when 'beatAll' then s.fighters_beaten >= roster_size - 1
      else false
    end
    on conflict do nothing
    returning fighter_id
  )
  select coalesce(array_agg(g.fighter_id order by r.position), '{}') into unlocked
  from granted g
  join private.roster r using (fighter_id);
  return unlocked;
end
$$;

/* ------------------------------------------------------------- record_match */

-- Record a finished (or forfeited) match and return the fighters it unlocked.
--
-- The result is worked out here from the throws alone: every exchange is re-resolved
-- with the 3×3 rule, the round counts must show a finished best-of-five (or, for a
-- forfeit, an unfinished one), and `perfect` and `finisher_landed` are derived, never
-- taken from the caller. Each live match is recorded once: a second call for the same
-- live_match_id changes nothing and returns no unlocks.
--
-- Only the play function's service role may call it (policies.sql).
create function public.record_match(
  p_user uuid,
  p_live_match uuid,
  p_fighter text,
  p_opponent text,
  p_handle text,
  p_throws jsonb,
  p_forfeit boolean
) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  t jsonb;
  won int := 0;
  lost int := 0;
  v_result text;
  v_perfect boolean;
  v_id uuid;
begin
  if jsonb_typeof(p_throws) is distinct from 'array' then
    raise exception 'bad_throws' using detail = 'throws must be an array';
  end if;
  if not exists (select 1 from public.unlocks where user_id = p_user and fighter_id = p_fighter) then
    raise exception 'fighter_locked';
  end if;

  for t in select value from jsonb_array_elements(p_throws) loop
    if won = 3 or lost = 3 then
      raise exception 'bad_throws' using detail = 'throws after the match was decided';
    end if;
    if not (private.is_move(t ->> 'player') and private.is_move(t ->> 'opponent')) then
      raise exception 'bad_throws' using detail = 'unknown move';
    end if;
    if (t ->> 'outcome') is distinct from private.outcome(t ->> 'player', t ->> 'opponent') then
      raise exception 'bad_throws' using detail = 'outcome does not follow from the moves';
    end if;
    won := won + ((t ->> 'outcome') = 'win')::int;
    lost := lost + ((t ->> 'outcome') = 'loss')::int;
  end loop;

  if p_forfeit then
    if won = 3 or lost = 3 then
      raise exception 'bad_throws' using detail = 'a decided match cannot be forfeited';
    end if;
    v_result := 'loss';
  elsif won = 3 then
    v_result := 'win';
  elsif lost = 3 then
    v_result := 'loss';
  else
    raise exception 'bad_throws' using detail = 'the match is not finished';
  end if;
  v_perfect := v_result = 'win' and lost = 0;

  insert into public.matches (
    user_id, fighter_id, opponent_fighter_id, opponent_handle, result,
    rounds_won, rounds_lost, perfect, finisher_landed, forfeit, live_match_id, throws
  ) values (
    p_user, p_fighter, p_opponent, p_handle, v_result,
    won, lost, v_perfect, v_perfect, p_forfeit, p_live_match, p_throws
  )
  on conflict (live_match_id) do nothing
  returning id into v_id;

  if v_id is null then
    return '{}';
  end if;
  -- This player's record, and only theirs.
  insert into private.stats select * from private.player_stats(p_user)
  on conflict (user_id) do update set
    wins = excluded.wins,
    losses = excluded.losses,
    perfects = excluded.perfects,
    finishers = excluded.finishers,
    best_streak = excluded.best_streak,
    current_streak = excluded.current_streak,
    fighters_beaten = excluded.fighters_beaten;
  return private.evaluate_unlocks(p_user);
end
$$;

/* ----------------------------------------------------- the browser's calls */

-- Whether a handle can be taken: 'ok', 'format', 'blocked' or 'taken'. Lets the
-- sign-up form explain a refusal before the account is created.
create function public.handle_status(p_handle text) returns text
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

-- The first-run pick: one of the three starters, once. Writes profiles.starter_id and
-- the first unlock in one step. There is no way to change it afterwards.
create function public.choose_starter(p_fighter text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_current text;
begin
  if v_user is null then
    raise exception 'not_signed_in';
  end if;
  select starter_id into v_current from public.profiles where id = v_user for update;
  if not found then
    raise exception 'no_profile';
  end if;
  if v_current is not null then
    raise exception 'starter_already_chosen';
  end if;
  if not exists (select 1 from private.roster where fighter_id = p_fighter and rule = 'starter') then
    raise exception 'not_a_starter';
  end if;
  update public.profiles set starter_id = p_fighter where id = v_user;
  insert into public.unlocks (user_id, fighter_id) values (v_user, p_fighter);
end
$$;

/* ------------------------------------------------- the play function's calls */
-- All of these take the user id from the play function, which has checked the
-- caller's session. None is callable from the browser (policies.sql).

-- What the play function needs to set up a match: the starter, the unlocked
-- fighters, how many matches count toward the difficulty tier, and the last match
-- (for a rematch against the same opponent).
create function public.play_context(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'starter', p.starter_id,
    'unlocked', coalesce((
      select jsonb_agg(u.fighter_id order by r.position)
      from public.unlocks u join private.roster r using (fighter_id)
      where u.user_id = p.id
    ), '[]'::jsonb),
    'completed', (select count(*) from public.matches m where m.user_id = p.id),
    'live', exists (select 1 from private.live_matches l where l.user_id = p.id),
    'last', (
      select jsonb_build_object('fighter', m.fighter_id, 'opponent', m.opponent_fighter_id, 'handle', m.opponent_handle)
      from public.matches m where m.user_id = p.id order by m.seq desc limit 1
    )
  )
  from public.profiles p
  where p.id = p_user
$$;

-- Forfeit a live match: record it as a loss and remove it. Returns its id.
create function private.forfeit(l private.live_matches) returns uuid
language plpgsql set search_path = '' as $$
begin
  perform public.record_match(l.user_id, l.id, l.fighter_id, l.opponent_fighter_id, l.opponent_handle, l.history, true);
  delete from private.live_matches where id = l.id;
  return l.id;
end
$$;

-- How long a live match waits for its next throw before it counts as a forfeit.
create function private.live_match_ttl() returns interval
language sql immutable set search_path = '' as $$ select interval '15 minutes' $$;

-- Start a match. Any live match the player left is forfeited first (D2). The play
-- function has chosen the opponent, handle and tier, and the bot's first move.
create function public.play_start(
  p_user uuid,
  p_fighter text,
  p_opponent text,
  p_handle text,
  p_tier text,
  p_move text,
  p_nonce text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  old private.live_matches;
  forfeited uuid;
  v_id uuid;
begin
  -- One start at a time per player.
  perform 1 from public.profiles where id = p_user for update;
  if not found then
    raise exception 'no_profile';
  end if;
  if not exists (select 1 from public.unlocks where user_id = p_user and fighter_id = p_fighter) then
    raise exception 'fighter_locked';
  end if;
  if p_opponent = p_fighter or not exists (select 1 from private.roster where fighter_id = p_opponent) then
    raise exception 'bad_opponent';
  end if;

  -- Each start can forfeit the last one, and every forfeit is a recorded match, so
  -- starts are held to the same pace as throws.
  select * into old from private.live_matches where user_id = p_user for update;
  if found then
    if old.created_at > clock_timestamp() - interval '1500 milliseconds' then
      raise exception 'too_fast';
    end if;
    forfeited := private.forfeit(old);
  end if;

  insert into private.live_matches (user_id, fighter_id, opponent_fighter_id, opponent_handle, tier, pending_move, pending_nonce)
  values (p_user, p_fighter, p_opponent, p_handle, p_tier, p_move, p_nonce)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'forfeited', forfeited);
end
$$;

-- The player's live match, bot move included (the play function never passes it on),
-- or null. A match idle for longer than the time limit is forfeited here instead.
create function public.play_live(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l private.live_matches;
begin
  select * into l from private.live_matches where user_id = p_user for update;
  if not found then
    return null;
  end if;
  if coalesce(l.last_throw_at, l.created_at) < now() - private.live_match_ttl() then
    return jsonb_build_object('expired', private.forfeit(l));
  end if;
  return to_jsonb(l);
end
$$;

-- Play throw p_n of a match. The bot's move was fixed before the pick arrived; the
-- play function passes the move it has chosen for the next throw, from the history
-- including this one, which is used only if the match goes on.
--
--   * Throw n is taken once. Sending the last throw again with the same pick returns
--     the same answer, so a dropped response is safe to retry; a different pick is
--     refused, as is any number but the next.
--   * Throws must be at least 1.5 seconds apart (D5). The game can't go faster.
--   * The deciding throw records the match and returns the result and any unlocks.
create function public.play_throw(
  p_user uuid,
  p_match uuid,
  p_n int,
  p_pick text,
  p_auto boolean,
  p_next_move text,
  p_next_nonce text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l private.live_matches;
  done public.matches;
  thrown int;
  entry jsonb;
  v_history jsonb;
  ph int;
  oh int;
  unlocked text[];
begin
  if not private.is_move(p_pick) then
    raise exception 'bad_pick';
  end if;

  select * into l from private.live_matches where id = p_match and user_id = p_user for update;
  if not found then
    -- Already over? Only the deciding throw can be asked for again.
    select * into done from public.matches where live_match_id = p_match and user_id = p_user;
    if not found then
      raise exception 'no_live_match';
    end if;
    if done.forfeit or p_n <> jsonb_array_length(done.throws) then
      raise exception 'match_over';
    end if;
    entry := done.throws -> (p_n - 1);
    if entry ->> 'player' <> p_pick then
      raise exception 'pick_mismatch';
    end if;
    return jsonb_build_object(
      'entry', entry,
      'health', jsonb_build_object('player', 3 - done.rounds_lost, 'opponent', 3 - done.rounds_won),
      'final', jsonb_build_object(
        'result', done.result, 'rounds_won', done.rounds_won, 'rounds_lost', done.rounds_lost,
        'perfect', done.perfect, 'finisher_landed', done.finisher_landed,
        'unlocked', coalesce((
          select jsonb_agg(u.fighter_id order by r.position)
          from public.unlocks u join private.roster r using (fighter_id)
          where u.user_id = p_user and u.unlocked_at = done.played_at
        ), '[]'::jsonb)
      ),
      'replay', true
    );
  end if;

  thrown := jsonb_array_length(l.history);
  if p_n = thrown and thrown > 0 then
    entry := l.history -> (thrown - 1);
    if entry ->> 'player' <> p_pick then
      raise exception 'pick_mismatch';
    end if;
    return jsonb_build_object(
      'entry', entry,
      'health', jsonb_build_object('player', l.player_health, 'opponent', l.opponent_health),
      'pending', jsonb_build_object('move', l.pending_move, 'nonce', l.pending_nonce),
      'replay', true
    );
  end if;
  if p_n <> thrown + 1 then
    raise exception 'out_of_order';
  end if;
  if thrown >= 100 then
    raise exception 'too_many_throws';
  end if;
  if l.last_throw_at is not null and l.last_throw_at > clock_timestamp() - interval '1500 milliseconds' then
    raise exception 'too_fast';
  end if;

  entry := jsonb_build_object(
    'n', p_n,
    'player', p_pick,
    'opponent', l.pending_move,
    'outcome', private.outcome(p_pick, l.pending_move),
    'auto', coalesce(p_auto, false),
    'nonce', l.pending_nonce
  );
  v_history := l.history || jsonb_build_array(entry);
  ph := l.player_health - ((entry ->> 'outcome') = 'loss')::int;
  oh := l.opponent_health - ((entry ->> 'outcome') = 'win')::int;

  if ph = 0 or oh = 0 then
    unlocked := public.record_match(p_user, l.id, l.fighter_id, l.opponent_fighter_id, l.opponent_handle, v_history, false);
    delete from private.live_matches where id = l.id;
    select * into done from public.matches where live_match_id = l.id;
    return jsonb_build_object(
      'entry', entry,
      'health', jsonb_build_object('player', ph, 'opponent', oh),
      'final', jsonb_build_object(
        'result', done.result, 'rounds_won', done.rounds_won, 'rounds_lost', done.rounds_lost,
        'perfect', done.perfect, 'finisher_landed', done.finisher_landed,
        'unlocked', to_jsonb(unlocked)
      )
    );
  end if;

  if not private.is_move(p_next_move) or p_next_nonce is null then
    raise exception 'next_move_required';
  end if;
  update private.live_matches
     set history = v_history,
         player_health = ph,
         opponent_health = oh,
         pending_move = p_next_move,
         pending_nonce = p_next_nonce,
         last_throw_at = clock_timestamp()
   where id = l.id;
  return jsonb_build_object(
    'entry', entry,
    'health', jsonb_build_object('player', ph, 'opponent', oh),
    'pending', jsonb_build_object('move', p_next_move, 'nonce', p_next_nonce)
  );
end
$$;
