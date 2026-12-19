# Review 1 — WI-001 (PR 9, milestone 8) — DENIED

Repository Administrator report: PR 9 (milestone 8), round 1, 2026-12-18

**Build:** 7427744 (base `main` at e5af920; 1 commit, 32 files, +2750/−206)
**What I checked:**
- The whole diff against SPEC.md milestone 8 and the PR description.
- CI on the head commit, with the root cause of its failure.
- The commit history, and a secret scan of all history.
- Dependency and asset licensing.
- README, CHANGELOG and the PR description.
- Repository hygiene, settings included.

**Tools run:**
- `npm run typecheck`: pass.
- `npm test`: 714/714 pass.
- `npm run build`: pass.
- `npm run test:db`: 38/38 pass.
- CI check runs, both job logs: `check` success, `e2e` **failure**.
- CI image reproduction (`docker run mcr.microsoft.com/playwright:v1.63.0-noble ...`): reproduced the failure.
- gitleaks v8.30.1: PR range clean; all history 1 hit, a false positive.
- Pattern grep for keys and tokens: 0 real hits.
- `npm audit`: 0 vulnerabilities.
- License inventory from `package-lock.json`: all compatible.
- Read-only SQL on grants: as the migration says.
- End-to-end suite: not run. QA owns it and port 4173 (brief). I used CI's run on 7427744 instead.
- gitleaks from its official GitHub release: not run. github.com answers 403 through this session's proxy. I built the same release from its official Go module (`github.com/zricethezav/gitleaks/v8@v8.30.1` via proxy.golang.org) into my scratch folder.

**Summary:** defects: Critical 0 · High 1 · Medium 2 · Low 3; pre-existing 6; enhancements 1

Evidence logs are in `/tmp/claude-0/s/754126305224/scratchpad/agents/admin/`:
- `typecheck.log`, `test.log`, `build.log`, `test-db.log`
- `ci-e2e-job.log`, `ci-check-job.log`, `ci-repro.log`
- `gitleaks-history.json`, `gitleaks-pr.json` (redacted)
- `licenses.log`

## Verified by re-running

| Command | Result |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm test` | 28 files, 714 tests passed (4.4 s) |
| `npm run build` | exit 0. `index-CI_19DiG.js` is 754.38 kB (205.42 kB gzip), the same hash as CI's build. `Account-CNjGJ51f.js` is 12.80 kB. No `data:image/*` in any JS or CSS; `dist/` holds only JS, CSS, HTML and the font's woff/woff2 |
| `npm run test:db` (shared stack) | 4 files, 38 tests passed (9.5 s) |
| `gh api .../commits/7427744.../check-runs` | `check` (154751682529) success. `e2e` (154751682167) **failure** |
| e2e job log, step "End-to-end tests" | **6 failed**, 3 skipped, 85 passed (3.7 m). Step `npm run test:db` passed 38/38 |
| `main` at e5af920 check runs | `check` success, `e2e` success. PR 9 introduced the failure |
| `gitleaks git --log-opts="e5af920..7427744" --redact` | 1 commit scanned, no leaks found |
| `gitleaks git --log-opts="--all" --redact` | 23 commits scanned, 1 hit: `.env.e2e:6` in a37f377 (milestone 7), the local stack's public publishable key. False positive, pre-existing |
| `git log --all -p \| grep -cE 'eyJ…\.…\|sb_secret_…'` | 0 |
| `npm audit` | found 0 vulnerabilities |

| # | Gate 4 item | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Scope | Pass | The diff delivers SPEC milestone 8's four parts (detail below). Its extras are the R1/R2 security fixes the PR declares. No dependency or CI changes, and nothing unrelated |
| 2 | Code quality | **Fail** | RA-2: the service-key helper throws away the CLI's error, so CI shows no cause. Otherwise clean (detail below) |
| 3 | Tests | **Fail** | RA-1: CI `e2e` is red on the head commit. 6 failures, all in the new progression spec. I re-ran unit (714) and db (38) tests and saw them pass. They cover unhappy paths (detail below) |
| 4 | Security | **Fail** | No secrets or personal data found in the code or history (detail below). But (RA-3): no independent Security sign-off, and the red-team report is not closed. R3 and R4 are "Plan", R5 and R6 are "Accept". The open detail is published in a public repo |
| 5 | Database | Pass | The migration is additive and its SQL is static. Anon has no access to the new view or functions. Constraints and cascades are in the database, and db tests cover deletion (detail below). The missing rollback note and forward/back evidence are counted under item 8 |
| 6 | Dependencies and licensing | Pass | `package.json` and `package-lock.json` are unchanged. All 109 locked packages have compatible licenses. `npm audit` finds 0 vulnerabilities. The PR adds no assets beyond in-repo code art and documentation screenshots. Missing records are pre-existing (RA-12) |
| 7 | Documentation | **Fail** | RA-5: there is no CHANGELOG, so there is no entry for this user-facing milestone. The README is updated thoroughly, and its build numbers match my build. The PR description is detailed, but its e2e claim is false (counted in RA-4) |
| 8 | Process | **Fail** | RA-4: no Gate 3 evidence (`pr.md`), the "CI-equivalent" claim is false, there are no independent QA, Security or Designer sign-offs, QA Q5/Q6 are left Accept/Plan, and there is no migration back-test or rollback note. RA-6: the commit is not a Conventional Commit. DCO: not used by the project (0 `Signed-off-by` in history), so not applicable |

**Item 1, Scope:**
- Unlock tests: `db/unlocks.test.ts`.
- NEW CHALLENGER card: `NewChallenger.tsx` and `Result.tsx`.
- Locked silhouettes with condition and progress: `RosterCard.tsx`, `progress.ts` and `Select.tsx`.
- The account page, with header, record, roster, per-fighter table, last 10 matches and controls: `Account.tsx`, `account.ts` and `20261217000200_account.sql`.
- The extras are the R1/R2 security fixes the PR declares: a password and a fresh sign-in to delete, and `require_current_password`.
- The `e2e/accounts.ts` extraction serves the new spec.

**Item 2, Code quality:**
- tsc's `noUnusedLocals` and `noUnusedParameters` are on and pass.
- Every export the PR adds has a user.
- No commented-out code, TODO, FIXME or `debugger`.
- Every class added to `screens.css` is referenced.

**Item 3, Tests:** the db and unit tests cover these unhappy paths:
- the wrong handle;
- no session;
- a stale sign-in, before and after a refresh;
- another account;
- bad, blocked or taken handles;
- malformed rows.

**Item 4, Security, what held up:**
- gitleaks finds nothing in the PR range.
- The pattern grep finds no keys or tokens.
- The only emails in the diff are `@example.com`, and it adds no URLs.

**Item 5, Database:**
- One `security_invoker` view, and two `security definer` functions with `search_path=''`.
- Static SQL only.
- Anon can't execute either function or read the view. `has_function_privilege` returns `f` for anon and `t` for authenticated.
- The schema holds the constraints and the `on delete cascade` foreign keys.
- The db tests cover the deletion cascade and the stale sign-in.

## Denial report

| # | Category | File or area | What must change | Severity |
| --- | --- | --- | --- | --- |
| 1 | Tests | `.github/workflows/ci.yml:58-63`; `e2e/progression.spec.ts:10,125,153,177,379,390`; `db/support.ts:21,29` | Make the `e2e` job pass on the PR head with the stack-dependent progression tests running. Today they get the service-role key from the Supabase CLI and run SQL through `docker exec`, and Playwright's container has neither Docker nor the key (RA-1) | High |
| 2 | Code quality | `scripts/screenshots/run.mjs:27` (new copy); `db/support.ts:21` (relied on) | Stop throwing away the CLI's stderr; put its reason in the error (RA-2) | Low |
| 3 | Security | `docs/reviews/milestone-8.md` (R1–R6); PR description, "Accepted or planned" | An independent Security sign-off. Close each red-team item as fixed-and-retested or not-a-defect, with no Plan or Accept. Keep the detail of unfixed findings in `.shop/private/` (RA-3) | Medium |
| 4 | Process | `pr.md` (absent); PR description | Real Gate 3 evidence: commands and output, CI green on the head commit, QA and Designer sign-offs, Q5/Q6 closed, a rollback note and a forward/back migration run, and secret-scan output. Correct the e2e claim (RA-4) | Medium |
| 5 | Documentation | `CHANGELOG.md` (absent) | Add a CHANGELOG (Keep a Changelog) with an Unreleased entry for milestone 8 (RA-5) | Low |
| 6 | Process | commit 7427744 | Conventional Commit messages on the resubmitted commits, or as the squash-merge title (RA-6) | Low |

**Categories:** Scope / Code quality / Tests / Security / Database / Dependencies and licensing / Documentation / Process
**Gate 4 items failed:** 5 of 8 (items 2, 3, 4, 7, 8)

**Before resubmitting:**
1. Fix each item above.
2. Re-run stages 3 to 6 on the changed areas.
3. Show both CI jobs green on the new head commit. Run the changed browser tests 3 times in a row.
4. Update `pr.md` as revision 2.
5. Stop the line (shop rule 9): no new work on this branch until CI is green.

**Nits (non-blocking):**
- nit: Duplicated helpers. `count()` appears in both `src/lib/account.ts:31` and `src/lib/profile.ts:48` (both new). `serviceKey()` in `scripts/screenshots/run.mjs:25` copies `db/support.ts:17`.
- nit: The e2e SQL is built by string interpolation (`'${userId}'`, `e2e/progression.spec.ts:153,379,390`). The value is a UUID from Supabase Auth, but psql variables (`-v uid=… :'uid'`) would keep test code to "parameterized only".
- nit: The PR description's images use `raw.githubusercontent.com/.../claude/magical-cray-9vhzvv/...`. They break if the head branch is deleted at merge.
- nit: One long-lived branch carries every milestone PR (1 to 9). The shop's convention is one branch per work item.
- nit: `docs/screenshots/signup.png` (+63 B) and `starter.png` (+10 B) were re-shot with byte-level changes only.
- nit: 2,750 lines in one commit. Smaller commits per concern (feature, tests, docs, screenshots) would review more easily.

**Ledger (not written: the brief limits me to this file).** For the coordinator to log:
- `pr_decision` = denied, with 5 failed Gate 4 items;
- six `denial_reason` rows: tests, code quality, security, process (2), documentation;
- each pre-existing finding below as a `finding` with origin `pre-existing`.

## Findings

### RA-1: [CI] The e2e job fails on PR 9's head: the progression spec needs Docker and the service-role key, and CI's Playwright container has neither
- **Type:** defect
- **Severity:** High. Merged, it turns `main` red, and every later PR fails `e2e`. The milestone's own end-to-end proof doesn't run in CI. The workaround, running by hand on a Docker host, is painful.
- **Route to:** Developer, with DBA and Security on how test code gets admin access to the stack.
- **Stage of origin:** 2 Build. It escaped 6 Pre-PR because the local run was not CI-equivalent.
- **Where:**
  - `.github/workflows/ci.yml:58-63`: `docker run ... -e CI ... mcr.microsoft.com/playwright:v1.63.0-noble npm run e2e`.
  - `e2e/progression.spec.ts:10` imports `asService, serviceKey, sql` from `db/support`. They are used at `:125` (`record` → `asService` → `serviceKey`), `:177` (`serviceKey()`) and `:153`, `:379`, `:390` (`sql`).
  - `db/support.ts:21` runs `npx supabase status -o env`, and `:29` runs `docker exec supabase_db_rps-throwdown psql`.
- **Steps or proof:**
  1. `gh api repos/derikatwork/rps-throwdown/commits/7427744e57379a688605ca3527877773be4cc000/check-runs` → `check` success, `e2e` failure (id 154751682167).
  2. `gh api repos/derikatwork/rps-throwdown/actions/jobs/154751682167/logs`:
     - Step 6, `npm run test:db`: 38 passed.
     - Step 7, End-to-end tests: `6 failed / 3 skipped / 85 passed (3.7m)`.
     - The 6 failures are `progression.spec.ts:175`, `:226` and `:345`, on both `[desktop]` and `[phone]`.
     - Each fails with `Error: Command failed: npx supabase status -o env`, `at serviceKey (/work/db/support.ts:21:18)`.
     - `:175` fails at its first line, `serviceKey()` at `:177`. `:226` and `:345` fail at `record()`, `:233` and `:351`.
  3. Root cause, reproduced in the CI image (local copy of the same tag), with CI's `--user 1001`, host network and read-only mounts:
     `docker run --rm --network host --user 1001 -v <worktree>:/work:ro -v /home/user/rps-throwdown/node_modules:/home/user/rps-throwdown/node_modules:ro -w /work mcr.microsoft.com/playwright:v1.63.0-noble sh -c 'command -v docker || echo "no docker CLI in image"; ls -l /var/run/docker.sock; echo "SUPABASE_SERVICE_ROLE_KEY=${SUPABASE_SERVICE_ROLE_KEY:-<unset>}"; npx supabase status -o env ...'`
  4. The same spec ran green for the author on the host, which has Docker and the CLI. The PR reports "91 end-to-end tests pass".
- **Expected:** both CI jobs green on the PR head, with the stack-dependent progression tests running, not skipped (CI sets `STACK_REQUIRED`).
- **Actual:**
  - The new spec reaches the stack's admin side by two routes that only work on a Docker host: the key from the Supabase CLI, which inspects Docker containers, and SQL via `docker exec`.
  - CI runs the test process inside Playwright's image, which has no Docker CLI, no Docker socket and no `SUPABASE_SERVICE_ROLE_KEY`.
  - Passing the key alone is not enough. With it, `:226` would pass, but `:175` would then fail at `:153` and `:345` at `:379`, both on `docker exec`.
- **Evidence:** The reproduction printed:
  ```
  no docker CLI in image
  ls: cannot access '/var/run/docker.sock': No such file or directory
  SUPABASE_SERVICE_ROLE_KEY=<unset>
  supabase status exit 1
  failed to inspect container health: docker: command not found (podman also not found)
  ```
  Logs: `/tmp/claude-0/s/754126305224/scratchpad/agents/admin/ci-e2e-job.log` and `/tmp/claude-0/s/754126305224/scratchpad/agents/admin/ci-repro.log`.
- **Recommended fix:**
  1. In `ci.yml`, after `supabase start`, read the key on the runner, mask it with `::add-mask::`, and pass it into the container with `-e SUPABASE_SERVICE_ROLE_KEY`.
  2. Replace the three `sql()` calls with routes the container can reach over the host network:
     - The deletion checks (`:379`, `:390`) can use the service role against PostgREST and the Auth admin API.
     - The sealed-move read from `private.live_matches` (`:153`) needs either a Postgres connection to `127.0.0.1:54322` (a new dev dependency, justified per the Developer card) or a step run on the runner.
     - Don't mount the Docker socket into the container: that gives the test process control of the host's Docker daemon.
  3. Re-run CI until green, and run the changed tests 3 times in a row (Gate 3).

### RA-2: [Code quality] The service-key helper throws away the Supabase CLI's error, so CI showed no cause
- **Type:** defect. The original in `db/support.ts` is pre-existing (a37f377, milestone 7). PR 9 relies on it from e2e for the first time and adds a copy.
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `db/support.ts:21` (`stdio: ['ignore', 'pipe', 'ignore']`) and `scripts/screenshots/run.mjs:27` (the same, new in PR 9). `e2e/progression.spec.ts:177` says "fail early, with a clear message".
- **Steps or proof:** The CI log shows only `Error: Command failed: npx supabase status -o env`. The same command in the CI image reports `failed to inspect container health: docker: command not found (podman also not found)` (RA-1, step 3). `git blame` gives a37f377 for `db/support.ts:15-25` and 7427744 for `run.mjs:24-31`.
- **Expected:** an error that names the cause (Developer card: "logs get the detail").
- **Actual:** the reason is discarded. Diagnosing the CI failure needed a container reproduction.
- **Evidence:** as above, plus `git blame -L 15,25 7427744 -- db/support.ts`.
- **Recommended fix:**
  - Pipe stderr, catch the error and rethrow it with the trimmed stderr and a hint: "set SUPABASE_SERVICE_ROLE_KEY, or run where Docker can see the stack".
  - Keep one shared helper rather than two copies.

### RA-3: [Security] No independent Security sign-off; the red-team report has open findings, published in a public repo
- **Type:** defect
- **Severity:** Medium. The PR adds account deletion and password changes with no independent security review.
- **Route to:** Security
- **Stage of origin:** 6 Pre-PR
- **Where:** `docs/reviews/milestone-8.md` (summary table and R3–R6). PR description, "Accepted or planned, with reasons in the review".
- **Steps or proof:**
  - The only red-team pass is the author's own, in the same commit (7427744). That breaks shop rule 4.
  - It marks R3 ("Another site can frame the account page") and R4 as "Plan for milestone 9", and R5 and R6 as "Accept". Rule 3 says an issue closes only as fixed-and-verified or not-a-defect, with no accepted risk.
  - `grep -ciE "sign-off|signed off"` over the diff gives 0. `gh api .../pulls/9/reviews` gives 0 reviews.
  - The repo is public (`gh api repos/derikatwork/rps-throwdown --jq .visibility` gives `public`). This PR publishes unfixed weaknesses, R3 and R6, which breaks rule 6. Earlier milestones published their reviews the same way, so the owner may want to confirm the practice from here on.
- **Expected:** Security's independent red-team report, with zero open findings and a sign-off. Detail of anything unfixed stays in `.shop/private/` until it is fixed.
- **Actual:** a self-review with four findings left open, published.
- **Evidence:** as above.
- **Recommended fix:**
  - Security's report in this round becomes the independent pass.
  - Close R3–R6 (and anything new) with evidence.
  - The public review doc carries counts and "fixed and retested" only.
  - Whether R3, R5 and R6 are defects is Security's call, not mine.

### RA-4: [Process] The Gate 3 evidence is not real or complete
- **Type:** defect
- **Severity:** Medium
- **Route to:** Developer (owns `pr.md`), with QA, Designer and DBA
- **Stage of origin:** 6 Pre-PR
- **Where:** `pr.md` (absent: the work-item folder held no file before this review). The PR description, "Locally: 714 unit tests, 38 database tests and 91 end-to-end tests pass".
- **Steps or proof:**
  1. The e2e claim has no output behind it, and CI on the same commit fails 6 e2e tests (RA-1). Gate 3's first item asks for CI-equivalent checks, and a host run is not equivalent to CI's container run.
  2. No QA, Security or Designer sign-offs: 0 in the diff, and 0 PR reviews.
  3. The QA findings Q5 (a 403 in the console on deletion) and Q6 (`/account` needs the SPA fallback) are "Accept" and "Plan". Rule 3 doesn't allow either.
  4. There is no rollback note or forward/back migration run. `grep -rniE "rollback|roll back|down migration|revert" --include=*.md --include=*.sql .` gives 0 hits.
  5. There is no secret-scan output (no scanner is configured, RA-9).
  6. Format and lint: none exist (RA-8).
- **Expected:** every Gate 3 item with its command and output, and the sign-offs.
- **Actual:** the claims stand alone, and one is contradicted by CI.
- **Evidence:** as above. Check-run output and logs in `/tmp/claude-0/s/754126305224/scratchpad/agents/admin/`.
- **Recommended fix:** after this round's fixes:
  - The Developer writes `pr.md`, revision 2, with each Gate 3 item, the commands and output, and a link to the green CI run on the new head.
  - QA, Security and the Designer add their sign-offs.
  - QA closes Q5 and Q6.
  - The DBA adds the rollback and its forward/back run. The rollback is `drop function public.delete_account(text); drop function public.change_handle(text); drop view public.fighter_records;` and reverting `require_current_password`.
  - Update the PR description to match CI.

### RA-5: [Documentation] No CHANGELOG entry for a user-facing milestone
- **Type:** defect. The missing file is pre-existing. The missing entry for PR 9 is the defect.
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 6 Pre-PR
- **Where:** repo root
- **Steps or proof:** `git ls-files | grep -i changelog` gives nothing at 7427744 or at e5af920.
- **Expected:** Gate 3, "CHANGELOG entry (Unreleased)"; Gate 4 item 7.
- **Actual:** no CHANGELOG.
- **Evidence:** as above.
- **Recommended fix:**
  - Add `CHANGELOG.md` in Keep a Changelog form, with an Unreleased section for milestone 8 (Added, Changed, Security).
  - Optionally back-fill milestones 1 to 7.
  - The version number is set at merge (Stage 9).

### RA-6: [Process] The commit message is not a Conventional Commit
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** commit 7427744
- **Steps or proof:**
  - `git log -1 --format=%s 7427744` gives `Milestone 8: progression and the account page`.
  - 0 of the commits in history use a `type:` prefix.
  - No CONTRIBUTING file sets a convention (RA-7).
- **Expected:** Conventional Commits, from the role card (Stage 7, step 4) and the Developer card.
- **Actual:** a free-form subject on a single 2,750-line commit.
- **Evidence:** as above.
- **Recommended fix:** use `feat(progression): …`, `fix(ci): …`, `docs: …` on the resubmitted commits. If the owner squash-merges, the title can be `feat: progression and the account page (milestone 8)`.

### RA-7: [Hygiene] No CONTRIBUTING, CODE_OF_CONDUCT or SECURITY file, and no PR or issue templates
- **Type:** pre-existing defect. PR 9 doesn't touch or rely on these.
- **Severity:** Low
- **Route to:** Repo Admin
- **Stage of origin:** 0 Define (bootstrap)
- **Where:** repo root, `.github/`
- **Steps or proof:**
  - `git ls-files` at 7427744 has only `LICENSE` among the community files.
  - `.github/` holds only `workflows/ci.yml`.
  - The repo is public with issues enabled (`has_issues: true`), so there is no private way to report a vulnerability.
- **Expected:** the bootstrap set from the role card.
- **Actual:** missing.
- **Evidence:** as above.
- **Recommended fix:** add all of these in their own work item:
  - `CONTRIBUTING.md` (branching, Conventional Commits, how to run checks);
  - `CODE_OF_CONDUCT.md` (Contributor Covenant);
  - `SECURITY.md` (GitHub private vulnerability reporting);
  - `.github/PULL_REQUEST_TEMPLATE.md`, built from Gate 3;
  - bug and feature issue templates.

### RA-8: [Hygiene] No formatter, linter or pre-commit checks
- **Type:** pre-existing defect
- **Severity:** Low
- **Route to:** Repo Admin, with the Developer
- **Stage of origin:** 0 Define
- **Where:** `package.json`, repo root, `ci.yml`
- **Steps or proof:**
  - The scripts have `typecheck`, `test`, `test:db`, `e2e` and `build`, but no `lint` or `format`.
  - There is no ESLint, Prettier, Biome or EditorConfig config, and no `.husky`, `.pre-commit-config.yaml` or lefthook.
  - CI runs typecheck, tests, build, db tests and e2e only.
- **Expected:** formatter and linter config, a pre-commit hook running them, and CI running the same checks.
- **Actual:** none.
- **Evidence:** as above.
- **Recommended fix:**
  - Add ESLint (typescript-eslint, react-hooks) and Prettier, with `lint` and `format:check` scripts.
  - Add a pre-commit hook running them, the type check and gitleaks, and run the same in CI.
  - Justify the new dev dependencies.
  - Make it its own work item, since the first format pass touches most files.

### RA-9: [Security hygiene] No secret scanning anywhere, and gitleaks would fail today on a known public key
- **Type:** pre-existing defect
- **Severity:** Medium. The repo is public, developers routinely print service-role keys with `supabase status`, and milestone 9 brings hosted keys.
- **Route to:** Repo Admin, with Security
- **Stage of origin:** 0 Define
- **Where:** CI and pre-commit (none); `.env.e2e:6`
- **Steps or proof:** `gitleaks git --log-opts="--all" --redact` gives 1 hit: `generic-api-key` at `.env.e2e:6`, commit a37f377. That is the local stack's built-in publishable key, public by design. There is no `.gitleaks.toml` or `.gitleaksignore`.
- **Expected:** a secret scan in pre-commit and CI, with known false positives allowlisted.
- **Actual:** no scan. Adding one unconfigured would fail on that line.
- **Evidence:** `/tmp/claude-0/s/754126305224/scratchpad/agents/admin/gitleaks-history.json`
- **Recommended fix:**
  - Run gitleaks in CI over the PR's commits, and as a pre-commit hook.
  - Add a `.gitleaks.toml` that allowlists exactly `.env.e2e` with that value, with a comment that it is the stack's public default.

### RA-10: [Repo settings] `main` has no branch protection or required checks
- **Type:** pre-existing defect
- **Severity:** Medium. A red PR, PR 9 included, can be merged, and direct pushes are possible.
- **Route to:** Repo Admin. It needs the owner's go-ahead, since it changes GitHub settings.
- **Stage of origin:** 0 Define
- **Where:** GitHub settings
- **Steps or proof:**
  - `gh api repos/derikatwork/rps-throwdown/branches/main/protection` gives 404, "Branch not protected".
  - PR 9 shows `mergeable_state: "unstable"`, which means mergeable with failing checks.
  - `delete_branch_on_merge: false`.
- **Expected:** `main` protected, with `check` and `e2e` required.
- **Actual:** unprotected.
- **Evidence:** as above.
- **Recommended fix:** protect `main`:
  - require `check` and `e2e` to pass, with the branch up to date;
  - block force-pushes and deletion;
  - optionally require one approving review.

### RA-11: [Hygiene] The committed `.gitignore` doesn't cover `.shop/private/`
- **Type:** pre-existing defect
- **Severity:** Low
- **Route to:** Repo Admin
- **Stage of origin:** 0 Define
- **Where:** `.gitignore` at 7427744
- **Steps or proof:**
  - The committed file lists `node_modules/`, `dist/`, `.env*`, logs, `test-results/` and `playwright-report/`, but not `.shop/private/`.
  - The main checkout has the line as an uncommitted change (`git diff .gitignore` in `/home/user/rps-throwdown`), so a fresh clone wouldn't ignore it.
- **Expected:** `.shop/private/` ignored in every clone (role card bootstrap), most of all if RA-3 moves red-team detail there.
- **Actual:** ignored only in this checkout.
- **Evidence:** as above.
- **Recommended fix:** commit that line with the next PR.

### RA-12: [Licensing] No asset or licence record, and the shipped font's OFL notice isn't recorded
- **Type:** pre-existing defect. PR 9 adds no new assets: its art is the existing in-repo SVG and pixel code, and the PNGs in `docs/screenshots/` are documentation, not shipped.
- **Severity:** Low
- **Route to:** Repo Admin, with the Artist
- **Stage of origin:** 0 Define
- **Where:** repo root, README, `dist/assets/press-start-2p-latin-400-normal-*.woff2`
- **Steps or proof:**
  - There is no `ASSETS.md`.
  - The README has no License section.
  - `@fontsource/press-start-2p` 5.3.1 is OFL-1.1 (`package-lock.json`), and its woff and woff2 files ship in `dist/assets`, but no copyright or OFL notice goes with them.
- **Expected:** assets recorded with their licences (Gate 3; Gate 4 item 6).
- **Actual:** no record.
- **Evidence:** `/tmp/claude-0/s/754126305224/scratchpad/agents/admin/licenses.log`, and the build's file list.
- **Recommended fix:**
  - Add `ASSETS.md`: the font, with its source, copyright and OFL-1.1; and the fighter and stage art as original, in this repo, under the MIT licence.
  - Add a License section to the README.
  - Consider shipping the OFL text with the build.

### RA-13: [CI] Supply-chain hardening
- **Type:** enhancement
- **Severity:** none
- **Route to:** Repo Admin
- **Stage of origin:** 0 Define
- **Where:** `.github/workflows/ci.yml`
- **Steps or proof:** `actions/checkout@v4` and `actions/setup-node@v4` are pinned by tag. There is no Dependabot config, and no `npm audit` or licence check in CI.
- **Expected:** not required by SPEC or the gates.
- **Actual:** as above.
- **Evidence:** `ci.yml:23,26,42,45`.
- **Recommended fix:**
  - Pin the actions to commit SHAs.
  - Add Dependabot for npm and GitHub Actions.
  - Run `npm audit --audit-level=high` and a licence allowlist check in CI.

## What held up
- **Scope matches SPEC milestone 8.** The diff covers unlock evaluation tests, the NEW CHALLENGER card, locked silhouettes with condition and progress, and the full account page, including all six account-page sections. It changes no dependencies, no CI and nothing unrelated (`git diff --stat e5af920...7427744`).
- **Unit and database tests pass, and they test failure.** `npm test` passes 714/714 and `npm run test:db` passes 38/38 on the shared stack. CI's `check` job matches: 714 tests, the same bundle hash. Unhappy paths covered:
  - a wrong or mis-cased confirmation;
  - no session;
  - a sign-in older than 10 minutes, before and after a refresh;
  - another player's handle;
  - bad, blocked and taken handles;
  - malformed rows;
  - each unlock condition one match before it is met.
- **The type check and build are clean.**
  - `npm run typecheck` exits 0, with `noUnusedLocals` and `noUnusedParameters` on.
  - The main bundle is 754.38 kB, as the README and PR say, and the account chunk is 12.80 kB.
  - The build has no raster images, so SPEC's hard rule holds.
- **No secrets or personal data.**
  - gitleaks finds nothing in the PR range.
  - The history grep finds 0 JWTs and 0 `sb_secret_` keys.
  - The diff's only emails are `@example.com`, and it adds no URLs.
  - `.env*` and `.shop/` are untouched.
- **The migration is sound.**
  - It is additive, with static SQL. The functions are `security definer` with `search_path=''`, and the view is `security_invoker`.
  - The grants are exact. Read-only queries on the stack give `change_handle|f|t` and `delete_account|f|t` (anon, authenticated), and the view is select-only for authenticated.
  - It is applied as `20261217000200`.
- **Licensing is clean.**
  - Dependencies are unchanged, and `npm audit` finds 0 vulnerabilities.
  - The 109 locked packages: MIT 66, Apache-2.0 26, MPL-2.0 12 (lightningcss, a build tool, dev only), ISC, BSD-3-Clause, 0BSD and OFL-1.1 (the font). All are compatible with MIT.
- **No dead code.** Every export the PR adds has a user. There is no commented-out code, TODO, FIXME or `debugger`, and every CSS class the PR adds is used.
- **The README is current.** It covers progression, the account page, the hosted-project notes, the layout and the milestone 8 readings, and its build figures match my build.

## Improvements needed
| ID | Title | Type | Severity | Route to | Effort (S/M/L) |
| --- | --- | --- | --- | --- | --- |
| RA-1 | CI `e2e` fails on the head commit: the progression spec needs Docker and the service-role key inside Playwright's container | defect | High | Developer | M |
| RA-2 | Service-key helper discards the CLI's stderr; CI shows no cause | defect | Low | Developer | S |
| RA-3 | No independent Security sign-off; red-team items R3–R6 left Plan/Accept and published | defect | Medium | Security | M |
| RA-4 | Gate 3 evidence not real or complete: no `pr.md`, a false e2e claim, no sign-offs, Q5/Q6 open, no rollback note or back-test, no secret-scan output | defect | Medium | Developer | M |
| RA-5 | No CHANGELOG entry (no CHANGELOG.md) | defect | Low | Developer | S |
| RA-6 | Commit message not a Conventional Commit | defect | Low | Developer | S |
| RA-7 | No CONTRIBUTING, CODE_OF_CONDUCT or SECURITY file; no PR or issue templates | pre-existing defect | Low | Repo Admin | M |
| RA-8 | No formatter, linter or pre-commit checks | pre-existing defect | Low | Repo Admin | M |
| RA-9 | No secret scanning in pre-commit or CI; no gitleaks allowlist for `.env.e2e` | pre-existing defect | Medium | Repo Admin | S |
| RA-10 | `main` unprotected: no required checks, so a red PR can merge | pre-existing defect | Medium | Repo Admin | S |
| RA-11 | Committed `.gitignore` lacks `.shop/private/` | pre-existing defect | Low | Repo Admin | S |
| RA-12 | No ASSETS.md or licence record; the font's OFL notice isn't recorded | pre-existing defect | Low | Repo Admin | S |
| RA-13 | CI supply-chain hardening: SHA-pinned actions, Dependabot, audit and licence checks | enhancement | none | Repo Admin | S |
