# Milestone 8 review: QA and red team

**Scope:** milestone 8: unlock evaluation and its tests, the NEW CHALLENGER card, locked fighters in select with their conditions and progress, and the account page at `/account`, with its record, roster, per-fighter table, recent matches and account controls (change handle, change password, sign out, delete account).
**Date:** Dec 17, 2026
**Method:**
- Code read against SPEC.md (Progression, The unlock moment, Locked characters in select, Account page) and the milestone's check: "a fresh account owns exactly one fighter, and each of the seven unlock conditions fires when its condition is met and not before."
- Unit tests for the condition and progress text, the card's timeline and markup, and the account page's reading of rows from the database.
- Database tests (`npm run test:db`) against a local Supabase stack. For each unlock condition, a fresh account plays the matches leading up to it, recorded as the play function records them. The account functions are called as the player, as another player and with no session.
- Playwright end-to-end tests against the production build, with its Content-Security-Policy, on a desktop and a phone (Pixel 7). The card is tested in the rig lab. A real ranked match is won against the stack and unlocks three fighters. The account page is tested with a seeded record, then each of its controls.
- Attacks with a real session from outside the browser: the account functions against another account, a deletion from a session that signed in long ago and from the same session refreshed, and a password change with no current password and with the wrong one.
- The card measured at 360 × 740, 844 × 390, 667 × 375 and 1280 × 800. Screenshots of ranked select, the card and the account page.
- Each new test that guards a fix was run against broken code first, to check that it fails. So were the unlock tests, against six broken unlock rules.

Each finding was first marked **Fix**, **Plan** or **Accept**, as in the earlier reviews. The team review that followed (below) adopted the shop's rule: a finding closes only as **fixed and retested**, or as **not a defect**, with evidence. The summary gives where each finding ended. The detail keeps the first reasoning, and its heading gives the outcome.

**What held up:**
- **"A fresh account owns exactly one fighter."** For each of the three starters, a database test checks that a new account owns its starter and nothing else, with a blank record. End to end, ranked select then shows the other seven as locked silhouettes.
- **"Each of the seven unlock conditions fires when its condition is met and not before."** `db/unlocks.test.ts` checks, match by match, exactly which fighters each recorded match unlocks: nothing until the match that meets a condition, then that fighter. The unchosen starters are tested at 2, 3 and 4 wins. Ana is tested at 5 wins, and Mei Lin at the first perfect win. Dmitri is tested at 3 wins in a row, after a run that a loss and a forfeit each broke. Tetsuya is tested at 5 finishers, and Ravi at a win over each of the other seven, with repeat wins counting once. No fighter unlocks twice. The rules were then broken one at a time in the database, in both directions:
  - Ana at 4 wins;
  - Rei at 3 wins;
  - Mei Lin at 2 perfect wins;
  - Dmitri at 4 in a row;
  - Tetsuya at 4 finishers;
  - Ravi after 6 of the 7.

  Each change failed the test for that fighter (and, where it showed up there, the tests for other fighters). With the rules put back, all 10 tests pass. `src/game/roster.test.ts` already fails if the conditions shown in the game and the server's rules disagree.
- **"Players should always know what they are chasing."** Every locked card in select prints its condition, and a count where there is one. The end-to-end test seeds two wins, then checks for "2 of 3 wins" under Nok and "2 of 3 in a row" under Dmitri. A guest sees "Sign up to earn" instead, since a guest's matches aren't saved.
- **The unlock moment.** A ranked 3–0 win against the real stack returns Nok, Mei Lin and Dmitri. The result screen holds, out of reach of the keyboard and screen readers (`inert`), while a card plays for each in turn, "Unlocked 1 of 3" and so on. Focus lands on **Victory** only after the last card. All three are then playable in select. In the lab, the beats run in order, and a key or tap during them finishes the card without dismissing it. With reduced motion, the card opens finished with no animation running. With the card's first focus moved to Continue, the beats test fails on both projects.
- **The account page shows the player's own numbers.** The end-to-end test records 12 matches for a new account, then checks the page against them: the seven figures of the record, "3 of 8 unlocked" with Ana's "2 of 5 wins", and each unlocked fighter's played, won and perfect counts. It also checks that the 10 newest matches are listed, newest first, with the one PERFECT tag. The page has its own address: reload, Back and Forward all work. The `fighter_records` view runs with the reader's own rights, so it counts only their matches. A database test checks this with a second account's matches in the table.
- **Account deletion removes everything.** A database test deletes an account that has matches, unlocks, stats and a live match. Afterwards every row for it is gone: `auth.users`, its sessions, refresh tokens and identities, its profile, unlocks, matches, stats and live match. Its refresh token and its password no longer work, the play function refuses its token, and its handle is free again. The end-to-end test does the same from the page and checks that the browser holds no session afterwards.
- **The account functions reach only the caller's own account.** `change_handle()` and `delete_account()` take no account id: they act on the session's own user. Typing another player's handle into the delete confirmation is refused as a mismatch and leaves that account whole. Both functions refuse a caller with no session.
- **Supply chain.** No new dependencies. `npm audit` reports 0 vulnerabilities.

## Summary

| # | Finding | Area | Severity | First mark | Closed as |
|---|---|---|---|---|---|
| Q1 | The handle to type was shown in capitals, but the confirmation is case-sensitive | QA: functional | Low | Fix | Fixed |
| Q2 | The card's name wrapped on a small phone, and the card overflowed a short landscape screen | QA: layout | Low | Fix | Fixed |
| Q3 | A visitor who opened `/account` without an account waited on "Loading" for ever | QA: functional | Low | Fix | Fixed |
| Q4 | The bundle passed the 760 kB warning | QA: performance | Info | Fix | Fixed |
| Q5 | Deleting an account logs a 403 in the console | QA: hygiene | Info | Accept | Not a defect |
| Q6 | A static host must serve the game at `/account` | QA: deployment | Info | Plan for milestone 9 | Fixed in PR 10 |
| R1 | Anyone at a signed-in browser could delete the account for good | Red team: account destruction | Medium | Fix | Fixed, then replaced in PR 10 |
| R2 | Anyone at a signed-in browser could change the password without knowing it | Red team: account takeover | Low | Fix | Fixed, then extended in PR 10 |
| R3 | Another site can frame the account page | Red team: clickjacking | Low | Plan for milestone 9 | Fixed in PR 10 |
| R4 | Deletion reads Supabase Auth's own tables, untried on a hosted project | Red team: deployment | Info | Plan for milestone 9 | Not a defect: it fails safe, as a test now shows |
| R5 | A handle someone gives up can be taken at once | Red team: impersonation | Info | Accept | Fixed in PR 10, reversed |
| R6 | A session left open can still change the handle | Red team: integrity | Info | Accept | Fixed in PR 10, narrowed |

## QA

### Q1. The handle to type was shown in capitals, but the confirmation is case-sensitive (Low, fixed)

The delete form asks the player to type their handle, and the server compares it exactly, case included: for the handle `E2e_2689`, typing `E2E_2689` is refused. But form labels are set in capitals, so the label read "TYPE E2E_2689 TO CONFIRM", and typing what it showed was refused. The account page's heading capitalised the handle the same way.

The handle in the label now has its own style that keeps its case, as does the heading. The end-to-end test reads both as the browser draws them (`innerText`, which applies CSS capitals; Playwright's text checks otherwise read the underlying text, which never changed). With the two style rules taken out, the test fails on both projects.

### Q2. The card's name wrapped on a small phone, and the card overflowed a short landscape screen (Low, fixed)

On a 360 px phone, "Ana Beatriz Vilar" broke over two lines, so the name typed out in two halves. On a phone held sideways, the stage, name, art, banner and **Continue** stacked taller than the screen, and **Continue** was below the fold.

The name's size now follows the screen's width, on one line. On a screen under 520 px tall and at least 600 px wide, the stage sits beside the words. Measured with the longest name, the name is one line and the card fits without scrolling at 360 × 740, 844 × 390, 667 × 375 and 1280 × 800, with nothing wider than the screen.

### Q3. A visitor who opened `/account` without an account waited on "Loading" for ever (Low, fixed)

The account page needs a signed-in player. A guest who opened `/account` saw "Loading your account" with no way forward except the browser's Back button. So did a guest who came back to a bookmark, someone who had just deleted their account, and anyone on a build with accounts turned off. They are now sent to the title, which offers sign-in, and the address goes back to `/`. The deletion end-to-end test opens `/account` after the account is gone. With the redirect taken out, it fails on both projects.

### Q4. The bundle passed the 760 kB warning (Info, fixed)

With the account page, the build reached 765 kB, past the 760 kB warning set in milestone 7. The account page is now loaded when it is first opened, as a 12.8 kB chunk (3.8 kB gzipped). The main bundle is 754.4 kB (205.4 kB gzipped). The Content-Security-Policy already allows the game's own scripts, and the end-to-end tests open the page under it.

### Q5. Deleting an account logs a 403 in the console (Info, not a defect)

After the account is deleted, the page signs out. Supabase's auth client still asks the server to end the session, which refuses with a 403 because the user no longer exists. The client clears the session anyway, so nothing is left behind, but the browser logs the refusal. The end-to-end test lists the console errors it expects, exactly: the wrong password it tries on purpose (400), this 403, and the deleted account's password at sign-in (400). Any other error would fail it.

It is not a defect. The request is one Supabase's auth client makes on purpose, and it is built for this answer. Signing out of this browser only, as the page does, the client clears the browser's session first, then asks the server to revoke it. It treats a 403 as already signed out, since the user may no longer exist. No script error is raised and the player sees nothing. The end-to-end test checks that the browser holds no session afterwards. Avoiding the request would mean clearing the client's storage behind its back, which would skip the sign-out event the game listens for.

### Q6. A static host must serve the game at `/account` (Info, first planned for milestone 9; fixed in PR 10)

The account page has its own address so that it can be bookmarked, reloaded and left with the browser's Back button. That needs the host to serve `index.html` for `/account`, the usual single-page-app fallback. `npm run dev` and `vite preview` already do. The README's notes for a hosted project say so, and milestone 9 sets it up with the rest of the hosting.

## Red team

### R1. Anyone at a signed-in browser could delete the account for good (Medium, fixed; replaced in PR 10)

The spec asks for "a typed confirmation". As first built, the typed handle was all `delete_account()` asked for, and the page shows the handle. So anyone at a browser left signed in could delete the account in seconds: on a shared computer, say, or with a session token copied out of it. Unlike everything else on the page, that can't be undone.

Deletion now needs proof that the person there knows the password:
- The page signs in again with the password typed into the form, then calls the function with that new session. A wrong password stops it at the sign-in, with "That isn't your password." Guesses go to Supabase's sign-in, under the same rate limits as the sign-in form.
- The server checks it too. `delete_account()` refuses, with "Sign in again, then delete your account.", unless the session signed in within the last 10 minutes. It reads that from Supabase Auth's own record of the session's sign-in, which refreshing a token doesn't change.

A database test ages a session's sign-in to 11 minutes ago and checks that deletion is refused, before and after a refresh. A fresh sign-in with the password then deletes the account. With the check taken out of the function, that test fails.

### R2. Anyone at a signed-in browser could change the password without knowing it (Low, fixed; extended in PR 10)

By default Supabase lets any signed-in session set a new password without the current one. Someone at a browser left signed in could set their own and sign in elsewhere with it. The owner could get back in with an email link and set another, but wouldn't know to.

The local stack now runs with Supabase's `require_current_password` on, and the README's notes for a hosted project list it. The change-password form asks for the current password and shows the server's answers in words: a missing or wrong current password, the same password again, or one too short. The end-to-end test tries a wrong current password and expects the server's refusal, and the exact 400 that comes with it. It has not been run with the setting off.

One exception is Supabase's own. A session that signed in with an email link can change the password without the current one, because whoever can open the link could also use it to reset the password. The form says the current password isn't needed in that case.

### R3. Another site can frame the account page (Low, first planned for milestone 9; fixed in PR 10)

A page framed invisibly by another site can be clicked through by a visitor who thinks they are clicking something else. The account page now has controls worth attacking that way. Deletion is the dangerous one, and it needs the password typed in (R1), so clicks alone can't do it. A handle change needs a handle typed.

The game's Content-Security-Policy is set in the page, where browsers ignore `frame-ancestors`. Milestone 2's review (R5) already planned `frame-ancestors 'none'` as an HTTP header in the hosting configuration at milestone 9.

### R4. Deletion reads Supabase Auth's own tables, untried on a hosted project (Info, not a defect: it fails safe)

`delete_account()` runs as the database owner. It deletes the user from `auth.users`, which removes their rows everywhere through the tables' foreign keys. It also reads `auth.sessions` and `auth.mfa_amr_claims` for R1's check. Supabase documents deleting from `auth.users` this way. The two tables it reads belong to Supabase Auth and could change in a later version. If either were removed or renamed, the function would stop with an error and delete nothing. The local stack allows all of this, and every test passes against it. No hosted project exists yet, so it is listed in the README's notes for a hosted project, to try with milestone 9's deploy.

It is not a defect, because the failure is safe. A deletion runs as one transaction, so if Auth renamed or dropped a table it relies on, nothing would be deleted. The player would be told the account wasn't deleted, and could try again once it was put right. `db/account.test.ts` checks this: it renames Auth's audit log, which deletion clears after it has already written, and finds every row still there. The local stack's Auth comes with the Supabase CLI, pinned in `package.json`, so an upgrade arrives as a pull request that runs these tests. Trying deletion on the hosted project is part of milestone 9's deploy (backlog BL-6).

### R5. A handle someone gives up can be taken at once (Info, first accepted; fixed in PR 10, reversed)

When a player changes their handle, the old one is free straight away. Someone could take it and appear on the leaderboard under a name other players knew. Holding old handles back would keep names reserved for players who may never use them again. Handles are display names here, not identities: nothing in the game trusts a handle, and the leaderboard is the only place another player sees one. The database test checks that the old handle is free.

### R6. A session left open can still change the handle (Info, first accepted; fixed in PR 10, narrowed)

Changing the handle needs only the session, like playing a ranked match. Someone at a browser left signed in could rename the account, and the leaderboard would show the new name. The owner can change it back, and the blocked-word and format rules still apply. Asking for the password on every handle change would make an undoable change as hard as deleting the account, which can't be undone.

## Earlier follow-ups

- **Milestone 7's Q5 (bundle size)** stays in hand: the main bundle is 754.4 kB, under the warning, with the account page split out (Q4).
- The hosting headers from milestone 2's R5 are fixed, with R3 above.
- The earlier reviews' other planned items are now work items in the shop's backlog (`.shop/backlog.md`), each reported to the owner:
  - milestone 7's Q6, deploying the play function to a hosted project, with R4's check (BL-6);
  - milestone 3's Q6, leaving a match partway, and its R3, pausing when the tab is hidden (BL-10);
  - milestone 4's Q6, the bundle's size (BL-11);
  - milestone 4's R3, a review of the depicted arts by people who practise them (BL-12);
  - milestone 2's Q6, running the end-to-end tests in Firefox and WebKit (BL-13), and its Q2, actions pinned to commit hashes (BL-2).

## After the team review (Dec 19, 2026)

The whole team then reviewed PR 9, one report per role, in `.shop/work/WI-001-m8-team-review/`. The security team's
report is kept private; its findings are given here by number only. The fixes, in PR 10, change some of the
decisions above:

| # | Now | Why |
| --- | --- | --- |
| R1 | **Replaced.** Deleting takes a 6-digit code sent to the account's email, then the typed handle. The server deletes only for a sign-in by email code or link in the last 10 minutes. | The password proved too little: a session signed in by email link could pass the check without it (SEC-1). |
| R2 | **Extended.** Secure password change is on, so a session older than a day signs in again first. The owner is emailed about every change. Email confirmations are on locally, as on a hosted project. | SEC-1 and SEC-2. One exception remains: an email-link session less than a day old can set a password without the current one, as Supabase allows. It can no longer delete the account. |
| R3 | **Fixed.** Every page is served with `frame-ancestors 'none'`, `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff`: by `npm run dev`, `vite preview`, `vercel.json` and `public/_headers`. | SEC-4: the account page has controls worth framing now, so it couldn't wait for milestone 9. |
| Q6 | **Fixed.** `vercel.json` and `public/_redirects` serve the game at `/account`. `src/headers.test.ts` checks both against the app's routes. | With SEC-4, the host configs exist now. |
| R5 | **Reversed.** An old handle is held for its owner for 30 days, and a deleted account's handle for nobody. | SEC-3: with a rename available at once, a handle could be handed to someone waiting for it. |
| R6 | **Narrowed.** A real handle change can be made once a day. | SEC-3. Changing only the case is still allowed any time. |
| R4 | **Not a defect.** Deletion now also clears Auth's flow-state and audit-log rows (DB-1), so it relies on more of Auth's tables. A test shows that it fails safe if one changes (R4 above). `docs/database.md` is the recovery runbook. | Trying it on the hosted project waits for milestone 9's deploy (BL-6). |
| Q5 | **Not a defect.** Unchanged (Q5 above). | The refusal is expected and handled by Supabase's client. |

"Account deletion removes everything" above still holds, now with Auth's own records of the account's sign-ins as
well. The handle is no longer free again at once: it is held for nobody for 30 days.
