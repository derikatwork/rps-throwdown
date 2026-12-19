# QA Analyst report: PR 9 (milestone 8), round 1, 2026-12-19

**Build:** 7427744 · **What I checked:** the full suites; the new browser tests three times in a row; acceptance criteria from SPEC.md (milestone 8, Progression, the Account page, hard rules) mapped to tests; the milestone's check; exploratory charters against an e2e-mode build on port 4301 (empty and forfeit records, a 16-character handle, win-rate rounding, a guest at `/account`, reload and Back during the unlock cards, network failure and retry, every form's validation and server errors, double submits, 360×740, magic-link sessions, two tabs); whether the tests catch real breakage (mutation checks).
**Tools run:** `npm run typecheck`: exit 0 / `npm test`: 28 files, 714 passed / `npm run test:db`: 4 files, 38 passed / `npx playwright test --trace off --reporter=line`: 91 passed, 3 skipped (project skips: no keyboard on phone, one real-time run, landscape on phone only), 4.0 min / `e2e/progression.spec.ts` ×3: 16 passed, 16 passed, 16 passed (no flakes) / mutation checks: 4 of 4 mutations survive / coverage: not run, no coverage provider installed and the shared `node_modules` must not change (QA-10) / clean-clone start from the README: not run, it needs `npm install` / fresh-install migrations: not run, `supabase db reset` is forbidden on the shared stack; the DB tests ran against the migrated stack.
**Summary:** defects: Critical 0 · High 0 · Medium 2 · Low 6; pre-existing 2; enhancements 1

Notes for the coordinator:
- The worktree held four uncommitted edits left by the earlier attempt: mutations in `src/lib/account.ts`, `src/lib/auth.ts`, `src/screens/Account.tsx` and `src/screens/Result.tsx`. I restored them with `git checkout` before running anything. All results below come from a clean `7427744`. The worktree is clean again (`git status`: only the `node_modules` symlink), and `dist/` has been rebuilt from clean code.
- At 02:49:30 UTC another process (`bash scripts/e2e-ci.sh`, cwd `/home/user/rps-throwdown`) started a preview server on port 4173. My full and ×3 runs had finished by then, and 4173 was free when the full run started. Because `reuseExistingServer` is on outside CI, I re-ran the mutation check on its own port (4301), against a build I had confirmed was mutated. The result was the same.
- Logs and scripts are in `/tmp/claude-0/s/754126305224/scratchpad/agents/qa/r2/`. The test accounts I created are `qa-*@example.com` on the local stack.

## Acceptance criteria and their tests

| AC | Criterion (source) | Proving test | Status |
| --- | --- | --- | --- |
| AC-1 | A fresh account owns exactly one fighter, its starter (M8 check; Progression) | `db/unlocks.test.ts:57` (each starter); `e2e/accounts.spec.ts:53`, 7 locked in select | Tested |
| AC-2 | The unchosen starters unlock at 2, 3 and 4 wins, not before (Roster, starter rule) | `db/unlocks.test.ts:68`, `:79`, `:90` | Tested |
| AC-3 | Ana unlocks at 5 wins, not before | `db/unlocks.test.ts:104` | Tested |
| AC-4 | Mei Lin unlocks on a win without losing a round, not on a 3–1 win or a forfeit | `db/unlocks.test.ts:120` | Tested |
| AC-5 | Dmitri unlocks at 3 wins in a row; a loss or a forfeit breaks the run | `db/unlocks.test.ts:130` | Tested |
| AC-6 | Tetsuya unlocks at 5 finishers | `db/unlocks.test.ts:146` | Tested |
| AC-7 | Ravi unlocks on beating every other fighter at least once | `db/unlocks.test.ts:164` (as one fighter only) | Tested for one reading; see QA-9 |
| AC-8 | Unlocks are evaluated on the server and never granted twice; the browser can't grant one | `db/unlocks.test.ts:188`; `e2e/accounts.spec.ts:118` (M7) | Tested |
| AC-9 | A result that returns new unlocks holds the result screen and plays a card for each, in roster order, before anything else | `e2e/progression.spec.ts:175` | Tested for the first card; see QA-2 (later cards) and QA-6 (reload) |
| AC-10 | The card's beats: stage slides in, fighter steps on and poses, name and art print, NEW CHALLENGER stamps | `e2e/progression.spec.ts:25` (lab), `src/screens/challenger.test.tsx` | Tested in the lab only; the result screen's 2nd and 3rd cards are unguarded (QA-2) |
| AC-11 | The card is dismissible, and the fighter is in select from then on | `e2e/progression.spec.ts:175`, `:61` | Tested |
| AC-12 | Reduced motion: the card opens finished, with no animation (hard rule) | `e2e/progression.spec.ts:97` | Tested |
| AC-13 | Select: every fighter on their stage; locked ones are black silhouettes, stage visible, name hidden | `e2e/match.spec.ts:240` (guest, names absent); `e2e/progression.spec.ts:175` | Tested |
| AC-14 | A locked card prints its condition in plain words, with progress where it can be counted | `src/game/progress.test.ts`; `e2e/progression.spec.ts:175` (2 of 3 wins, 2 of 3 in a row), `:226` (2 of 5 wins) | Tested |
| AC-15 | The account page is at `/account`, reached from the title bar; reload and Back work; a guest goes to the title | `e2e/progression.spec.ts:226`, `:345` | Tested. A failed page load is untested (QA-1) |
| AC-16 | Header: handle, member-since date, starter full size on their home stage | `e2e/progression.spec.ts:226` | Tested |
| AC-17 | Record: wins, losses, win rate, perfects, finishers, current and best streak | `e2e/progression.spec.ts:226` (one rate, 17%); `progress.test.ts` (67, 0, 100) | Tested; rounding at the edges is wrong (QA-3) |
| AC-18 | Roster: all eight as a grid, locked with condition and progress, "N of 8 unlocked" | `e2e/progression.spec.ts:226` | Tested |
| AC-19 | Per-fighter table: played, won, perfects for each unlocked fighter, the player's own only | `e2e/progression.spec.ts:226`; `db/account.test.ts:21` | Tested |
| AC-20 | Recent matches: last 10, newest first, date, fighters, result, PERFECT tag | `e2e/progression.spec.ts:226` | Tested. The "(forfeit)" label is untested |
| AC-21 | Change handle, with the sign-up rules | `db/account.test.ts:44–74`; `e2e/progression.spec.ts:295` (blocked, success) | Server tested. The page's "taken" and "format" answers are untested (QA-2) |
| AC-22 | Change password (the current one required, per PR R2) | `e2e/progression.spec.ts:295` (missing, wrong, mismatch, success) | Partly tested. "Same password", "too short" and the email-link session are untested (QA-2) |
| AC-23 | Sign out | `e2e/progression.spec.ts:295` | Tested |
| AC-24 | Delete account with a typed confirmation that cascades every row (plus password and fresh sign-in, per PR R1) | `e2e/progression.spec.ts:345`; `db/account.test.ts:95–148` | Tested |
| AC-25 | When the page's reads fail, it says so and offers Try again (PR description, not SPEC) | none | **Untested** (QA-2) |
| AC-26 | Hard rules: no emoji or raster images; no service-role key in the client | Earlier milestones' checks. By hand: no raster files in the build, no emoji in the PR's `src` files, the service-role key not in any bundle (`grep -F` on `dist/assets/*.js`) | Held |

## Findings

### QA-1: [Account page] If the account page's code fails to load, the whole game goes blank
- **Type:** defect
- **Severity:** Medium
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/App.tsx:76` (`lazy(() => import('./screens/Account'))`) and `:273` (`<Suspense>`). There is no error boundary anywhere in `src` (`grep -rn "ErrorBoundary\|componentDidCatch\|getDerivedStateFromError" src`: no matches).
- **Steps or proof:** Sign in. Make the `Account-*.js` chunk fail: offline, aborted, or a 404, as a tab opened before a new deploy would get. Press **Account** in the title bar.
- **Expected:** An error on the account screen with Try again and Back, as the page's other failures have. The rest of the game keeps working.
- **Actual:** React unmounts the whole tree, and `#root` is empty. Going back online doesn't help, and neither does Back: the address changes to `/`, but nothing draws. Only a reload recovers.
- **Evidence:** `r2/c3-network.cjs` → `r2/c3.log`: the aborted chunk gives `root.html: 0`, `pageerror: Failed to fetch dynamically imported module …/Account-Dt5TpXCt.js`, then `afterBack.html: 0`. Offline, then online again: `afterOnline.html: 0`. `r2/c10-stale.cjs` (chunk answered with 404): `{"url":"/account","rootChildren":0}`, then after Back `{"url":"/","rootChildren":0}`. Screenshot: `/tmp/claude-0/s/754126305224/scratchpad/agents/qa/r2/shots/c10-stale-chunk.png`.
- **Recommended fix:** Wrap the lazy page in an error boundary that renders `Waiting` with the error, a Try again that retries the import, and Back. Add an e2e test that aborts the chunk with `page.route` and checks for the message and that the title still works. This came in with the self-review's Q4 fix (splitting the bundle), so the regression test belongs to this PR.

### QA-2: [Tests] Four behaviours can break without any test failing
- **Type:** defect
- **Severity:** Medium
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/screens/Result.tsx:88` (`key={card.fighter.id}`), `src/screens/Account.tsx:110` (Try again), `src/lib/account.ts:82` (the "taken" answer), `src/lib/auth.ts:70` (`same_password`)
- **Steps or proof:** I applied all four mutations at once: dropped the key, made Try again `setAttempt((n) => n)`, dropped `'taken'` from the status mapping, and dropped the `same_password` case. I built them to a separate folder, confirmed the bundle held them (`same_password` count 0 vs 1 clean; `===\`taken\`` count 0 vs 1 clean), and ran `npm test` and `e2e/progression.spec.ts` against that build on port 4301. Each mutation is in separate code, so a suite that passes with all four passes with each one alone.
- **Expected:** Each break fails at least one test. The role card requires an automated test for each AC, and shop rule 5 a regression test for each fix.
- **Actual:** `npm test`: 714 passed. `progression.spec.ts` (desktop): 8 passed. What each break does to a player:
  - **No key:** in a ranked result that unlocks three fighters, cards 2 and 3 open already finished, with no beats. Measured with `r2/c9-secondcard.cjs`: mutated build `[{"fighter":"nok","phaseAtOpen":"stage"},{"fighter":"meilin","phaseAtOpen":"done"},{"fighter":"dmitri","phaseAtOpen":"done"}]`; clean build gives `"stage"` for all three. The lab test at `:83` checks this only for the lab's own copy (`src/lab/RigLab.tsx:345` has its own key).
  - **Try again does nothing:** a player whose page failed to load can't retry.
  - **A taken handle** reads "Handles are 3 to 16 letters, digits or underscores."
  - **The same password** reads "Passwords need at least 8 characters."

  Also untested, though they work by hand: the page's own format message (`r2/c4.log`), a password under 8 characters (`r2/c4b.log`), and changing the password with no current one after an email-link sign-in (`r2/c8.log`: `"status":"Password changed."`, the new password then signs in with 200). The README's "Forgotten it?" advice for deletion depends on that last path.
- **Evidence:** `r2/mut-unit.log`, `r2/mut-e2e-isolated.log` (`8 passed (21.9s)`), `r2/build-mut.log`, `r2/c9-mut.log`, `r2/c9-clean.log`
- **Recommended fix:** In `progression.spec.ts`:
  - In the ranked-unlock test, check that each later card opens at `data-phase="stage"`.
  - Add a load-failure test: abort `fighter_records`/`matches` once, check the alert, press Try again, and check that the matches appear.
  - In the handle test, add a taken handle and a bad format.
  - In the password test, add the same password and a 7-character one.
  - Add an email-link password change, reusing `magicLinkFor` from `accounts.spec.ts`.

  Unit tests for `changeHandle`, `changePassword` and `deleteAccount` with a stub backend would make the message mapping cheap to cover.

### QA-3: [Account page] The win rate shows 100% for a player with a loss, and 0% for one with a win
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/game/progress.ts:86` (`Math.round`)
- **Steps or proof:** Record 199 wins and 1 loss for an account, then open `/account`. Do the same with 1 win and 200 losses.
- **Expected:** A rate that never claims a perfect or an empty record that isn't one: for example 99% and 1%, or ">99%" and "<1%".
- **Actual:** "WINS: 199, LOSSES: 1, WIN RATE: 100%" and "WINS: 1, LOSSES: 200, WIN RATE: 0%".
- **Evidence:** `r2/c2-winrate.cjs` → `r2/c2.log`. Also `node --experimental-strip-types` on `winRate`: 199W 1L → 100, 1W 201L → 0, 1W 199L → 1.
- **Recommended fix:** Clamp the rate to 1–99 when both wins and losses are above zero. Add these boundaries to `progress.test.ts`.

### QA-4: [Account page] Failure messages show the browser's raw error, "TypeError: Failed to fetch"
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/lib/account.ts:72–73` (new) and `src/lib/profile.ts:33` (new). The same pattern is at `profile.ts:31–32` (pre-existing, and PR 9's `/account` error screen shows it).
- **Steps or proof:** Open the account page with `fighter_records` and `matches` requests aborted. Separately, reload `/account` with the profile reads aborted.
- **Expected:** What the code's own standard asks for (`profile.ts:22`: "A failure worth showing the player, in a sentence they can act on"), such as "Couldn't reach the server. Check your connection and try again."
- **Actual:** "Couldn't load your fighters' records: TypeError: Failed to fetch" and "Couldn't load your profile: TypeError: Failed to fetch".
- **Evidence:** `r2/c3.log` (`errText`), `r2/c3b.log` (at 7162 ms)
- **Recommended fix:** Map network failures (`TypeError`/`Failed to fetch`) to one plain sentence, and keep the detail for the console.

### QA-5: [Account page] Opening `/account` while the profile can't load offers only Back, no Try again
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/App.tsx:289` (`<Waiting … error={account.message} onBack={leaveAccount} />`)
- **Steps or proof:** Sign in. Abort `/rest/v1/(profiles|unlocks|stats)`, then load `/account`.
- **Expected:** A Try again, as the title bar offers for the same error (`onRetry: () => void reload()`) and as the page offers for its own reads.
- **Actual:** About 7 s of "Loading your account.", then the error and a single **BACK** button. Once the network returns, the player has to leave the page and retry from the title, or reload.
- **Evidence:** `r2/c3b-long.cjs` → `r2/c3b.log`: `"buttons": ["BACK"]`
- **Recommended fix:** Pass a retry (`reload`) to this `Waiting`. `Waiting` would need an `onRetry` prop. Add it to the QA-2 load-failure test.

### QA-6: [Unlock card] Reloading or leaving during the NEW CHALLENGER cards loses every card not yet dismissed
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 1 Design
- **Where:** `src/screens/Result.tsx:30`. The cards exist only in the result screen's state.
- **Steps or proof:** Start with two wins on record. Win a ranked 3–0, which unlocks Nok, Mei Lin and Dmitri. While "Unlocked 1 of 3" shows, reload. In a separate run, press Back and then Forward instead.
- **Expected:** SPEC, "The unlock moment": a result that returns new unlocks plays an unlock card. A player who reloads or leaves should still see the cards they haven't seen, for example on the next screen or the next visit.
- **Actual:** A reload goes to the title with no dialog. Back leaves the game (`about:blank`), and Forward returns to the title with no dialog. All three fighters are correctly in select (`open: rei, nok, meilin, dmitri`; DB `dmitri,meilin,nok,rei`), but Mei Lin's and Dmitri's cards never play. Nothing is lost on the server.
- **Evidence:** `r2/c5-challenger.cjs` → `r2/c5.log` (sections `a` and `b`)
- **Recommended fix:** Keep the ids of unseen cards, either per user in `localStorage` or by comparing `unlocks.unlocked_at` with a "seen" marker. Play any left over when the title or select next opens. Add an e2e test that reloads during card 1. The owner may decide that SPEC doesn't promise this across a reload, which would make it an enhancement. I've logged it as a defect because cards 2 and 3 never play at all.

### QA-7: [Account page] On every phone width, a 15–16 character handle breaks onto two lines mid-handle
- **Type:** defect
- **Severity:** Low
- **Route to:** Designer
- **Stage of origin:** 2 Build
- **Where:** `src/screens/screens.css:432` (`.account-handle { font-size: clamp(16px, 6.4vw, 32px); overflow-wrap: anywhere; }`). The display face is monospaced, so every 16-character handle has the same width.
- **Steps or proof:** Sign up with a 16-character handle (`Qa_8888698969988`) and open `/account` at 360×740, 412×915 (Pixel 7 width) and 320×640.
- **Expected:** The longest valid handle in the heading on one line at every supported width, as the self-review's Q2 did for the card's name.
- **Actual:** Two lines at all three widths (`h1Lines: 2`). At 360 it reads "Qa_8888698969 / 88", and "WWWWWWWWWWWWWW / 89" in the first run. Nothing overflows the page at 360 or 412.
- **Evidence:** `r2/c6-phone.cjs` → `r2/c6.log`. Screenshots: `/tmp/claude-0/s/754126305224/scratchpad/agents/qa/r2/shots/c6-account-360-top.png` and `/tmp/claude-0/s/754126305224/scratchpad/agents/qa/r2/shots/c1-phone-top-crop.png`.
- **Recommended fix:** Size the heading so that 16 characters fit the content width, for example `min(32px, (100vw - padding) / 16)`. Add a 16-character case to the phone layout check. Side note: at 320 wide the settings forms overflow by 4 px (`scrollW: 324`). That width isn't a stated target.

### QA-8: [Delete form] After a rename in another tab, the form asks for the old handle, then refuses it
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/lib/account.ts:102`, and `DeleteForm` in `src/screens/Account.tsx:363` (the handle comes from the profile loaded earlier).
- **Steps or proof:** Open `/account`. From another session, rename the account through `change_handle`. Back on the page, type the handle shown ("Type QaPw_9692928 to confirm") and the right password, then press Delete.
- **Expected:** The page notices the handle changed and asks for the new one, or explains.
- **Actual:** The sign-in succeeds (200) and `delete_account` returns 400. The form says "Type your handle exactly as it appears to confirm." The player did exactly that: the label and heading still show the old handle, until a reload.
- **Evidence:** `r2/c4b-forms.cjs` → `r2/c4b.log` (`del.rename`, `del.stale`). Screenshot: `/tmp/claude-0/s/754126305224/scratchpad/agents/qa/r2/shots/c4b-delete-stale.png`.
- **Recommended fix:** On `confirmation_mismatch`, call `onChanged()` to re-read the profile, and say "Your handle is now X. Type it to confirm." Add a DB-stubbed or e2e test for it.

### QA-9: [Spec] "Beat every other fighter at least once" is ambiguous: Ravi unlocks without the player ever beating Ravi
- **Type:** pre-existing defect. The rule is in `supabase/migrations/20261217000000_schema.sql:318`, which PR 9 doesn't change. PR 9 relies on it for the "N of 7 fighters beaten" progress text and the milestone check.
- **Severity:** Low
- **Route to:** Developer (wording and reading to confirm with the owner)
- **Stage of origin:** 0 Define
- **Where:** `private.evaluate_unlocks` (`fighters_beaten >= roster_size - 1`, any 7 distinct opponents); `src/game/progress.ts` (`BEAT_ALL`)
- **Steps or proof:** With a Nok starter, record Nok beating Rei, Ji-woo, Ana, Mei Lin, Dmitri and Tetsuya. Then record Rei (by then unlocked) beating Nok.
- **Expected:** One documented reading, tested:
  - "every fighter other than Ravi", which this player met, or
  - "every fighter other than the one you play", which a player using two fighters can't meet with 7 distinct opponents unless Ravi is among them.

  The schema comment says "you never face your own", which is true only for a player who uses one fighter.
- **Actual:** The 7th match returns `["ravi"]` with `winsOverRavi: "0"`. The DB test (`db/unlocks.test.ts:164`) covers only a player who uses one fighter. The implementation counts any 7 distinct opponents, which matches neither reading in every case. A player who beats Ravi plus 6 others, while never beating some non-Ravi fighter, also unlocks.
- **Evidence:** `r2/c7-ravi.cjs` (output above, in the run log of this session; rerunnable)
- **Recommended fix:** The owner picks the reading. Align the rule, the locked-card text and a test for a player who uses several fighters.

### QA-10: [Process] No coverage tool, so a coverage figure can't be reported
- **Type:** pre-existing defect (against the QA role card's standard, "the full automated suite, plus coverage")
- **Severity:** Low
- **Route to:** Repo Admin
- **Stage of origin:** 1 Design
- **Where:** `package.json` (no `@vitest/coverage-v8` or other provider; `ls node_modules/@vitest/` → `mocker spy`)
- **Steps or proof:** `npx vitest run --coverage` would need a provider that isn't installed. I may not install into the shared `node_modules`.
- **Expected:** A coverage figure per round, with untested AC paths treated as gaps.
- **Actual:** No figure is available. The AC table above is the manual substitute.
- **Evidence:** the command above
- **Recommended fix:** Add a coverage provider as a dev dependency (licence check, owner approval), plus an `npm run coverage` script.

### QA-11: [Passwords] A password of eight spaces is accepted
- **Type:** enhancement
- **Severity:** none
- **Route to:** Security
- **Stage of origin:** 1 Design
- **Where:** `src/lib/auth.ts` (`changePassword` and `signUp` check only the length); `supabase/config.jsonc` (`password_requirements: ""`)
- **Steps or proof:** On the account page, set the new password to 8 spaces, typed twice.
- **Expected:** Not required by SPEC or the PR, and it matches sign-up. Security may still want to reject passwords that are only whitespace.
- **Actual:** "Password changed."
- **Evidence:** `r2/c4.log` (`"label": "8 spaces" … "status": "Password changed."`)
- **Recommended fix:** If Security agrees, reject passwords that are only whitespace at sign-up and on change, or set Supabase's `password_requirements`.

## What held up
- **The milestone's check.** Every starter's fresh account owns only its starter. Each condition fires on exactly the match that meets it, with `[]` asserted for every match before (`npm run test:db`: 38 passed). The other seven fighters are locked in select after sign-up (`e2e/accounts.spec.ts:53`, in the passing full run).
- **No flakes.** `e2e/progression.spec.ts` passed 16/16 three times in a row (41.0 s, 42.4 s, 39.7 s; `r2/e2e-prog-x3.log`). The PR's counts check out: 714 unit, 38 DB, and 91 e2e with 3 skipped by project.
- **The account page with no matches:** "No ranked matches yet.", win rate "–", "1 of 8 unlocked", every locked card with its condition and "0 of N" (`r2/c1.log`, `empty`).
- **With forfeits:** "Loss 2–0 (forfeit)" and "Loss 0–0 (forfeit)", forfeits counted as losses (1W 2L → 33%), streaks right (current 0, best 1) (`r2/c1.log`, `forfeit`).
- **A guest at `/account`** goes to the title at `/`, with no console errors (`r2/c1.log`, `guest`).
- **The longest handle** fits the title bar at 360 and the desktop heading. "Type X to confirm" wraps cleanly (`r2/c1.log`). There is no horizontal scroll at 360 or 412, and every visible control is at least 44 px tall (`r2/c6.log`).
- **The unlock cards at 360×740:** the card fits (top 175, bottom 565 of 740), the name is on one line, and tapping Continue three times clears them (`r2/c5.log`, `c`). Each ranked card plays from its first beat (`r2/c9-clean.log`).
- **Handle form** (`r2/c4.log`):
  - Taken, even in another case: "That handle is taken. Try another."
  - Blocked (`Sh1t_Lord`): "That handle isn't allowed."
  - Too short, a space inside, `Crème_22`, a zero-width space, whitespace only and SQL characters: the format message, with no request sent.
  - 17 characters: cut to 16 by `maxLength`.
  - Leading and trailing spaces are trimmed, and a change of case only is allowed.
  - `aria-invalid` is set on an error.
- **Password form** (`r2/c4b.log`): a missing current password gets "Enter your current password." (400), a wrong one "That isn't your current password." (400), the same one "That's your password already." (422), 7 characters the length message with no request, and a mismatch "The new passwords don't match." `require_current_password` is enforced. An email-link session can change the password without the current one (`r2/c8.log`).
- **Double submits:** a double-click on Save handle, Enter twice, a double-click on Change password, and a double-click on Delete each send exactly one request (`r2/c4.log`, `r2/c4b.log`). Delete took one sign-in and one `delete_account` (204), then went to the title with "Your account has been deleted." and `auth.users` count 0.
- **Network failure on the page's own reads:** an alert, then Try again loads the matches (`r2/c3.log`, `a`).
- **Delete confirmation mismatches:** a lowercase handle, a trailing space or an empty password keep the button disabled (`e2e/progression.spec.ts:345`). A wrong password deletes nothing.
- **Win rate in the normal range:** 2W 1L → 67%, 2W 10L → 17% (`r2/c2.log`; e2e).
- **The 200-match account** loads with no visible delay, and the page lists only the newest 10.
- **Tests that are meaningful:** the DB unlock tests assert the exact unlocks after every match. The ranked e2e test wins a real match by reading the sealed throw, and checks `inert`, the order, the counts and the focus. The account e2e test checks exact numbers from a seeded record. Every e2e test asserts the exact list of console errors.

## Improvements needed
| ID | Title | Type | Severity | Route to | Effort (S/M/L) |
| --- | --- | --- | --- | --- | --- |
| QA-1 | A failed load of the account page's code blanks the whole game | defect | Medium | Developer | M |
| QA-2 | Four behaviours break with no failing test (later unlock cards, Try again, taken handle, same password); email-link password change, short password and format message untested | defect | Medium | Developer | M |
| QA-3 | Win rate shows 100% with a loss and 0% with a win | defect | Low | Developer | S |
| QA-4 | Failure messages show "TypeError: Failed to fetch" | defect | Low | Developer | S |
| QA-5 | `/account` profile error offers only Back, no Try again | defect | Low | Developer | S |
| QA-6 | Reload or Back during the unlock cards loses the unseen cards | defect | Low | Developer | M |
| QA-7 | A 15–16 character handle breaks mid-handle in the heading on phones | defect | Low | Designer | S |
| QA-8 | Delete form asks for a stale handle after a rename elsewhere, then refuses it | defect | Low | Developer | S |
| QA-9 | "Beat every other fighter" is ambiguous; Ravi unlocks with no win over Ravi | pre-existing defect | Low | Developer | S |
| QA-10 | No coverage tool; no coverage figure | pre-existing defect | Low | Repo Admin | S |
| QA-11 | A password of only spaces is accepted | enhancement | none | Security | S |
