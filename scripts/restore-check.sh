#!/usr/bin/env bash
# A restore drill (review DB-6), in two scratch databases on the local stack: one built
# from the migrations and given players, matches, a renamed handle and a deleted account;
# a backup of it taken as docs/database.md describes; and a second one built from the
# migrations, with the backup restored into it. Every table must come back row for row,
# and the game must still work on it.
#
#   npm run test:restore        (the local stack must be running: npx supabase start)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
source_db="restore_source"
target_db="restore_check"
scratch="$source_db"
# shellcheck source=scripts/scratch-db.sh
. "$root/scripts/scratch-db.sh"
work="$(mktemp -d)"
backup=/tmp/restore-check.dump
trap 'rm -rf "$work"; docker exec "$db" rm -f "$backup"; scratch=$source_db drop_scratch; scratch=$target_db drop_scratch' EXIT

psql_at() { docker exec -i "$db" psql -U postgres -d "$1" -v ON_ERROR_STOP=1 -Atq; }

# The source: the schema from the migrations, then three players. Each picks a starter
# and plays two matches; the second renames their handle, which holds the old one; the
# third deletes their account, which holds their handle for nobody.
make_scratch
while read -r m; do run_sql < "$root/supabase/migrations/$m"; done < <(migrations)
run_sql <<'SQL'
do $$
declare
  u uuid;
  w jsonb := '{"player":"strike","opponent":"grapple","outcome":"win"}';
  l jsonb := '{"player":"strike","opponent":"guard","outcome":"loss"}';
begin
  for i in 1..3 loop
    u := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'drill' || i || '@example.test',
      '{"provider":"email"}', jsonb_build_object('handle', 'Drill_' || i), now(), now());
    insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
    values (u::text, u, jsonb_build_object('sub', u::text, 'email', 'drill' || i || '@example.test'), 'email', now(), now());
    perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
    perform public.choose_starter('rei');
    perform public.record_match(u, gen_random_uuid(), 'rei', 'nok', 'IronCrane_47', jsonb_build_array(l, w, w, w), false);
    perform public.record_match(u, gen_random_uuid(), 'rei', 'ana', 'IronCrane_47', jsonb_build_array(l, l, l), false);
    if i = 2 and public.change_handle('Drill_Two') <> 'ok' then
      raise exception 'drill: the rename was refused';
    end if;
    if i = 3 then
      insert into private.released_handles (handle_key, user_id, released_at) values ('drill_3', null, now());
      delete from auth.users where id = u;
    end if;
  end loop;
end $$;
SQL

# The game's data: every table in public and private, and the Auth rows that own it.
# The roster and the blocked words are written by the migrations, so they come from there.
# Sessions are left out: after a restore, everyone signs in again.
mapfile -t tables < <(psql_at "$source_db" <<'SQL'
select format('%I.%I', schemaname, tablename) from pg_tables
where schemaname in ('public', 'private')
  and (schemaname, tablename) not in (('private', 'roster'), ('private', 'blocked_words'))
union all select unnest(array['auth.users', 'auth.identities'])
order by 1
SQL
)

# Each table's row count and a hash of its rows, and where each sequence stands.
fingerprint() {
  {
    for t in "${tables[@]}"; do
      echo "select '$t', count(*), md5(coalesce(string_agg(r::text, E'\\n' order by r::text), '')) from $t r;"
    done
    echo "select format('%I.%I', schemaname, sequencename), last_value, '' from pg_sequences where schemaname in ('public', 'private') order by 1;"
  } | psql_at "$1"
}

fingerprint "$source_db" > "$work/before.txt"
rows="$(awk -F'|' '$3 != "" {n += $2} END {print n}' "$work/before.txt")"

# The backup: the game's tables, data only, as SQL. docs/database.md runs the same pg_dump
# against a hosted project.
args=()
for t in "${tables[@]}"; do args+=(-t "$t"); done
docker exec "$db" pg_dump -U postgres -d "$source_db" --data-only "${args[@]}" -f "$backup"
echo "backed up ${#tables[@]} tables, $rows rows"

# A new database with the schema from the migrations, then the data, as postgres (not a
# superuser, as on a hosted project), in one transaction. Triggers are off while it loads
# (session_replication_role), so the rows go back as they were: no new profiles for
# restored users, no refusals from insert-only tables, and foreign keys in any order.
scratch="$target_db"
make_scratch
while read -r m; do run_sql < "$root/supabase/migrations/$m"; done < <(migrations)
docker exec "$db" psql -U postgres -d "$target_db" -v ON_ERROR_STOP=1 -q --single-transaction \
  -c 'set session_replication_role = replica' -f "$backup" >/dev/null

fingerprint "$target_db" > "$work/after.txt"
if ! diff -u "$work/before.txt" "$work/after.txt" > "$work/diff.txt"; then
  echo "FAIL: the restored data differs from the backup" >&2
  cat "$work/diff.txt" >&2
  exit 1
fi
echo "restored: every table and sequence matches"

# And the game runs on it: a restored player records a match, and the holds still hold.
check="$(psql_at "$target_db" <<'SQL'
select public.record_match(id, gen_random_uuid(), 'rei', 'nok', 'IronCrane_47',
  '[{"player":"strike","opponent":"grapple","outcome":"win"}]'::jsonb, true) is not null
  from public.profiles where handle = 'Drill_1';
select (select count(*) from public.profiles), public.handle_status('Drill_2'), public.handle_status('Drill_3');
SQL
)"
[ "$check" = $'t\n2|taken|taken' ] || { echo "FAIL: the restored game answered: $check" >&2; exit 1; }
echo "played: a restored player recorded a match; the renamed and deleted handles are still held"
echo "ok: restore drill passed"
