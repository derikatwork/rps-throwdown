# WI-002 design: milestone 8 team-review fixes

Gate 2 inputs for the fixes in `intake.md`. Each section names the findings it answers. Exploit detail stays in
`.shop/private/`; this file gives the shape of each fix only.

## User flows

### Deleting the account (SEC-1, QA-8, UX-9)
1. Account page, Delete account. The form shows what is deleted, a **Send code** button and the confirm field.
2. **Send code** emails a 6-digit code to the account's address (`signInWithOtp`, `shouldCreateUser: false`). The
   button reads "Send a new code" afterwards. A second send inside the rate limit gets a sentence, not an error.
3. The player types the code and their handle, then **Delete account**.
4. The page checks the code (`verifyOtp`, type `email`), which signs this browser in afresh from the inbox, then
   calls `delete_account`. The server deletes only for a session whose inbox sign-in is under 10 minutes old.
5. If the handle changed elsewhere since the page opened, the page re-reads the profile and asks for the handle
   shown now. The checked code still counts for 10 minutes, so the player doesn't need another.
6. Deleted: back to the title with "Your account has been deleted."

### Changing the password (SEC-1, DEV-7, QA-11)
Unchanged form. Supabase Auth now asks for the current password, or for a fresh sign-in on a session more than a day
old (`secure_password_change`). The page names each refusal: too short, only spaces, the same password, too common,
wrong current password, or "sign out and sign in again".

### History and the account page (DEV-4)
`/account` is entered from the title only. Back or Forward to `/account` from any other screen puts the address back
and leaves the screen as it was. Leaving the arena any way but finishing the match looks for the live match again, so
Resume shows on the title.

### Unlock cards (DEV-2, UX-5, UX-18, QA-6)
- A press finishes the card's beats. Continue then ignores presses for 400 ms, so a double press can't close it unseen.
- Tab finishes the card and focuses Continue. Lone modifiers, F-keys and keys with Ctrl, Alt or Meta are left alone.
- After the last card the result screen stays inert for 400 ms, then shows "Unlocked: <names>".
- Cards not yet closed are kept per player in `localStorage` and replay on the title after a reload or a lost tab.

## Wireframes (states)
- **Account page:** loading ("Loading…" in each section), error (alert sentence plus **Try again**, which stays
  mounted and reads "Trying…" while busy, then focus moves to the Fighter records heading), success, empty
  ("No ranked matches yet." plus a **Play ranked** button, UX-19).
- **Account page code fails to load** (DEV-3): an error boundary shows "Couldn't load your account page." with
  **Try again** (reloads the page, since `lazy()` keeps the failed import) and **Back** (the title).
- **`/account` while the profile can't load** (QA-5): the alert plus **Try again** and **Back**.

## Screen text
| Where | State | Text |
| --- | --- | --- |
| Any request | No answer | "<What didn't happen>. Check your connection, then try again." |
| Any request | Server error | "<What didn't happen>. Something went wrong on our side: try again in a moment." |
| Sign out | Failed | "Couldn't sign you out. Check your connection, then try again." (title notice) |
| Delete | Code sent | "We sent a 6-digit code to <email>. It works for an hour." |
| Delete | Send again too soon | "A code was sent a moment ago. Wait a minute, then send another." |
| Delete | No code | "Enter the 6-digit code from the email." |
| Delete | Wrong or old code | "That code isn't right, or it has expired. Check the newest email, or send a new code." |
| Delete | Handle typed off by case or spaces | "Capitals and spaces must match: type <handle>." (live hint) |
| Delete | Handle changed elsewhere | "Your handle changed since this page opened. Type the handle shown now to confirm." |
| Delete | Proof older than 10 minutes | "That code has expired. Send a new one." |
| Handle | Changed within a day | "You changed your handle less than 24 hours ago. Try again later." |
| Password | Only spaces | "A password can't be only spaces." |
| Password | Session over a day old | "You signed in more than a day ago. Sign out and sign in again, then change your password." |
| Account page | Chunk failed | "Couldn't load your account page." |

The raw error goes to the console only (DEV-8).

## Text-handling rules
- Handles: trimmed before the length check, so `maxLength` is dropped from the field and the 16-character rule is
  checked on the trimmed value (UX-12). Uniqueness stays case-insensitive at the server (unchanged).
- The delete confirmation is compared exactly with the handle, as the server does; the page explains a case or space
  difference rather than accepting it.
- The code: spaces removed, then exactly 6 digits.

## Design tokens (sprint 5)
- New in `tokens.css` (UX-13, ART-5): `--danger-light` (the red button's bevel highlight), `--danger-hover` and
  `--danger-hover-light` (under the pointer), and `--scrim` (`--black` at 88%, behind the card). `--danger` and
  `--danger-shade` were there already. `src/styles/tokens.test.ts` fails on any colour written out in `screens.css` or
  `arcade.css`.
- The banner is `--signal-light` on `--danger-shade`, 5.46:1 (UX-2).
- The pixel font only at 8, 10, 12, 16 and 20 px, or a multiple of 8 from 24, and weight 400 only (ART-2, UX-3, UX-15).
  Where a size follows its column, it is `round(down, …, 8px)` between two steps, with a plain step before it for
  browsers without `round()`. The e2e helper `offGridType` checks every element on the card, select and the account
  page. Sizes:

  | Text | Phone | From 700×520 |
  | --- | --- | --- |
  | Banner | 16, 24 or 32 px: the largest at which 15 em fit the stage | same rule |
  | Fighter's name on the card | 12 to 32 px: the largest at which 17 em (the longest name) fit the column | same rule |
  | Martial art, note on the card | 10 px | 12 px (art), 10 px (note) |
  | Handle on the account page | 16 to 32 px: the largest at which the handle fits its column | same rule |
  | Section titles | 16 px | 24 px |
  | Stat values | 24 px | 32 px |
  | Lock condition, progress, note | 10 px | 12 px |
  | Name on a fighter card | 12 px | 16 px |
  | Delete warning | 10 px, `--bone` (its own class, not a hint) | 10 px |

## The pixel grid (sprint 5b)
- **Stage boxes (ART-7).** `--sb-s = max(1px, round(100cqi / aspect / 162, 1px))`: whole px per stage pixel, at
  least 1. The stage is 320×180 and the sprite 62×90 at that scale; the window is the box's width and height up to
  the stage's size, and crops the stage, centred, with the fighter's feet kept in view. The card's, the starter's
  and select's boxes are 4:3 or 16:10 by layout; the frame is a modifier (`stage-box--framed`).
- **Card motion (ART-1).** The slide and walk animate `left` from a base `left: 0`, in `steps(6)` and `steps(8)`:
  painted, not composited, so each frame lands on whole pixels. The banner's stamp is three font sizes, 3×, 2× and
  1× its step, in `steps(1)`, with no part-opacity frames.
- **Breath (ART-8).** Two copies of the arm, the second translated one sprite pixel down by an SVG attribute,
  swapped with the body's frames by `visibility`.
- **Locked silhouettes (ART-6, sprint 5c).** Black with a 1-sprite-pixel rim, `#8c84a5` (5.96:1 on black, 15-bit),
  generated from the body and arm masks (8-neighbour dilation less the shape), per arm frame and breath copy.
  Enclosed gaps of up to 4 pixels (seams) are filled black; bigger ones (Mei Lin's: 14 and 8) are rimmed. The
  rig's `filter: brightness(0)` is off for pixel sprites. `roster.test.ts`: ≥ 95% of each outline's sides at 3:1 on
  the fighter's own stage, as drawn in a stage box; without the rim all eight fail (Ji-woo 0.5%, Mei Lin 0.3%).
- **Checks.** `e2e/pixels.ts` hides the stage behind pure green and counts colours that aren't the sprite's:
  every frame of the card's motion for all 8 fighters at 1280×900 and two each at 390×844 and 320×568; every stage
  box on select, the result, the starter pick and the account page at three or four sizes; the arena's breath at
  1280×720, where its scale is fractional (2.947). Each was shown to fail with the old CSS.

## Copy table (UX-14)
| Concept | Words | Where |
| --- | --- | --- |
| A 3–0 win | "perfect": lock "Win a perfect match (no round lost)" (or "Win 2 perfect matches (no round lost)"); progress "1 of 3 perfect wins"; record "Perfect wins"; fighter records column "Perfect wins"; recent-match tag "Perfect"; result badge "PERFECT" | select, account, result |
| Who you played | "{your fighter} vs {theirs} (CPU · {handle})" | result, recent matches |
| A fighter's name on a card | uppercase, as select has always shown it | select, account roster, NEW CHALLENGER |
| A figure with nothing to count | a dash on screen, read as "No matches yet" | win rate |
| The way to an account from select | locked cards say "Sign up to earn"; one **Sign up to earn fighters** button under the grid (UX-17) | select, guests only |

## Architecture and API
- `src/lib/errors.ts`: `AccountError`, `requestFailed()` and `isNetworkFailure()`. Every lib function throws an
  `AccountError` with a player sentence, and logs the detail.
- `src/lib/account.ts`: `sendDeletionCode()`, `confirmDeletionCode()` and `deleteAccount()`; `HandleChanged`.
- `src/lib/auth.ts`: `passwordProblem()`, `passwordRefusal()`, `authMessage()`; `signOut()` throws on failure.
- `src/fx/skip.ts`: one rule for which keys skip a beat, shared by the finishers and the card.
- `src/lib/unseen.ts`: the unseen-card queue in `localStorage`, keyed by user id.
- `src/App.tsx`: an error boundary around the lazy account page; the history guard; reload after an expired match.

## New dependencies
| Package | Need | Maintenance | Licence |
| --- | --- | --- | --- |
| `@vitest/coverage-v8` 5.1.2 (dev) | A coverage figure for Gate 3 (QA-10) | Vitest's own, released with it | MIT |
| gitleaks 8.30.1 (CI and hook, not in `package.json`) | Secret scanning (RA-9) | Active, weekly releases | MIT |

## Data model
- `private.handle_changes (user_id uuid primary key references auth.users on delete cascade, changed_at timestamptz)`:
  the last rename, written by `change_handle` only (SEC-3).
- `private.released_handles (handle_key text primary key, user_id uuid, released_at timestamptz)`: a freed handle,
  refused to anyone but its last owner for 30 days. Not cascaded: the hold outlives a deleted account. Index on
  `released_at` for the sweep.
- `public.fighter_records` filters on `user_id = (select auth.uid())` itself (SEC-5, DB-10).
- A covering index for the per-fighter record (DB-7).
- `change_handle` also updates the handle in `auth.users.raw_user_meta_data` (DB-8).
- `delete_account` locks the profile row first (`for update`), deletes Auth's `flow_state` and `audit_log_entries`
  rows for the user (DB-1), and accepts only an inbox sign-in from the last 10 minutes.
- `play_throw` and `play_live` lock the profile row before the match row (DB-3, DB-5): new migration, since that code
  is on `main`.

## Migration and rollback plan
- Milestone 8's migration (`20261217000200_account.sql`) is on PR 9's branch only, never on `main` or a hosted project,
  so it is corrected in place.
- Milestone 7's functions change in a new migration.
- Each milestone 8 migration gets a rollback in `supabase/rollbacks/` with the same name. Tested forward, back and
  forward with a schema dump compared (DB-2).
- A recovery runbook in `docs/database.md`: backups, point-in-time restore, and what deletion can't undo (DB-6).

## Threat model summary
Four defects (High 1, Medium 1, Low 2) and one hardening item. Fixes: inbox proof checked at the server for deletion;
local Auth settings that match the hosted ones (confirmations on, secure password change); a rename cool-down and a
handle hold; framing and sniffing headers on every served page; the view filters on the caller. Residual: a session
left open within a day of an email-link sign-in can still set a new password, which the owner can undo from their
inbox; it can no longer delete the account. Details: `.shop/private/redteam-WI-001-1.md`.

## Test plan
| AC | Test |
| --- | --- |
| AC-1 | CI run on the PR head; `src/ci.test.ts` |
| AC-2 | `db/account.test.ts`: password-only and stale sessions refused, fresh code session accepted; e2e deletion by code |
| AC-3 | `db/account.test.ts`: password change on an aged session refused without reauthentication |
| AC-4 | `db/account.test.ts`: one confirmation leaves the email |
| AC-5 | `db/account.test.ts`: `too_soon`, the hold, the last owner's way back |
| AC-6 | `src/headers.test.ts` (host configs agree with the shared constant); e2e response headers and `/account` |
| AC-7 | `db/account.test.ts`: no row names the id or email, Auth tables included |
| AC-8 | `db/locks.test.ts`: a deciding throw and a deletion at once, no deadlock |
| AC-9 | `scripts/rollback-check.sh`: forward, back, forward; schema dumps equal |
| AC-10 | `e2e/progression.spec.ts`: double click, double tap, mashed keys; later cards open at the stage beat |
| AC-11 | e2e: chunk aborted, data aborted then Try again, `/account` with the profile failing |
| AC-12 | e2e: Forward mid-match keeps the arena; Resume on the title |
| AC-13 | e2e: an expired match shows on the account page and in select |
| AC-14 | e2e: focus after each form's answer; `aria-invalid` on the field at fault |
| AC-15 | Each report's retest table |

Unit tests with stub backends cover every message mapping in `account.ts` and `auth.ts` (DEV-6).

## Assets
No new third-party assets. ASSETS.md records the font and the documentation images (ART-9).

## Assumptions for the owner to confirm
As in `intake.md`.
