# WI-002: Milestone 8 team-review fixes

**Status:** Gate 1 passed (scope from the owner's request, decisions listed below) · **Branch:** `claude/m8-team-fixes` · **Base:** `claude/magical-cray-9vhzvv` (PR 9, WI-001), stacked

## Problem
PR 9 (milestone 8: progression and the account page) was reviewed by the whole shop and denied
(`.shop/work/WI-001-m8-team-review/review-1.md`: 5 of 8 Gate 4 items failed). The seven role
reports found one High security defect, a red CI run, and a set of behaviour, accessibility,
data and process defects. This work item fixes them, so PR 9 can be resubmitted and merged.

## Users
- Players: the account page, the unlock cards and fighter select must be safe, correct and usable.
- Contributors: CI that matches local runs, secret scanning, contribution docs.
- The owner: a PR that passes review, and a record of what was decided.

## Scope
- In: every defect in the seven reports (deduplicated below), each fixed with a regression test,
  or closed as not a defect with the reporting role's agreement; the cheap enhancements the
  reports suggest, since the owner asked for the improvements to be addressed.
- Out (backlog, `.shop/backlog.md`): enhancements that are large, change shared rules or need an
  owner decision. Repository settings (branch protection, private vulnerability reporting), which
  only the owner can approve.

## Findings, deduplicated, by sprint

Sprints are commit groups on this branch, in this order. Each ends with its checks green.

| Sprint | Findings | Theme |
| --- | --- | --- |
| 1. Stop the line | RA-1 = DEV-1, RA-2 | CI e2e runs the tests on the runner with the browser in Playwright's image (`scripts/e2e-ci.sh`); the key helper says why it failed |
| 2. Shop bootstrap | RA-5, RA-7, RA-9, RA-11, RA-12, QA-10, the README's Node version | CHANGELOG, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, PR and issue templates, gitleaks in CI and pre-commit, ASSETS.md and the font licence in the build, a coverage script |
| 3. Security and data | SEC-1, SEC-2, SEC-3, SEC-4 = R3 (+ Q6), SEC-5 = DB-10, DB-1 … DB-8, DEV-10, QA-9, QA-11, R4 | Server-checked proof for deletion, confirmations on locally, handle cool-down and hold, security headers and host config, Auth leftovers deleted, one lock order, rollbacks and a recovery runbook, test accounts that can't collide |
| 4. Client behaviour | DEV-2 = part of UX-18, DEV-3 = QA-1, DEV-4, DEV-5, DEV-6, DEV-7, DEV-8 = UX-7 = QA-4, DEV-9, DEV-11, QA-2, QA-3, QA-5 = UX-8, QA-6, QA-8, UX-1, UX-5, UX-9, UX-12, UX-16 | One press does one thing on the unlock card; an error boundary; history can't drop a match; fresh figures; plain error messages; focus kept; tests for every mapping |
| 5. Look and copy | UX-2, UX-3, UX-4, UX-6 = QA-7, UX-10, UX-11, UX-13, UX-14, UX-15, UX-17, UX-19, ART-1, ART-2, ART-3, ART-6, ART-7, ART-8 (ART-4 = UX-4, ART-5 = UX-13, ART-9 = RA-12 fixed in sprint 2; ART-10 is BL-7) | Contrast, weights, overflow, sizes, tokens, one term per concept |
| 6. Process | RA-3, RA-4, RA-6, Q5 | Independent retests and sign-offs, `pr.md` with real evidence, review dispositions corrected (no Plan or Accept), Conventional Commits |

## Critical-to-quality requirements (CTQs)
| CTQ | Measure | Target |
| --- | --- | --- |
| CI equals local | `npm run e2e:ci` locally and the CI `e2e` job | Both green on the head commit |
| No open finding | Open items across the seven reports | 0 |
| Regression tests | Fixed defects with a test that fails without the fix | 100% |
| No secrets | gitleaks over the whole history | 0 leaks |
| Flake-free | New or changed browser tests, 3 runs in a row | 3 of 3 green |

## Acceptance criteria
- AC-1: Given the PR head, when CI runs, then `check`, `secrets` and `e2e` pass, and `e2e` runs the stack-dependent tests (RA-1).
- AC-2: Given a session of any age left open in a browser, when someone uses it to delete the account, then the server refuses unless a code sent to the account's inbox was entered within the last 10 minutes (SEC-1).
- AC-3: Given a session more than a day old, when it tries to set a password without the current one, then Supabase Auth refuses until the player signs in again (SEC-1).
- AC-4: Given the local stack, when an open session asks to move the email and only the new inbox confirms, then the email doesn't move (SEC-2).
- AC-5: Given a player who changed their handle, when they change it again within the cool-down, then the server answers `too_soon`; and a handle given up is held for anyone else for the hold period (SEC-3).
- AC-6: Given any page the game serves (dev, preview, the host configs), then it carries `frame-ancestors 'none'`, `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff`, and `/account` is served `index.html` (SEC-4, Q6).
- AC-7: Given a deleted account, then no row anywhere in the database names its id or email, Auth's audit log and flow state included (DB-1).
- AC-8: Given a deciding throw and a deletion at once, then both finish without a deadlock (DB-3, DB-5).
- AC-9: Given each migration of milestone 8, then its rollback runs, and forward, back and forward again leave the same schema (DB-2).
- AC-10: Given a double click, a double tap or mashed keys on an unlock card, then each card is seen and the result screen isn't pressed through (DEV-2, UX-18).
- AC-11: Given the account page's code or data fails to load, then the player gets a plain message with Try again and Back, and the rest of the game still works (DEV-3, QA-1, QA-5, DEV-8).
- AC-12: Given a ranked match in progress, when the browser's Forward or Back is used, then the match stays, or Resume is offered at once (DEV-4).
- AC-13: Given a match recorded since sign-in, when the account page or select opens, then every figure agrees with the database (DEV-5).
- AC-14: Given any account form's submit, when the server answers, then focus is on a visible control or the message, and the field at fault is marked (UX-1, UX-9, UX-16).
- AC-15: Each remaining finding is closed as fixed with its named regression test, or as not a defect with the reporting role's agreement, in the report it came from.

## Impact
- Data: a new migration for the changes to milestone 7's functions (lock order) and the handle hold; milestone 8's own migration, which hasn't reached `main` or any hosted project, is corrected in place. Rollbacks in `supabase/rollbacks/`.
- Design: the delete form asks for an emailed code instead of the password; small changes to the card, the account page and select (sprint 5).
- Security: deletion proof moves to the server; local Auth settings match the hosted ones; new response headers.

## Work item sequence
WI-001 (PR 9) ← WI-002 (this, PR 10, into PR 9's branch). Once PR 10 merges, PR 9 is resubmitted as revision 2.

## Assumptions for the owner to confirm
- Stacked PR into PR 9's branch, and shop bootstrap as its own sprint: confirmed by the owner.
- Cheap enhancements from the reports are done here; large ones go to the backlog.
- Deleting an account takes a code emailed to the account's address (inbox proof) instead of the password, because a password can be reset from a session left open within a day of an email-link sign-in (SEC-1).
- QA-9: "beat every other fighter" stays as built in milestone 7: seven different opponents beaten. That is everyone else for a player of one fighter. A multi-fighter player can count a different seven. Documented and tested, not changed.
- Handle cool-down 24 hours, freed handles held 30 days (SEC-3).
- The repository's code-of-conduct and security contact routes go through an issue that asks for a private contact until the owner names an address.
- Not done without the owner: branch protection on `main` (RA-10), GitHub private vulnerability reporting, a formatter and linter (RA-8, backlog: it would rewrite 52 files).
