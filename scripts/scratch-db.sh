# Shared by rollback-check.sh and restore-check.sh: a scratch database on the local stack,
# shaped like a fresh Supabase project. Source it after setting $root and $scratch.
db="${SUPABASE_DB_CONTAINER:-supabase_db_rps-throwdown}"

run_sql() { docker exec -i -e PGOPTIONS='-c client_min_messages=warning' "$db" psql -U postgres -d "$scratch" -v ON_ERROR_STOP=1 -q -1 >/dev/null; }

drop_scratch() { docker exec "$db" dropdb -U postgres --if-exists "$scratch" >/dev/null 2>&1 || true; }

# Auth's schema (from the running stack, without this project's trigger), the API roles'
# default grants on public, and citext, which the first migration installs and its
# rollback leaves.
make_scratch() {
  drop_scratch
  docker exec "$db" createdb -U postgres "$scratch"
  {
    echo 'create schema extensions;'
    echo 'create extension citext with schema extensions;'
    docker exec "$db" pg_dump -U postgres -s -n auth --no-owner --no-privileges -d postgres \
      | grep -v '^\\\(un\)\?restrict ' | grep -v 'on_auth_user_created'
    echo 'grant usage on schema public to anon, authenticated, service_role;'
    for kind in tables sequences functions; do
      echo "alter default privileges for role postgres in schema public grant all on $kind to anon, authenticated, service_role;"
    done
  } | run_sql
}

migrations() { (cd "$root/supabase/migrations" && ls -1 *.sql | sort); }
