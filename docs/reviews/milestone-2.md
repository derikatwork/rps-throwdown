# Milestone 2 review: QA and red team

**Scope:** [PR #2](https://github.com/derikatwork/rps-throwdown/pull/2), which covers the rig, Rei and Nok, and the rig lab. The review also covers the game code from milestone 1 that these build on, since PR #1 is now in `main`.
**Date:** Dec 14, 2026
**Method:**
- Code read against SPEC.md.
- 6,000 simulated matches for each strategy, tier and personality.
- Headless Chromium at 320, 360, 390, 844×390, 1000 and 1920 px wide, with reduced motion and forced colours emulated, and the frame rate measured at 4× CPU throttle.
- `npm audit`, a lockfile check, a secrets scan of the files and history, and an inspection of the production build.

Each finding is marked as one of:
- **Fix**: dealt with in this PR. The outcome is recorded at the end.
- **Plan**: belongs to a later milestone and is assigned to it.
- **Accept**: known and left as is, with the reason given.

## Summary

| # | Finding | Area | Severity | Action |
|---|---|---|---|---|
| R1 | After a tie, the bot is easy to read: one rule wins two thirds of matches | Red team: game integrity | **High** | Fix |
| R2 | Match results are produced in the browser, so they can be forged and unlocks earned without playing | Red team: trust boundary | **High** (milestone 7) | Plan: needs a decision |
| R3 | Bot handles use the same format as real player handles | Red team: impersonation | Medium | Plan: milestones 3 and 7 |
| R4 | A pick could be read from the page before the throw | Red team: information leak | Medium | Plan: milestone 3, with a test |
| R5 | No Content-Security-Policy | Red team: hardening | Low | Fix |
| R6 | `entryById` throws on an unknown id | Red team: robustness | Low | Fix |
| R7 | A player who knows the algorithm can counter the bot's counters | Red team: game integrity | Low | Accept |
| Q1 | A silhouetted fighter still announces its name to screen readers | QA: accessibility and spec | Medium | Fix |
| Q2 | No CI: nothing runs the tests before a merge | QA: process | Medium | Fix |
| Q3 | The rig lab's status line is wrong during a round | QA: functional | Low | Fix |
| Q4 | HUD text asks for a font weight that isn't shipped | QA: visual | Low | Fix |
| Q5 | Hand poses can't be told apart below about 96 px tall | QA: usability | Low | Plan: milestone 3 |
| Q6 | Only Chromium was tested | QA: coverage | Low | Accept for now |
| Q7 | Fixed anchors give every fighter the same height | QA: spec tension | Info | Plan: milestone 4 |
| Q8 | Forced-colours mode turns the page white, and Nok's white headband disappears | QA: accessibility | Info | Plan: recheck in milestone 3 |

**What held up:**
- **Supply chain:** `npm audit` reports 0 vulnerabilities in the full tree. All 94 packages resolve from registry.npmjs.org, and each has an integrity hash. The only install script is `fsevents`, the optional macOS file watcher that Vite uses.
- **Secrets:** none in the files or in git history, and no `.env` was ever committed.
- **Build:** no source maps, no prototype or spec files, and no outside hosts. The only URLs are the SVG namespace and React's error-message links.
- **Rendering:** fighter SVG comes only from code constants. There is no `dangerouslySetInnerHTML`, and every name is rendered as text.
- **Layout:** nothing overflows from 320 px to 1920 px wide, or on a phone held sideways.
- **Timing:** cancelling a round partway leaves no stray timers.
- **Performance:** the lab holds 60 fps with eight rigs animating at 4× CPU throttle.
- **Reduced motion:** nothing moves.

## Red team

### R1. After a tie, the bot is easy to read (High, Fix)

**The problem.** The spec says: "After a tie, the bot avoids repeating its own previous move 70% of the time." The milestone 1 code took this as "70% of the time, rule out the previous move; otherwise pick normally". Picking normally still repeats about a third of the time. So after a tie the bot repeated only about 10% of the time, and switched 90% of the time.

A player can exploit that with one rule: after a tie on X, throw the move that X beats. That move loses only when the bot repeats X, and it wins against the third move. The simulation results:

| Player strategy | Novice | Veteran | Master |
|---|---|---|---|
| Uniform random | 49.5–49.8% | 49.3–50.4% | 49.7–50.4% |
| **Tie rule** (otherwise random) | **69.3–69.7%** | **67.4–67.8%** | **65.8–66.1%** |
| Rounds straight after a tie, tie rule | win 44–45%, loss 10% | win 46%, loss 11% | win 46%, loss 13% |

The figures are match win rates over 6,000 matches per cell, against the striker and evasive personalities.

The rule is simple enough to find by accident. It makes every tier, Master included, far easier than the spec's fairness section intends. The spec asks that the bot "feel like it is reading the player without ever becoming unbeatable", and this effect runs the other way: the bot becomes very beatable.

**Fix.** Read the sentence literally: after a tie, the bot switches 70% of the time and repeats its previous move 30% of the time. When it switches, it picks between the other two moves by personality weight. A deliberate counter is still left alone. The best reply to the tie rule then wins about 35% and loses 30% on those rounds, about the same edge as the personality bias the spec already allows.

### R2. Match results can be forged, so unlocks can be earned without playing (High, milestone 7)

**The problem.** Bot matches run entirely in the browser, and so do the bot's random state and the round history. The spec's `record_match()` checks round counts and works out `perfect` itself. Even so, the client still reports who won each round, and anyone with the browser console can call `record_match` with a 3–0 perfect. That earns every unlock in the roster without playing: total wins, perfects, streaks, finishers and beat-all.

The spec moves unlock checks to the server precisely so that "anyone [can't] unlock the roster from the browser console". Forged match results get around that.

**Decision needed before milestone 7.** Options, from strongest to weakest:
1. **The server runs the rounds.** A Postgres function or Edge Function holds each match's bot seed and history. The client sends one pick per round, and the server works out the bot's move and the result. `record_match` then reads the server's own history, so there is nothing to forge. The cost is a server round trip per round, which the bot's 700–1600 ms thinking delay hides.
2. **Commit and reveal.** The server commits to the bot's seed at match start, and the client sends the whole pick log at the end. The server replays the match and accepts only a log that matches. It is cheaper, but a player can still try different pick logs before submitting.
3. **Plausibility checks only:** a minimum match duration, rate limits, and flagging when results don't look human. This raises the effort but doesn't close the hole.

The recommendation is option 1. It fits Supabase and makes the server the only source of results.

### R3. Bot handles use the same format as real player handles (Medium, milestones 3 and 7)

**The problem.** Bot handles follow `AdjectiveNoun_NN`, for example `IronCrane_47`. That fits the player handle rule: 3–16 letters, digits or underscores. Two problems follow:
- A real player could register a bot-style handle, and bots would then appear to be that person.
- Players may believe they are playing people. All opponents in the spec are bots.

**Plan.**
- **Milestone 3:** the arena labels the opponent as CPU next to the handle.
- **Milestone 7:** sign-up rejects handles that match the bot pattern built from the bot word lists.

### R4. A pick could be read from the page before the throw (Medium, milestone 3)

**The problem.** The rig puts the hand pose in the DOM, in both a `data-pose` attribute and the drawn hand. If the arena passed the bot's real move to the opponent's rig before the throw, anyone with devtools could read it and win every round. A status line or a screen-reader announcement could leak it the same way.

**Plan.** The rig lab already keeps both hands closed until the throw. Milestone 3's arena will:
- hold the bot's pick outside rendered state until the throw;
- keep both rigs on `fist` until then;
- include a test that fails if the opponent's pick appears anywhere in the DOM before the throw.

As R2 explains, nothing in the browser stops a determined cheater. This rule stops casual leaks.

### R5. No Content-Security-Policy (Low, Fix)

**The problem.** The build ships without a CSP. React escapes all text, so no injection route is known today. Milestone 7 adds Supabase sessions to the page, though, and a CSP limits the damage any future injection could do.

**Fix.** Add a CSP to the built `index.html` only, because the dev server needs inline scripts for hot reload:
- `script-src 'self'`
- `style-src 'self'`
- `connect-src 'self'`, to be widened to the Supabase URL in milestone 7
- `object-src 'none'`
- `base-uri 'none'`

Then confirm in `vite preview` that the lab runs with no violations. `frame-ancestors` only works as an HTTP header, so it goes into the hosting configuration at milestone 9.

### R6. `entryById` throws on an unknown id (Low, Fix)

**The problem.** From milestone 7, fighter ids will arrive from the database: `starter_id`, `unlocks.fighter_id` and `opponent_fighter_id`. A stale or edited id passed to `entryById` would throw while rendering and blank the screen.

**Fix.** Add `findEntry(id)`, which returns `undefined` for an unknown id, to use wherever an id comes from outside the code. Keep `entryById` for constants written in the code.

### R7. A player who knows the algorithm can counter the bot's counters (Low, Accept)

**The problem.** The pattern model is deterministic and public, so a player can predict what it predicts and counter its counter. Together with the R1 rule, that reached 72–73% against Veteran and 76% against Master before the R1 fix. The spec fixes the counter rates, the 35% cap and the confidence bars, so the size of this edge is a direct consequence of the spec's numbers. It also takes deliberate effort.

**Accepted.** The rate after the R1 fix is recorded in the outcomes section, so the number is on file.

## QA

### Q1. A silhouetted fighter still announces its name to screen readers (Medium, Fix)

**The problem.** The spec says locked fighters appear "silhouetted in black … the name hidden". `<FighterRig silhouette label="Rei Tamura">` turns the drawing black but keeps `aria-label="Rei Tamura"`, so a screen reader announces the hidden name.

**Fix.** When `silhouette` is set, the rig's accessible name is always "Locked fighter". A test covers it.

### Q2. No CI (Medium, Fix)

**The problem.** Nothing runs the typecheck, tests or build on a pull request. PR #1 was merged with no automated check.

**Fix.** Add a GitHub Actions workflow that runs `npm ci`, `npm run typecheck`, `npm test` and `npm run build` on pull requests and on pushes to `main`.

### Q3. The rig lab's status line is wrong during a round (Low, Fix)

**The problem.** With Guard selected, "Play a round" showed "Guard (fist)" while the fists pumped. The pick is meant to be hidden until the throw, so the text was both wrong and a small leak (see R4).

**Fix.** During the pumps the line reads "Hands closed until the throw", and it shows the pick once it is visible.

### Q4. HUD text asks for a font weight that isn't shipped (Low, Fix)

**The problem.** Only Space Mono 700 ships, but `.eyebrow`, the status line and the captions ask for weight 400. Chromium falls back to the 700 face. Other browsers may instead synthesise a different weight or fall back to another font, so the look depends on the browser.

**Fix.** Set weight 700 on all HUD text, so the rendering matches the one face that ships.

### Q5. Hand poses can't be told apart below about 96 px tall (Low, milestone 3)

**The problem.** At 48 px, the fist, palm and two fingers are a few pixels each. At 96 px they read, but only just.

**Plan.** The arena keeps fighters at least about 180 px tall on phones; the current lab gives 218 px at 320 px wide. The arena will also show each pick as text at the throw, so the result never depends on shape or colour alone.

### Q6. Only Chromium was tested (Low, Accept for now)

**The problem.** Only Chromium is installed in this environment. The rig uses `transform-box: view-box` and CSS transforms on SVG `<g>` elements. Both are supported in current Firefox and Safari, but this review didn't verify them.

**Accepted for now.** Cross-browser runs go into CI at milestone 9 (polish and ship).

### Q7. Fixed anchors give every fighter the same height (Info, milestone 4)

**The problem.** The art standard fixes the head centre, shoulders, hips and ground, but also asks to "vary height … so no two read alike". Ji-woo ("tall") and Ozeki ("massive") will have to read as different heights within the same anchors.

**Plan for milestone 4.** Vary the apparent height with head size, hair and headwear, and vary mass with torso width and stance width. Any change to the anchors would come to you as a question first.

### Q8. Forced-colours mode turns the page white, and Nok's white headband disappears (Info, milestone 3)

**The problem.** SVG fills keep their colours in forced-colours mode, so the fighters stay readable. The page behind them turns white, though, and Nok's white headband vanishes against it.

**Plan.** Recheck in milestone 3, when the arena puts a stage behind the fighters.

## Outcomes

All fixes are in the commit "Fix the milestone 2 review findings". Every new test was confirmed to fail against the old code before it was accepted.

| # | Outcome | Evidence |
|---|---|---|
| R1 | **Fixed.** After a tie the bot repeats 30% of the time and switches 70%. | Same 6,000-match simulation, tie rule: **51.5–54.3%** match wins (was 66–70%). Rounds straight after a tie: win 34–39%, loss 29–30% (was 44–47% against 10–13%). Random players stay at 49–51%. The existing balance tests still pass, including the repeat-player rule (above 60%) and Master's 35% ± 2% counter rate. New tests check the 30/35/35 split and keep the tie rule below 56% for every tier. Both fail against the old code. |
| R2 | **Option 1 chosen; planned for milestone 7.** | The plan is in [`docs/design/server-rounds.md`](../design/server-rounds.md), with five smaller decisions still open. `Fighter.unlock` is now documented as display-only. |
| R3 | **Done in milestone 3; sign-up part planned.** | The arena, its screen-reader heading and the result screen show "CPU · handle". Milestone 7: sign-up rejects the bot handle pattern. See the [milestone 3 review](milestone-3.md). |
| R4 | **Done in milestone 3.** | The opponent's pick stays out of the round state and the DOM until the throw. Unit and end-to-end tests check this, and the end-to-end test fails when a leak is planted. See the [milestone 3 review](milestone-3.md). |
| R5 | **Fixed.** | The CSP is added to the built `index.html` only. In `vite preview`: no CSP violations while using every lab control, both fonts load, and React's inline custom properties still apply. An inline script injected as a control was blocked. All 26 browser checks pass on the CSP build. |
| R6 | **Fixed.** | `findEntry()` returns `undefined` for unknown ids, including `''`, `'__proto__'` and `'constructor'`. Test added. |
| R7 | **Accepted.** | After the R1 fix, a player who knows the algorithm wins **59–61%** against Veteran and **65–67%** against Master, down from 72–76%. Novice stays at 51–53%. The remaining edge comes from the spec's own counter rates. Lowering it means changing those numbers, which is your decision. |
| Q1 | **Fixed.** | A silhouette with a label is announced as "Locked fighter" and the name never appears in the markup. A silhouette without a label stays hidden from screen readers. Test added. |
| Q2 | **Fixed.** | `.github/workflows/ci.yml` runs `npm ci`, typecheck, tests and build. The same steps pass on a clean clone (123 tests). The token is read-only (`contents: read`) and checkout keeps no credentials. Actions are pinned to major versions; pinning them to commit hashes is planned for milestone 9. |
| Q3 | **Fixed.** | Partway through a round the line reads "Hands closed until the throw · Rei Pump · Nok Pump". |
| Q4 | **Fixed.** | `.eyebrow`, the status line and the captions ask for weight 700, the one face that ships. |
| Q5 | **Done in milestone 3.** | Picks are printed above each fighter at the reveal. Fighters stand 192 px tall on a 320×568 phone, and 168 px on a phone held sideways. |
| Q6 | **Accepted for now.** | Firefox and WebKit runs go into CI at milestone 9. |
| Q7 | **Planned.** | Milestone 4 design note. |
| Q8 | **Done in milestone 3.** | Rechecked with the stages in place. Health segments needed a fix. See Q3 in the [milestone 3 review](milestone-3.md). |
