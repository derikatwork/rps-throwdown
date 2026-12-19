-- One lock order for every function that writes a player's rows (review DB-3, DB-5): the
-- player's profile row first, then the live match. play_start and delete_account already
-- lock the profile first. play_throw and play_live locked the live match first and then,
-- through the new match row's foreign key, the profile: against play_start or a deletion
-- running at the same moment, Postgres could find a deadlock and abort one of them.
--
-- The two functions are as milestone 7 wrote them (20261217000000_schema.sql), with the
-- profile lock added at the top. FOR NO KEY UPDATE serialises them with play_start and
-- delete_account, which take FOR UPDATE, but not with the FOR KEY SHARE the match insert
-- takes on the same row.
-- Rollback: supabase/rollbacks/20261219000000_lock_order.sql.

-- The player's live match, bot move included (the play function never passes it on),
-- or null. A match idle for longer than the time limit is forfeited here instead.
create or replace function public.play_live(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l private.live_matches;
begin
  -- The profile first, then the match (review DB-3, DB-5).
  perform 1 from public.profiles where id = p_user for no key update;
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
create or replace function public.play_throw(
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

  -- The profile first, then the match (review DB-3, DB-5).
  perform 1 from public.profiles where id = p_user for no key update;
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
