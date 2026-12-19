# Database Architect & Administrator report: PR 9 (milestone 8), round 1, 2026-12-18

**Build:** 7427744 · **What I checked:**
- `supabase/migrations/20261217000200_account.sql`, and what it relies on in `20261217000000_schema.sql` and `20261217000100_policies.sql`:
  - the `fighter_records` view;
  - `change_handle()`;
  - `delete_account()`, with its cascade, locks, grants and the fresh sign-in check.
- The browser's queries in `src/lib/account.ts` (and `loadProfile`, which the page also runs).
- The migration plan.
- The database tests in `db/`.

**Tools run:**
- `npm run test:db`: 38 passed.
- `npx vitest run src/lib/account.test.ts`: 6 passed.
- `npm run typecheck`: clean.
- `EXPLAIN (ANALYZE, BUFFERS)` in two places:
  - in a throwaway `dba_scratch` database with 20,003 players and 1,000,003 synthetic matches (868 MB);
  - on the shared stack for one probe account with 5,000 inserted matches, which `delete_account` then removed.
- Forward, down and re-forward of the migration in `dba_scratch`. The database is dropped and the temp files are removed.
- Node probe scripts against the shared stack. They used only my own `@example.com` accounts, and all were deleted afterwards.
- Lock-order reproductions with two `psql` sessions in `dba_scratch`.

**Not run:**
- Mutation testing of the SQL through `npm run test:db`. The suite runs against the shared stack's applied schema, and changing that is forbidden. I did the manual equivalent in `dba_scratch` (DB-4).
- A hosted Supabase project: none exists.

Evidence files are in `/tmp/claude-0/s/754126305224/scratchpad/agents/dba/`.

**Summary:** defects: Critical 0 · High 0 · Medium 1 · Low 3; pre-existing 2; enhancements 4

## Findings

### DB-1: [Deletion] `delete_account()` leaves the account's personal data in Supabase Auth's audit log and flow state
- **Type:** defect
- **Severity:** Medium
- **Route to:** DBA (with Security, for the retention decision)
- **Stage of origin:** 1 Design
- **Where:**
  - `supabase/migrations/20261217000200_account.sql:94`, the single `delete from auth.users`;
  - `db/account.test.ts:81-93`, `rowsOf`, "Every row anywhere that belongs to this user";
  - README, "removes it for good, with every row it owns";
  - SPEC, "delete account with a typed confirmation that cascades every row".
- **Steps or proof:**
  1. Probe account `14fe3fce-…`, signed up through the API.
  2. A magic-link request with PKCE, as the game's client makes it (`flowType: 'pkce'`).
  3. `delete_account` with the typed handle, which answered 204.
  4. Query what is left.
- **Expected:** no row that identifies the deleted account remains, or a written and enforced retention rule for any that must.
- **Actual:**
  - `auth.users`, its identities, sessions, one-time tokens and every public and private row are gone.
  - These remain:
    - `auth.audit_log_entries`: 3 rows, each naming the account's id and email (`actor_username`). On a hosted project they also hold `ip_address`.
    - `auth.flow_state`: 1 row with the user id. It has no foreign key to `auth.users`, so no cascade reaches it.
  - The shared stack already holds 63 audit rows for 20 deleted accounts, with their emails.
- **Evidence:** `/tmp/claude-0/s/754126305224/scratchpad/agents/dba/probe.txt` (section 5) and:
  ```
  ott | factors | identities | flow_state | audit
    0 |       0 |          0 |          1 |     3
  action                  | actor_username
  user_signedup           | db-mxtijz4j-lz87ie@example.com
  login                   | db-mxtijz4j-lz87ie@example.com
  user_recovery_requested | db-mxtijz4j-lz87ie@example.com
  ```
  Foreign keys into `auth.users` (from `pg_constraint`): every one is ON DELETE CASCADE except `scim_users` (SET NULL). `flow_state.user_id` and `audit_log_entries.payload` have none.
- **Recommended fix:** decide and write the rule, then make the test prove it.
  - **(a) Delete them in the same transaction.** Add these to `delete_account`:
    - `delete from auth.flow_state where user_id = v_user;`
    - `delete from auth.audit_log_entries where payload->>'actor_id' = v_user::text;`

    The audit delete is a sequential scan. I measured 107 ms over 200,030 audit rows in `dba_scratch`, and it grows with the log. The auth schema can't take an index on a hosted project. This adds two more Auth-internal tables to R4's list.
  - **(b) Or keep audit entries for a stated period**, for example 30 days for security investigations:
    - purge them on a schedule (pg_cron);
    - say so in the README's deletion text instead of "every row".

  Either way, extend `rowsOf` to include `auth.flow_state`, `auth.audit_log_entries` (by `actor_id` and by `actor_username`), `auth.mfa_amr_claims`, `auth.one_time_tokens` and `auth.mfa_factors`.

### DB-2: [Migrations] The new migration has no rollback and no written migration plan
- **Type:** defect
- **Severity:** Low
- **Route to:** DBA
- **Stage of origin:** 1 Design
- **Where:** `supabase/migrations/20261217000200_account.sql`. There is no down script, `design.md` section or README note. `grep -i 'rollback|down migration|backup|restore'` over README, SPEC, `docs/` and `supabase/` finds nothing.
- **Steps or proof:** in `dba_scratch` (Supabase Auth's schema copied from the stack, then the three migrations, each run with `psql -1`):
  1. dump the schema after 000100;
  2. apply 000200;
  3. apply the trial down script below;
  4. dump again and diff;
  5. re-apply 000200 and diff against the first forward dump.

  The same down and forward steps also ran on the database seeded with 1M matches.
- **Expected:** per the role card, a tested rollback, or a written reason why there can't be one plus a backup step.
- **Actual:** none ships. A rollback is easy:
  ```sql
  drop function if exists public.delete_account(text);
  drop function if exists public.change_handle(text);
  drop view if exists public.fighter_records;
  ```
  - Before vs after-down, and forward vs re-forward: the only differences are pg_dump's random `\restrict` tokens.
  - Forward on 1M matches takes about 5 ms. It locks only `matches` (AccessShareLock) and the new view, so it is online-safe.
- **Evidence:**
  - `/tmp/claude-0/s/754126305224/scratchpad/agents/dba/sql/down_20261217000200_account.sql`
  - `/tmp/claude-0/s/754126305224/scratchpad/agents/dba/rebuild-scratch.sh`
  - the `schema-*.sql` dumps in the same folder
- **Recommended fix:**
  - Commit the down script beside the migration, for example `supabase/rollbacks/20261217000200_account.down.sql`. The Supabase CLI has no down migrations, so on a deployed project it would be applied as a new forward migration.
  - Write the plan: forward, down and re-forward tested as above.
  - State what a rollback can't undo. An account removed by `delete_account` comes back only from a backup (see DB-6).

### DB-3: [Locks] Deleting an account during a match's deciding throw can deadlock
- **Type:** defect
- **Severity:** Low (needs two tabs and a close race)
- **Route to:** DBA
- **Stage of origin:** 2 Build
- **Where:**
  - `20261217000200_account.sql:94`. The cascade deletes the profile row, then `unlocks`, `matches`, `live_matches` and `stats`.
  - `play_throw` in `20261217000000_schema.sql:607` locks `live_matches` first. Then its `record_match` insert takes FOR KEY SHARE on the profile row (lines 395-403).
- **Steps or proof:** in `dba_scratch`:
  - session A runs `play_throw`'s order: `select … from private.live_matches … for update`, then `pg_sleep(3)`, then `insert into public.matches`;
  - session B starts 1 s later and runs `delete_account` as the same player, from a fresh session.
- **Expected:** one waits for the other, then both finish.
- **Actual:**
  ```
  ERROR:  deadlock detected
  CONTEXT:  while locking tuple (323,68) in relation "profiles"
  SQL statement "SELECT 1 FROM ONLY "public"."profiles" x WHERE "id" OPERATOR(pg_catalog.=) $1 FOR KEY SHARE OF x"
  ```
  - Postgres aborted A, the throw, and B deleted the account. Either side can be the victim.
  - If B loses, the player sees "Couldn't delete your account: deadlock detected".
- **Evidence:** `deadlock-A.txt` and `deadlock-B.txt` in the scratch folder.
- **Recommended fix:** use one lock order everywhere: the player's profile row first, as `play_start` already does (line 528).
  - Add `perform 1 from public.profiles where id = p_user for no key update;` at the top of `play_throw` and `play_live`, which can forfeit, and so record a match.
  - In `delete_account`, make line 79 `… for update`.

  Verified in `dba_scratch`: with A taking the profile lock first, B waited, then deleted everything, including A's new match. No deadlock (`fixed-A.txt`, `fixed-B.txt`). Add a regression test that runs a deciding throw and a delete together. This fix also closes DB-5.

### DB-4: [Tests] The database tests miss unhappy paths for the new objects
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer (with DBA)
- **Stage of origin:** 2 Build
- **Where:** `db/account.test.ts`, and the handle cases in `db/access.test.ts:138-151`.
- **Steps or proof:**
  1. **Handle text rules.** Every handle input in the suite is ASCII:
     - `ab`, `has space`, 17 × `x`, `Sh1t_Lord`, `no spaces`, `B1tch_Queen`, case variants;
     - a `grep -P '[^\x00-\x7F]'` finds only en dashes in comments.

     In `dba_scratch` I loosened the format rule to `^\w{3,16}$` in a copy of `handle_problem`. The suite's inputs give the same answers, so the suite would still pass. The mutant accepts:
     - Cyrillic `Аna_Probe`;
     - fullwidth `Ｄｂａ_Probe`;
     - the Kelvin sign;
     - Arabic-Indic digits;
     - `İstanbul`;
     - a Cyrillic-spelled `сhit_lord`, which slips past the blocked-word list.
  2. **Deletion.** `rowsOf` misses the tables in DB-1, so "removes every row" passes while rows remain.
  3. **Missing cases.**
     - No test races two players for one handle. I ran it 25 times and it held (see What held up), but nothing guards it.
     - No test deletes during an in-flight throw (DB-3).
     - No test reads `fighter_records` for a player with no matches.
- **Expected:** a regression test for each rule the migration enforces, including its unhappy paths.
- **Actual:** as above.
- **Evidence:** the mutant table in this session's scratch run, and `probe.txt` section 1 for the shipped function's answers (all `format`).
- **Recommended fix:**
  - Add non-ASCII and invisible-character cases to the `change_handle` refusals. Use the list in What held up, and include a homoglyph of a blocked word.
  - Extend `rowsOf` (DB-1).
  - Add a two-player handle race and the DB-3 regression test.

### DB-5: [Locks] `play_start` and `play_throw` take the same two locks in opposite orders
- **Type:** pre-existing defect (milestone 7; PR 9 doesn't change this code, but DB-3's fix touches it)
- **Severity:** Low
- **Route to:** DBA
- **Stage of origin:** 2 Build
- **Where:** `20261217000000_schema.sql`:
  - `play_start` locks the profile at line 528, then `live_matches` at line 541;
  - `play_throw` locks `live_matches` at line 607, then the profile through the `matches` foreign key.
- **Steps or proof:** in `dba_scratch`:
  - A runs `play_throw`'s order with a 3 s pause;
  - B runs `play_start`'s order 1 s later.
- **Expected:** no deadlock.
- **Actual:** `ERROR: deadlock detected … while locking tuple (323,70) in relation "profiles"`. Evidence: `deadlock2-A.txt`. It is unlikely in practice because of the 1.5 s pacing, but possible from two tabs.
- **Recommended fix:** the same as DB-3: the profile lock first in `play_throw` and `play_live`.

### DB-6: [Recovery] No backup and restore method, and no rollbacks for the earlier migrations
- **Type:** pre-existing defect (PR 9 relies on it, and adds an irreversible delete)
- **Severity:** Low (nothing is deployed yet; milestone 9 deploys)
- **Route to:** DBA
- **Stage of origin:** 1 Design
- **Where:** no `design.md` or data-model section exists. `docs/design/` holds `pixel-art.md` and `server-rounds.md`, neither of which mentions backups or rollbacks.
- **Steps or proof:** the same `grep` as DB-2.
- **Expected:** per the role card, for anything that will hold real data:
  - the backup method is named (on Supabase: daily backups or PITR by plan, or `pg_dump` on a schedule);
  - so is how a restore is tested;
  - each migration has a rollback.
- **Actual:** none.
- **Recommended fix:**
  - Write the data-model and recovery section before milestone 9's deploy.
  - Include how long backups keep a deleted account's data. That ties into DB-1's retention rule.

### DB-7: [Performance] `fighter_records` reads one heap page per match
- **Type:** enhancement
- **Severity:** none
- **Route to:** DBA
- **Stage of origin:** 2 Build
- **Where:** `20261217000200_account.sql:16-23`, served by `matches_user_seq`.
- **Steps or proof:** `EXPLAIN (ANALYZE, BUFFERS)` as `authenticated`, in `dba_scratch` with 1M matches:

  | Matches for the player | Plan | Time | Buffers read |
  | --- | --- | --- | --- |
  | 20,000 | Bitmap Heap Scan | 80–112 ms | 20,178 |
  | 68,579 | Bitmap Heap Scan | 210–279 ms | 50,039 |

  With `create index … on public.matches (user_id, fighter_id) include (result, perfect)`, after a vacuum:

  | Matches for the player | Plan | Time | Buffers |
  | --- | --- | --- | --- |
  | 20,000 | Index Only Scan, Heap Fetches 0 | 7.8 ms | 135 |
  | 68,579 | Index Only Scan, Heap Fetches 0 | 21 ms | 440 |

  The index is 47 MB per 1M matches. The shared stack with 5,000 matches: 3.6 ms in the database, 17 ms through the API.
- **Expected / Actual:** fast enough today, and linear in a player's match count.
- **Recommended fix:** add the covering index, or a per-fighter counter kept by `record_match`, once real players pass about 20k matches. `matches` is insert-only, so the visibility map stays set.

### DB-8: [Data] A changed handle stays in the sign-up metadata and in every token
- **Type:** enhancement
- **Severity:** none
- **Route to:** DBA
- **Stage of origin:** 2 Build
- **Where:** `change_handle` updates only `public.profiles`. The sign-up handle stays in `auth.users.raw_user_meta_data` (`20261217000000_schema.sql:145`), and so in each JWT's `user_metadata`.
- **Steps or proof:** `probe.txt` section 4:
  ```
  profiles.handle            Mv_826998286
  auth.users metadata handle Qx_686699986   (the sign-up handle)
  ```
  Once the old handle is freed, two accounts can carry it: one in its profile, one in its metadata. Nothing in `src/` reads `user_metadata`, and players can rewrite their own metadata anyway, so it isn't trusted. That is why this is an enhancement, not a defect.
- **Recommended fix:** either:
  - strip it in `change_handle`: `update auth.users set raw_user_meta_data = raw_user_meta_data - 'handle' where id = v_user`, which adds another Auth-internal dependency; or
  - document that `user_metadata.handle` is sign-up input only, never read.

### DB-9: [Handles] All-underscore and look-alike handles are accepted
- **Type:** enhancement
- **Severity:** none
- **Route to:** DBA / Security
- **Stage of origin:** 0 Define
- **Where:** `private.handle_problem`, `20261217000000_schema.sql:98`.
- **Steps or proof:**
  - `change_handle('___')` returns `ok` (`probe.txt`), and so would 16 underscores.
  - `R0nin` and `Ronin`, or `Il1_x` and `lI1_x`, are distinct handles, so a freed handle (R5) has look-alikes too.
- **Recommended fix:** these are allowed by SPEC ("letters, digits, underscore"), so they go to the backlog. Options:
  - require at least one letter;
  - add a uniqueness key on a folded "skeleton" (`translate(lower(handle), '01', 'ol')` and so on) as a unique expression index.

### DB-10: [Hardening] Nits in the new migration
- **Type:** enhancement
- **Severity:** none
- **Route to:** DBA
- **Stage of origin:** 2 Build
- **Where:** `20261217000200_account.sql:16-23`, `:90` and `:100-107`.
- **Steps or proof:**
  - **The view has no filter of its own.** `fighter_records` relies on RLS alone, so a service-role caller (BYPASSRLS) gets every player's totals. As the owner, `select count(*) from fighter_records` returned all 8 fighters across 20k players. The existing `public.stats` view filters explicitly on `(select auth.uid())`.
  - **The grants open more than the comment says.** The comment reads "open exactly these", but `proacl` shows `service_role=X` on both functions, and `relacl` shows `service_role=arwdDxtm` on the view, from Supabase's default grants.
  - **The session check compares text.** `s.id::text = v_session` can't use `sessions_pkey`. It goes through the user index instead (0.20 ms against 0.06 ms with `s.id = v_session::uuid`). Harmless today.
- **Recommended fix:**
  - add `where user_id = (select auth.uid())` to the view;
  - revoke from `service_role` too;
  - compare the session as a uuid.

## What held up
- **No frozen migration was edited.** `git diff e5af920...7427744 -- supabase/migrations` adds only `20261217000200_account.sql`.
- **The migration is online-safe and reversible.**
  - It applies cleanly in one transaction on an empty database and on one with 1M matches, in about 5 ms.
  - It takes only an AccessShareLock on `matches`.
  - Forward, down and re-forward give an identical schema (DB-2's script).
- **`fighter_records` is correct and closed to visitors.**
  - `reloptions = {security_invoker=true}`.
  - It counts the reader's own rows: the db test passes with a second account's matches present, and it answers 401 for a visitor.
  - Its numbers match the inserted data: 5,000 played, 3,750 won, 1,250 perfect for the probe account.
- **The recent-matches query is cheap at any size.**
  - Plan: `Index Scan Backward using matches_user_seq`, `Index Cond: (user_id = (InitPlan 1).col1)`. It took 0.08–0.18 ms for the light, heavy and top players among 1M matches.
  - `LIMIT 10`, ordered by the unique `seq`, so the order is stable.
  - On the shared stack, with stale statistics, the planner chose a bitmap scan and top-N sort instead (3.5 ms). That is still fine.
  - `loadProfile`'s three reads are single-row index lookups (0.03–0.06 ms).
  - There is no N+1 and no unbounded set: `fighter_records` has at most 8 rows.
- **`change_handle` text rules.**
  - It answers `format` for:
    - leading and trailing spaces, a trailing newline and a tab;
    - U+200B, U+200D, U+00AD and U+FEFF;
    - fullwidth letters, a Cyrillic homoglyph and the Kelvin sign;
    - a combining accent, a ligature and Arabic-Indic digits;
    - `İ`, 2 characters and 17 characters.
  - NUL is refused by PostgREST (400).
  - 16 characters is accepted.
  - The format is ASCII-only, so case folding (citext `lower()`) and Unicode normalisation can't differ.
  - Uniqueness is case-insensitive: another player's handle upper- or lower-cased returns `taken`.
- **`change_handle` under concurrency.** Two players raced for one free handle 25 times. Every round gave `200:ok + 200:taken`, never two owners and never a 500. The unique index serialises the race, and the `unique_violation` handler turns the loser into `taken`.
- **`delete_account` safety.**
  - It runs with `search_path = ''`, and every reference is schema-qualified.
  - Execute is granted to `authenticated` and not to `anon` or `public` (`proacl`).
  - It takes no account id.
  - It fails closed: with no `session_id`, an ended session or an aged sign-in, it raises `sign_in_again`.
  - The JWT's `amr` timestamp and `mfa_amr_claims.updated_at` agree, and a refresh keeps the aged time (`probe-amr.txt`). So the check means what its comment says. It is also stronger than checking the token alone, because the session must still exist.
- **`delete_account` cost.**
  - Deleting a 20,000-match account took 283 ms, and left 0 matches and 0 sessions.
  - The fresh sign-in lookup takes 0.2 ms.
- **The tests pass.** Existing suites: 38 database tests, 6 `account.ts` unit tests, and the type check is clean.

## Improvements needed
| ID | Title | Type | Severity | Route to | Effort (S/M/L) |
| --- | --- | --- | --- | --- | --- |
| DB-1 | Deletion leaves the account's email in `auth.audit_log_entries` and a row in `auth.flow_state` | defect | Medium | DBA (+Security) | M |
| DB-2 | No tested rollback or written plan for `20261217000200_account.sql` | defect | Low | DBA | S |
| DB-3 | Deletion during a deciding throw can deadlock (lock-order inversion) | defect | Low | DBA | S |
| DB-4 | Database tests miss Unicode and invisible handles, the leftover Auth rows, and the race and deadlock paths | defect | Low | Developer (+DBA) | S |
| DB-5 | `play_start` and `play_throw` lock the profile and the live match in opposite orders | pre-existing defect | Low | DBA | S |
| DB-6 | No backup and restore method, and no rollbacks for the earlier migrations | pre-existing defect | Low | DBA | M |
| DB-7 | Covering index for `fighter_records` (80→8 ms at 20k matches) | enhancement | none | DBA | S |
| DB-8 | A changed handle stays in `raw_user_meta_data` and in tokens | enhancement | none | DBA | S |
| DB-9 | All-underscore and look-alike handles are accepted | enhancement | none | DBA / Security | M |
| DB-10 | Explicit filter in the view, `service_role` grants, uuid session compare | enhancement | none | DBA | S |
