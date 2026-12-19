#!/usr/bin/env bash
# Forward, back and forward again through every migration, in a scratch database on the
# local stack (review DB-2): each rollback must leave the schema exactly as it was before
# its migration, and the migrations run again must give the same schema as the first time.
# Every migration needs a rollback in supabase/rollbacks/ with the same name.
#
#   npm run test:rollback        (the local stack must be running: npx supabase start)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
scratch="rollback_check"
# shellcheck source=scripts/scratch-db.sh
. "$root/scripts/scratch-db.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"; drop_scratch' EXIT

# The whole schema, without pg_dump's random \restrict tokens. Postgres keeps an object's
# grants in the order they were made, which a rollback can't reproduce, so each run of
# GRANT and REVOKE lines is sorted.
dump() {
  docker exec "$db" pg_dump -U postgres -s -d "$scratch" | grep -v '^\\\(un\)\?restrict ' \
    | awk '/^(GRANT|REVOKE) /{print | "LC_ALL=C sort"; open=1; next} {if(open){close("LC_ALL=C sort"); open=0} print}' \
    > "$work/$1.sql"
}
same() {
  if ! diff -u "$work/$1.sql" "$work/$2.sql" > "$work/diff.txt"; then
    echo "FAIL: $3" >&2
    head -60 "$work/diff.txt" >&2
    exit 1
  fi
}

mapfile -t migrations < <(migrations)
for m in "${migrations[@]}"; do
  [ -f "$root/supabase/rollbacks/$m" ] || { echo "FAIL: supabase/migrations/$m has no rollback in supabase/rollbacks/" >&2; exit 1; }
done

make_scratch
dump 0
for i in "${!migrations[@]}"; do
  run_sql < "$root/supabase/migrations/${migrations[$i]}"
  dump "$((i + 1))"
  echo "forward  ${migrations[$i]}"
done
cp "$work/${#migrations[@]}.sql" "$work/up.sql"

for ((i = ${#migrations[@]} - 1; i >= 0; i--)); do
  run_sql < "$root/supabase/rollbacks/${migrations[$i]}"
  dump back
  same "$i" back "rolling back ${migrations[$i]} doesn't restore the schema before it"
  echo "back     ${migrations[$i]}"
done

for m in "${migrations[@]}"; do
  run_sql < "$root/supabase/migrations/$m"
  echo "forward  $m"
done
dump again
same up again "the migrations run again don't give the same schema"
echo "ok: ${#migrations[@]} migrations forward, back and forward again"
