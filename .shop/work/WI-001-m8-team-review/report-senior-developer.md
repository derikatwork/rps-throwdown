# Senior Full-Stack Developer report: PR 9 (milestone 8), round 1, 2026-12-18

**Build:** 7427744 · **What I checked:** the whole diff `e5af920...7427744`, read for correctness, error handling and code quality. In detail: `src/App.tsx` (the `/account` route, `pushState` and `popstate`, the lazy-loaded page, sign-out and deletion), `src/screens/NewChallenger.tsx` and `Result.tsx` (timers, focus, keys, double-firing), `src/screens/Account.tsx`, `src/lib/account.ts`, `src/lib/auth.ts` `changePassword`, `src/game/progress.ts`, `src/screens/RosterCard.tsx`, the new tests, and whether the new tests run in CI as they do locally (`.github/workflows/ci.yml` against `db/support.ts`, `e2e/accounts.ts`, `e2e/progression.spec.ts`). I re-ran every reproduction cited here on 2026-12-19, against a fresh e2e build on port 4306 and the local stack. Each one used its own `@example.com` account and deleted it through the account page (`auth.users` count for `dev-%@example.com` is 0 afterwards).
**Tools run:** `npm run typecheck`: pass, 0 errors · `npm test`: 714/714 pass · `npm run build -- --mode e2e`: pass (main 754.49 kB, Account chunk 12.80 kB) · `npm run test:db`: run 1 had 1 failure (DEV-10), run 2 passed 38/38 · Playwright reproduction scripts (`repro-*.cjs`): all ran · mutation run of `src/lib`: done, restored · CI logs for 7427744 via read-only `gh api`: fetched · `npx playwright test`: not run, because the brief gives the e2e suite to QA alone; I used the CI log for 7427744 instead.
**Summary:** defects: Critical 0 · High 1 · Medium 4 · Low 3; pre-existing 2; enhancements 1

Evidence files are in `/tmp/claude-0/s/754126305224/scratchpad/agents/dev/`, written below as `<scratch>/`.

## Findings

### DEV-1: [CI] The new stack tests can't run in CI, so PR 9's e2e job fails
- **Type:** defect
- **Severity:** High. CI is red and the merge is blocked; stop the line under rule 9.
- **Route to:** Developer (helpers), Repo Admin (workflow)
- **Stage of origin:** 2 Build. Stage 6 Pre-PR missed it: the PR was opened with a red e2e job.
- **Where:** `db/support.ts:21` (`serviceKey()` runs `npx supabase status`) and `db/support.ts:29` (`sql()` runs `docker exec … psql`), used by `e2e/progression.spec.ts:153,177,379,390`. `.github/workflows/ci.yml:60` runs the e2e suite inside `mcr.microsoft.com/playwright:v1.63.0-noble`, and passes only `-e CI` into it.
- **Steps or proof:**
  1. `gh api repos/derikatwork/rps-throwdown/commits/7427744/check-runs`: `check` success, `e2e` **failure**.
  2. The e2e job log (`gh api …/actions/jobs/154751682167/logs`, saved as `<scratch>/ci-e2e-log.fresh.txt`) shows 3 tests failing on each project with `Error: Command failed: npx supabase status -o env` at `db/support.ts:21`, called from `e2e/progression.spec.ts:177`. The tests are "a ranked win that unlocks fighters…", "the account page shows the record…" and "deleting the account…". Totals: `6 failed, 3 skipped, 85 passed`.
  3. The CI image has neither tool: `docker run --rm mcr.microsoft.com/playwright:v1.63.0-noble bash -c 'command -v docker; command -v psql'` printed `docker: missing`, `psql: missing`, and there is no `/var/run/docker.sock`. Passing `SUPABASE_SERVICE_ROLE_KEY` alone wouldn't be enough: `sql()` would then fail at `docker exec`.
- **Expected:** the milestone's end-to-end checks run in CI exactly as they do locally. The PR says "91 end-to-end tests pass".
- **Actual:** in CI they fail before playing anything. So the ranked unlock flow, the account page, and the deletion regression tests (R1, the `/account` redirect) have never run there.
- **Evidence:** `<scratch>/ci-e2e-log.fresh.txt` lines 500–551 and 597–648; `<scratch>/ci-image-tools.txt`.
- **Recommended fix:**
  - In `ci.yml`, read the service-role key and the DB URL from `npx supabase status -o env` on the runner, and pass both into the container with `-e`.
  - Make `serviceKey()` and `sql()` work without docker. Either:
    - run `sql()` through a Postgres client library when a DB URL is set (that's a new dev dependency, so justify it in design.md as the role card asks); or
    - run the stack-dependent specs on the runner instead of in the image.
  - Add a guard test next to `src/ci.test.ts` that fails when a variable the e2e helpers read isn't passed to the container.
  - Re-run CI to green, and correct the PR's "91 pass" claim.

### DEV-2: [Result / NEW CHALLENGER] A double click or double tap on Continue skips the next fighter's card, and on the last card it presses "Change fighter"
- **Type:** defect
- **Severity:** Medium
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/screens/Result.tsx:88`, `onContinue={() => setShown((n) => n + 1)}`. Each click advances the queue, and the next card's Continue sits at the same spot. Once the last card closes, `inert` comes off at once and the second click lands on the result screen.
- **Steps or proof:**
  - `<scratch>/repro-flow.cjs` (real ranked match, real result screen): a player with two wins wins 3–0, which unlocks Nok, Mei Lin and Dmitri. A `dblclick` on the first card's Continue, after it finished playing, gives `"cardsShownInTurn": ["nok","dmitri"]`, where `"expected": ["nok","meilin","dmitri"]`. Under the last card's Continue, once it closes, is `{"tag":"BUTTON","button":"Change fighter"}`.
  - `<scratch>/repro-flow2.cjs` double-clicks each card in turn: `"cardsSeen": ["nok (Unlocked 1 of 3)","dmitri (Unlocked 3 of 3)"], "resultScreenStillShown": false, "nowOn": "Select"`.
  - `<scratch>/repro-dblclick.cjs` (rig lab): the same happens with two touchscreen taps 120 ms apart, `"cardsLeftAfterDoubleActivate": 0`.
- **Expected:** SPEC "The unlock moment": the result screen holds and plays a card for each fighter "before anything else". Each card is seen, and one activation dismisses one card.
- **Actual:** a card is never shown and can't be replayed, and the player is carried off the result screen without seeing it.
- **Evidence:** `<scratch>/repro-flow.out`, `<scratch>/repro-flow2.out`, `<scratch>/repro-dblclick.out`, `<scratch>/result-after-cards.png`
- **Recommended fix:**
  - Make Continue on a card that hasn't finished act as "finish", as the rest of the card already does.
  - Ignore activations for a short window (about 300 ms) after a card opens, which also covers reduced motion, where cards open finished.
  - Keep the result screen `inert` for the same short window after the last card closes.
  - Add an e2e regression test: a double click on the first of three cards leaves card 2 showing, and a double click on the last leaves the result screen.

### DEV-3: [App] If the account page's chunk fails to load, the whole game goes blank
- **Type:** defect
- **Severity:** Medium
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/App.tsx:76` (`lazy(() => import('./screens/Account'))`) and `:273` (`<Suspense>` with no error boundary anywhere above it).
- **Steps or proof:** `<scratch>/repro-flow2.cjs` part C signs in and routes `/assets/Account-*.js` to fail, then clicks Account. The result is `"path": "/account", "rootChildren": 0, "visibleText": ""`, and the console shows `Failed to fetch dynamically imported module: …/assets/Account-Dt5TpXCt.js`. This happens after any redeploy to a tab opened before it (the old hashed chunk is gone), or on a network drop at that moment. `lazy()` also keeps the rejected promise, so even with a boundary, a retry needs a fresh import.
- **Expected:** role card: "users see a clear message". Something like "Couldn't load your account page" with Try again and Back, and the rest of the game still working.
- **Actual:** React unmounts the whole root. The page is blank, with no message, and has no way back but a reload.
- **Evidence:** `<scratch>/repro-flow2.out` (`chunkFailure`), `<scratch>/account-chunk-failure.png` (blank screen).
- **Recommended fix:** wrap the account `Suspense` in an error boundary that shows a message with Back (to the title) and Try again (re-create the lazy import, or `location.reload()`). Add an e2e test that aborts the chunk request and expects the message.

### DEV-4: [App / history] Browser Forward during a match swaps to the account page and drops the match; the title then offers no Resume
- **Type:** defect
- **Severity:** Medium
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/App.tsx:114`. The `popstate` handler switches to `account` from any screen, including `arena`. `live` was cleared when the match started (`:183`), and nothing bumps `resumeCheck` when the arena is left this way (only `onLeave`, `:330`, does).
- **Steps or proof:** `<scratch>/repro-flow.cjs` part 2:
  1. Title, then Account, then the page's Back (which uses `history.back()`). The Forward entry is kept: `{"path":"/","length":3}`.
  2. Play and start a ranked match. While picking, `page.goForward()`, which is what a mouse's forward button or a trackpad swipe does.
  3. Result: `"path": "/account", "arenaStillThere": false`. The server still holds the match (`liveMatchRowsNow: "1"`).
  4. Back to the title: `"resumeOffered": false`. Only after a reload: `"resumeOffered": true`.
- **Expected:** a match in progress isn't torn down by history navigation. Failing that, Resume is offered as soon as the player is back on the title.
- **Actual:** the match vanishes and Resume is hidden. If the player starts a new ranked match, the server forfeits the old one as a loss (`db/play.test.ts`, "forfeits a match left for a new one"). If they don't, it times out as a loss after 15 minutes.
- **Evidence:** `<scratch>/repro-flow.out` (`afterForward`, `titleAfterwards`, `titleAfterReload`)
- **Recommended fix:**
  - Honour `popstate` to `/account` only from the title.
  - From `arena`, `starting` or `result`, put the address back with `history.replaceState` (or `back()`) and stay on the screen.
  - When the arena unmounts for any reason other than `onFinish`, bump `resumeCheck`.
  - Add an e2e regression test for Forward mid-match.

### DEV-5: [Account page / select] The record and the unlock progress are stale after a match recorded since sign-in, while Recent matches is fresh
- **Type:** defect
- **Severity:** Medium
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/screens/Account.tsx:38` (`stats` and `unlocked` come from the profile App loaded at sign-in), against `:43–54` (records and recent matches are fetched fresh on mount). `src/App.tsx:140`: when the resume check finds an expired match, the server records it as a loss, but the profile is not reloaded. The same stale stats feed the select screen's lock progress (`App.tsx:300`).
- **Steps or proof:**
  - `<scratch>/repro-expiry.cjs`, **one tab, no other device**:
    1. Two wins on record.
    2. Start a ranked match, then age it past the 15-minute limit as `db/play.test.ts` does.
    3. Load the game. The title says "Your unfinished match timed out and counted as a loss.", and the database now holds `{"wins" : 2, "losses" : 1, "current_streak" : 0}`.
    4. The account page shows Losses `0`, Current streak `2` and Win rate 100%. On the same page, Recent matches lists `Loss 0–0 (forfeit)` and Rei's row reads played 3, won 2.
    5. Select still shows Dmitri at `2 of 3 in a row`.
  - `<scratch>/repro-flow2.cjs` part A: a match finished on another device shows in Recent matches (`Win 3–1`) and in Rei's row (`Rei 1 1 0`), while Record says Wins `0`.
- **Expected:** SPEC "Account page": the record. "Locked characters in select": "Players should always know what they are chasing." Each figure on one page agrees with the others.
- **Actual:** the page contradicts itself, and the progress shown overstates the player's streak.
- **Evidence:** `<scratch>/repro-expiry.out`, `<scratch>/account-stale-expiry.png` (Losses 0, Win rate 100%), `<scratch>/repro-flow2.out`, `<scratch>/account-stale.png`
- **Recommended fix:**
  - Call `reload()` when `resumeRanked` reports `expired`.
  - Have the account page read stats and unlocks together with records and recent matches. Either call `onChanged()` on mount, or add `stats` and `unlocks` to `loadAccountPage`, so all of it comes from one read.
  - Add an e2e regression test: an expired match, then the account page shows the loss.

### DEV-6: [Tests] No test in CI covers the client side of the account controls or their unhappy paths
- **Type:** defect (role-card standard: "Unit-test the logic… Test the unhappy paths")
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/lib/account.ts` (`changeHandle`, `deleteAccount`), `src/lib/auth.ts` (`changePassword`). Only `App.tsx`, `Login.tsx` and `Account.tsx` import them; no unit or database test does (grep across `src`, `db`, `e2e`).
- **Steps or proof:** I made a mutation run:
  - `deleteAccount` no longer checks the password (the `signInWithPassword` call replaced by a no-op that still reads `email` and `password`);
  - `changePassword` drops `current_password`;
  - the `sign_in_again` mapping is removed.

  `npx tsc --noEmit` passed and `npm test` passed 714/714. Files restored with `git checkout`. Once DEV-1 is fixed, the e2e suite would catch the first two. Nothing at any level tests these mappings: `sign_in_again`, `confirmation_mismatch`, `same_password`, `weak_password`, an unexpected `change_handle` answer, or a network failure.
- **Expected:** a unit test per mapping with a stub backend, as `src/server/play.test.ts` does with `fakeDb`, plus a test that `deleteAccount` signs in before it calls `delete_account` and stops on a wrong password.
- **Actual:** the fixes for R1 and R2 can regress without CI noticing.
- **Evidence:** the command output above. The test shape I used is in `<scratch>/repro-auth-messages.test.ts`.
- **Recommended fix:** add `src/lib/account.test.ts` and `auth.test.ts` cases with stub backends for each mapping and for the call order. Cite the acceptance criteria in the test names.

### DEV-7: [auth.ts] `changePassword` tells the player "Passwords need at least 8 characters." for refusals that have nothing to do with length
- **Type:** defect
- **Severity:** Low. It applies only to hosted settings this project doesn't turn on locally (`password_requirements: ""`, `secure_password_change: false`).
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/lib/auth.ts:72` (every `weak_password`) and `:74` → `authMessage`'s catch-all at `:24` (any message containing "password").
- **Steps or proof:** I copied `<scratch>/repro-auth-messages.test.ts` into `src/lib`, ran it with `npx vitest run`, and removed it: 4/4 pass, which confirms the current behaviour.
  - A 20-character new password refused as `weak_password` with `reasons: ['pwned']` (Supabase's leaked-password check) gets "Passwords need at least 8 characters."
  - `reauthentication_needed` ("Password update requires reauthentication.") gets the same.
  - An unexpected `change_handle` answer gets "Handles are 3 to 16 letters…" for a well-formed handle.
- **Expected:** a message the player can act on ("That password is too common; choose another", "Sign in again to change your password").
- **Actual:** advice that is wrong and that they can't act on.
- **Evidence:** the vitest run above.
- **Recommended fix:** map `weak_password` by `reasons` (`length`, `characters`, `pwned`), add `reauthentication_needed`, and drop the `/password/` catch-all for this call. Give an unknown `change_handle` answer a generic "try again" message.

### DEV-8: [account.ts] Raw technical text reaches the player
- **Type:** defect (role-card standard: "users see a clear message, logs get the detail")
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/lib/account.ts:72,73,81,104` (`… ${error.message}`). The same pattern exists in `profile.ts` from milestone 7.
- **Steps or proof:** `<scratch>/repro-errors.cjs` aborts the request on the network.
  - The account page shows "Couldn't load your matches: TypeError: Failed to fetch".
  - Saving a handle shows "Couldn't change your handle: TypeError: Failed to fetch".
  - Server codes such as `no_profile` or `not_signed_in` would be shown raw the same way.
  - Try again does recover the load.
- **Expected:** a plain sentence ("Couldn't reach the server. Check your connection and try again."), with the detail sent to `console.error`.
- **Actual:** the JavaScript error name and text are shown to the player.
- **Evidence:** `<scratch>/repro-errors.out`
- **Recommended fix:** one helper that turns a network failure, or an unknown server code, into a plain sentence and logs the raw error. Use it in `account.ts`, and in `profile.ts` while there.

### DEV-9: [App] A failed sign-out is swallowed: the player stays signed in with no message
- **Type:** pre-existing defect. `doSignOut` dates from milestone 7. PR 9 touches it (`App.tsx:232`) and adds a new Sign out button on the account page that relies on it.
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/App.tsx:233`, `void signOut(backend).finally(…)`
- **Steps or proof:** `<scratch>/repro-signout.cjs` aborts `/auth/v1/logout`, then clicks Sign out on the account page. The game goes to the title with the bar still reading "Signed in as Dv_29868262", no alert, and `pageerror: Failed to fetch` (an uncaught rejection).
- **Expected:** the player is told the sign-out didn't happen, or the local session is cleared anyway.
- **Actual:** the button seems to do nothing, and the error is uncaught.
- **Evidence:** `<scratch>/repro-signout.out`
- **Recommended fix:** catch the error. Fall back to `signOut({ scope: 'local' })` and show a notice. Add a test that aborts the logout request.

### DEV-10: [Tests] Leftover test accounts make the database tests flaky on a long-lived local stack
- **Type:** pre-existing defect. `uniqueHandle` dates from milestone 7. PR 9 relies on it and adds 18 more sign-ups (`db/account.test.ts` 8, `db/unlocks.test.ts` 10) without cleaning any up.
- **Severity:** Low. CI starts a fresh stack each run, so it bites locally only.
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `db/support.ts:75–83` (8 digits from `2689` plus a suffix fixed by call order: 65,536 handles per call), and the same in `e2e/accounts.ts:12`. No test deletes its accounts.
- **Steps or proof:**
  - First `npm run test:db`: `1 failed | 37 passed`, with `sign-up failed: 500 … duplicate key value violates unique constraint "profiles_handle_key" … Key (handle)=(Qx_269992268) already exists`. That handle was created 2026-12-17 23:05 UTC, by an earlier run.
  - The stack holds 439 leftover `Qx_` handles.
  - Second run: 38/38 pass.
- **Expected:** test handles that can't collide, or tests that clean up after themselves.
- **Actual:** a random failure rate that grows with every run.
- **Evidence:** `<scratch>/test-db.run1.out`, `<scratch>/test-db.run2.out`
- **Recommended fix:** build handles from a per-run prefix plus a counter, using the safe digits, or retry sign-up on 23505. Delete each test's accounts in an `afterAll` with the service role.

### DEV-11: [Code tidy] Small cleanups
- **Type:** enhancement (nits)
- **Severity:** none
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:**
  - `count()` is duplicated in `src/lib/profile.ts:48` and `src/lib/account.ts:31`.
  - The `deleteAccount` comment (`account.ts:106`) says "only this browser's copy is left to clear", but `signOut({ scope: 'local' })` still calls the server. That call is the 403 the deletion e2e test expects.
  - A modifier key pressed alone (Alt, Ctrl) also skips the card's beats.
- **Steps or proof:** code reading.
- **Expected / Actual:** n/a
- **Evidence:** the lines above.
- **Recommended fix:** share one `count` helper, and correct the comment.

## What held up
- **Type check, unit tests, build:** 0 errors; 714/714; the build is 754.49 kB main plus a 12.80 kB Account chunk, as the PR claims. The CI `check` job passed on 7427744, and the 4 NEW CHALLENGER rig-lab e2e tests pass in CI (log lines 495–498).
- **Database tests:** 38/38 on the second run. The deletion tests cover a stale session (`sign_in_again`), a typed handle off by case or by a space, rows owned by another account, and the cascade. They are thorough.
- **NEW CHALLENGER keys** (`<scratch>/repro-keys.out`):
  - Space during the beats finishes the card without dismissing it.
  - Enter pressed twice on the first of two cards leaves card 2 open and finished.
  - Key repeat is ignored, and Tab stays on Continue.
  - The beat timers are cleared on unmount and on skip, and `key` remounts each card from the start.
- **Email-link exemption** (`<scratch>/repro-link-password.out`): the exemption from `require_current_password` is real. A password session without the current password gets `400 current_password_required`; an email-link session gets `200`. So the page's hint and the delete form's recovery advice are correct.
- **Deletion through the page:** it worked in all 6 of my scripts, removed the auth user and every row, and signed out. A wrong password leaves the session in place: `deleteAccount` returns before the database call, and the e2e test asserts it.
- **Boundary checks:** `toRecords`, `toRecent` and `toStats` drop unknown fighters and zero out bad counts, and their unit tests assert it. Handles are rendered as React text.
- **Progress display against the database rules:** `progress.ts` matches what the database grants. `winStreak` shows `currentStreak` while the database grants on `best_streak >= n`, which is consistent for a fighter still locked. `beatAll` uses `BEAT_ALL = 7`, the same as `fighters_beaten >= roster_size - 1`.
- **`/account` routing:** `/account` is served (200 from `vite preview`), a guest there is sent to the title, the history in-page Back pops the entry the game pushed, and the account page's load error has a working Try again (`<scratch>/repro-errors.out`).
- **The delete form:** it stays disabled until the handle matches exactly and a password is entered, and `busy` blocks a second submit.

## Improvements needed
| ID | Title | Type | Severity | Route to | Effort (S/M/L) |
| --- | --- | --- | --- | --- | --- |
| DEV-1 | New stack e2e tests can't run in CI (no docker/psql in the Playwright image); e2e job fails | defect | High | Developer, Repo Admin | M |
| DEV-2 | Double click/tap on Continue skips an unlock card; on the last card it presses "Change fighter" | defect | Medium | Developer | S |
| DEV-3 | Account chunk load failure blanks the whole game (no error boundary) | defect | Medium | Developer | S |
| DEV-4 | Browser Forward mid-match swaps to /account, drops the match, hides Resume | defect | Medium | Developer | M |
| DEV-5 | Account page record and select progress stale after a match recorded since sign-in (incl. expired match, same tab) | defect | Medium | Developer | S |
| DEV-6 | No CI test covers changePassword / changeHandle / deleteAccount or their unhappy paths | defect | Low | Developer | M |
| DEV-7 | changePassword says "at least 8 characters" for leaked/requirement/reauth refusals | defect | Low | Developer | S |
| DEV-8 | Raw "TypeError: Failed to fetch" and server codes shown to the player | defect | Low | Developer | S |
| DEV-9 | Failed sign-out swallowed: still signed in, no message, uncaught rejection | pre-existing defect | Low | Developer | S |
| DEV-10 | Test handle collisions with leftover accounts make test:db flaky locally | pre-existing defect | Low | Developer | S |
| DEV-11 | Tidy: duplicate count helper, misleading deleteAccount comment, modifier keys skip | enhancement | none | Developer | S |
