# Changelog

Notable changes to Rock Paper Scissors Throwdown. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The game has no releases yet, so everything is under
Unreleased, a milestone at a time. Milestones 1 to 7 came before this file: their reviews are in
[docs/reviews](docs/reviews).

## [Unreleased]

### Added
- Milestone 8, progression: unlocks worked out on the server after each match, locked fighters in select with
  their condition and progress, and a NEW CHALLENGER card for each fighter a match unlocks.
- Milestone 8, the account page at `/account`: record, roster, a record for each fighter, recent matches, and
  settings to change the handle or password, sign out, or delete the account.
- `docs/database.md`, the database runbook: changes, rollbacks, backups, restores, and what deletion can't undo.
- A rollback for every migration, checked forward, back and forward again (`npm run test:rollback`), and a restore
  drill (`npm run test:restore`). CI runs both.
- Host configs for Vercel (`vercel.json`) and Netlify (`public/_headers`, `public/_redirects`).
- Secret scanning with gitleaks in CI and in an optional pre-commit hook (`npm run secrets`, `npm run hooks`).
- A coverage figure for the unit tests (`npm run coverage`).
- CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, ASSETS, and templates for pull requests and issues.
- A **Sign up to earn fighters** button under the cards in select, for guests.

### Changed
- Deleting an account takes a 6-digit code sent to the account's email, as well as the typed handle.
- A handle can be changed once a day. The old one is held for its owner for 30 days, and a deleted account's
  handle for nobody.
- Changing the password asks a session older than a day to sign in again first, and the owner is emailed about
  every change.
- The local stack's Auth settings match a hosted project's: email confirmations on.
- Cards a reload interrupted replay over the title. The result screen lists what a match unlocked.
- Every failure on the account page and sign-in reads as a sentence, and focus goes to the field at fault.
- One word for a 3–0 win everywhere: "perfect". Mei Lin's condition reads "Win a perfect match (no round lost)",
  and the account page counts "Perfect wins". Recent matches name the CPU, as the result screen does.
- The pixel font is set only in its documented steps and at weight 400 on the card, select, the account page, the
  result and the title, so it no longer blurs or smears. The text under a locked fighter and the delete warning are
  larger.
- Every stage box (select, the starter pick, the NEW CHALLENGER card, the result and the account page) draws its
  stage and fighter at a whole number of screen pixels per pixel, never under 1×, and crops the stage on a narrow
  screen instead of shrinking it. The fighter's pixel is now the stage's pixel. Before, a phone dropped pixels from
  the fighters in select, and the stages' dithers smeared.
- CI runs the end-to-end tests on the runner, with only the browser in Playwright's image (`npm run e2e:ci` does
  the same locally). Node 22.18 or later is required.

### Fixed
- A double click or tap on the NEW CHALLENGER card could skip a card, or press the result screen's button behind
  it.
- A failed load of the account page's code blanked the whole game. It now offers Try again.
- Browser Forward or Back during a match could drop it.
- The account page and select could show figures from before an expired match.
- Win rate could show 100% with a loss, or 0% with a win.
- A failed sign-out was reported as a success.
- A match's deciding throw and the account's deletion at the same moment could deadlock. Both now lock the
  profile first.
- The built game now ships the pixel font's licence, as the licence requires.
- The NEW CHALLENGER banner was under 4.5:1 contrast on phones.
- The card's stage slid across its frame, and a scrollbar flashed as each card opened.
- The card's name print showed a sliver of the next letter.
- A long handle broke mid-word in the account page's heading.
- The account page scrolled sideways on a 320 px screen.
- The NEW CHALLENGER card's walk-on, stage slide and banner stamp drew their pixel art between pixels, so each
  frame blurred. The fighter and the stage now move in whole pixels, and the banner is stamped at 3×, 2× and its
  own size with no half-faded frames.
- Locked fighters' black silhouettes nearly vanished on the darker stages (Ji-woo on Neon District, Mei Lin in
  the Harbour Loft). They now have a one-pixel grey rim, drawn as pixels.
- `npm run screenshots` stopped at sign-up, which now waits for the email to be confirmed. It follows the
  confirmation link from the stack's test mail server.
- With motion on, a fighter's lead arm blurred at every frame of the idle breath. The arm is now drawn twice, a
  pixel apart, and the two swap as the body's breath frames do.

### Security
- Deletion requires proof of the account's inbox, checked by the server.
- Deletion also removes Supabase Auth's flow-state and audit-log rows for the account.
- Every page is served with headers that stop other sites framing it.
- `fighter_records` filters on the caller itself, not only through row-level security.
