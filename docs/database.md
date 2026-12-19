# The database: changes, backups and recovery

This is the runbook for the game's Supabase database. It covers how the schema changes, how to undo a change, how
the data is backed up, and how to restore it (milestone 8 review: DB-2 and DB-6). Nothing is deployed yet;
milestone 9 deploys. Fill in the hosted details below then, and try the restore steps against that project once
before launch.

## What it holds

| Where | What | Notes |
| --- | --- | --- |
| `auth.users`, `auth.identities` | The account: email, password hash, sign-in methods | Supabase Auth's own tables. The game never writes them, except to delete an account. |
| `public.profiles` | Handle and starter fighter, one row per account | Made by a trigger when an account is created. |
| `public.unlocks` | Fighters each player has unlocked | Insert-only. |
| `public.matches` | Every ranked match, with its throws | Insert-only. Written by the play function only. |
| `private.stats` | Totals and streaks behind the unlock rules | Written with each match. |
| `private.live_matches` | Ranked matches in progress | Short-lived. A match left unfinished becomes a forfeit. |
| `private.handle_changes` | When each player last changed their handle | For the 24-hour cool-down. |
| `private.released_handles` | Handles given up in the last 30 days | Held for their last owner, or for nobody after a deletion. No account id is kept for a deleted account. |
| `private.roster`, `private.blocked_words` | The fighters and their unlock rules; words refused in handles | Written by the migrations, not by play. |

Everything in `private` is out of the API's reach. Players read their own rows in `public` through row-level
security. The play function writes with the service role.

## Changing the schema

Every change is a migration in `supabase/migrations/`, with a rollback of the same name in `supabase/rollbacks/`.
[CONTRIBUTING.md](../CONTRIBUTING.md) has the steps. Check both directions on the local stack:

```bash
npm run test:rollback
```

It builds a scratch database, runs every migration forward, then every rollback from newest to oldest, then the
migrations again. It compares a schema dump at each step. CI runs it on every pull request.

**What a rollback can't undo.** A rollback puts the schema back. It doesn't bring back data. Rolling back the
account migration drops `private.handle_changes` and `private.released_handles` with their rows; rolling back the
first one drops every table. Use a rollback for a deploy that failed or that players haven't used yet. Once players
have played on a change, fix it with a new migration instead, or restore a backup (below).

## Backups

### The hosted project's own backups

Supabase backs up hosted projects. Which backups a project gets, and how long they are kept, depends on its plan.
Point-in-time recovery is a paid add-on. At launch, read the project's **Database → Backups** page and the plan's
current terms, and fill in this table:

| Question | Answer (milestone 9) |
| --- | --- |
| Plan | |
| Daily backups, and how many days they are kept | |
| Point-in-time recovery, and its window | |
| Who can restore (dashboard access) | |
| Date of the last restore test | |

### Our own logical backup

This copy doesn't depend on the plan. It is also the copy the restore test below checks. It holds the game's tables
and the two Auth tables that own them, as SQL. The connection string is the project's **direct** connection, from
**Connect** in the dashboard. Keep it out of the repository and out of shell history (for example, read it from a
password manager into `DB_URL`).

```bash
pg_dump "$DB_URL" --data-only \
  -t auth.users -t auth.identities \
  -t public.profiles -t public.unlocks -t public.matches \
  -t private.stats -t private.live_matches -t private.handle_changes -t private.released_handles \
  -f "backup-$(date -u +%Y%m%dT%H%MZ).sql"
```

Use a `pg_dump` with the same major version as the project's Postgres, or newer. The file holds every player's
email address and password hash: store it encrypted, where only the people who can restore can read it. Delete each
one when it is older than the hosted backups are kept, so a deleted account doesn't outlive them in our copy.

## Restoring

**Test the restore** on the local stack, after any change to the tables:

```bash
npm run test:restore
```

It builds a scratch database from the migrations and gives it players, matches, a renamed handle and a deleted
account. Then it takes the backup above. It restores the backup into a second scratch database, built from the
migrations, as `postgres` (not a superuser, as on a hosted project). Every table and sequence must come back row
for row. A restored player must be able to record a match, and the renamed and deleted handles must still be held.
CI runs it on every pull request.

**Restore for real** into a new project, never over the live one:

1. Create the project and push the schema to it: `npx supabase link --project-ref <new>`, then
   `npx supabase db push`. The migrations make the roster and the blocked words.
2. Load the backup, with triggers off so the rows go back as they were:

   ```bash
   psql "$NEW_DB_URL" -v ON_ERROR_STOP=1 --single-transaction \
     -c 'set session_replication_role = replica' -f backup-<time>.sql
   ```

3. Apply the deletions made since the backup (below).
4. Deploy the play function to the new project, and point the game's `VITE_SUPABASE_URL` and anon key at it.
5. Sign in as a test account and play one ranked match.

Sessions aren't restored, so everyone signs in again. The Auth settings in the README's hosted-project notes have to
be set on the new project by hand.

A hosted backup is restored from the dashboard instead. It replaces the whole database, Auth included. Step 3
applies there too.

## What deletion can't undo, and what a restore brings back

Deleting an account is final for the live database. It removes the account, its sign-ins, every row in `public` and
`private` that names it, and Auth's flow-state and audit-log rows for it. Only the handle is kept, held for nobody
for 30 days so no one else can take it straight away.

Backups are different. **A deleted account stays in every backup taken before the deletion, until that backup is
deleted.** That is up to the plan's retention for the hosted backups, and up to us for our own (above). Supabase's
platform logs, outside the database, are kept for the plan's log retention.

So **a restore brings back the accounts deleted after its backup was taken.** Before restoring, while the live
database can still be read, list the handles held for nobody since the backup:

```sql
select handle_key, released_at from private.released_handles
where user_id is null and released_at > '<backup time>';
```

After restoring, delete each account in the restored database whose handle matches one of those keys:

```sql
delete from auth.users where id in (
  select id from public.profiles where lower(handle::text) = any (array['<key>', ...])
);
```

That deletes its rows in `public` and `private` too. A deleted player who changed their handle earlier has both
handles in the list, and either matches. If the live database can't be read, this list isn't available, and
accounts deleted since the backup come back. Note the restore and its backup time, so anyone who asks can be told.
