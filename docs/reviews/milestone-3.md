# Milestone 3 review: QA and red team

**Scope:** milestone 3, which covers the two stages, the split-diagonal arena, the HUD, the round loop and the title, select and result screens. It also follows up the milestone 2 findings that were planned for this milestone (R3, R4, Q5 and Q8).
**Date:** Dec 14, 2026
**Method:**
- Code read against SPEC.md.
- Unit tests for the round state machine, the arena's view of each phase and the stages.
- Playwright end-to-end tests against the production build, with its Content-Security-Policy, on a desktop and a phone (Pixel 7).
- Headless Chromium screenshots at 320×568, 390×844, 844×390, 1024×768, 1280×800, 1920×1080 and 2560×1080, with forced colours and reduced motion emulated. The frame rate was measured at 4× CPU throttle.
- Each new test that guards a fix was run against the broken code first, to check that it fails.

Findings use the same marks as the milestone 2 review: **Fix**, **Plan** or **Accept**.

**What held up:**
- **Playable start to finish.** Full best-of-five matches finish on desktop and on a phone. They were played by mouse, by touch, with keys 1, 2 and 3, with no input at all (every pick made by the timer), and once at real speed with reduced motion.
- **No pick leaks (milestone 2, R4).** Before the throw, the opponent's markup is the same in every round, whatever it goes on to throw. No pick tag or open hand appears in the page. When a leak was planted on purpose, the end-to-end test failed.
- **Input races.** A pick before the round starts, a second pick, a key held down, and events arriving after the match ends are all ignored by the state machine. Unit tests cover each one.
- **Production build.** Through every match: no console errors, no CSP violations and no requests to other hosts.
- **Rendering.** Stage art comes from code constants only. There is no `innerHTML`, and handles are rendered as text. Gradient ids are unique per copy, so the select screen and the arena can draw the same stage twice.
- **Stage motion** is CSS only, as the spec requires. The only interval in the arena drives the pick timer's number.
- **Performance.** 55 fps at 1920×1080 with both stages animating, at 4× CPU throttle.
- **Supply chain.** `@playwright/test` is pinned to an exact version. `npm audit` still reports 0 vulnerabilities.

## Summary

| # | Finding | Area | Severity | Action |
|---|---|---|---|---|
| Q1 | The reveal gave the result away before the impact | QA: functional | Medium | Fix |
| Q2 | On a phone held sideways the arena overflowed and squeezed the stage | QA: layout | Medium | Fix |
| Q3 | In forced colours, full and empty health segments looked the same | QA: accessibility | Medium | Fix |
| Q4 | The CPU's "scores" callout wrapped on phones | QA: visual | Low | Fix |
| Q5 | Between rounds the timer looked as if it were running | QA: visual | Low | Fix |
| Q6 | There is no way to leave a match partway | QA: usability | Info | Accept, raise in milestone 9 |
| R1 | The floodlight flicker was sharper than it needed to be | Red team: photosensitivity | Medium | Fix |
| R2 | The bot's move and seed sit in page memory, so devtools can read them | Red team: game integrity | Low | Accept, part of milestone 2 R2 |
| R3 | The pick timer keeps running in a hidden tab | Red team: fairness | Info | Accept |

## QA

### Q1. The reveal gave the result away before the impact (Medium, Fix)

The engine scores an exchange at the throw, and the HUD drew straight from the engine. So during the reveal, before the impact had played:
- the loser's health segment had already shattered;
- the round label had moved on to the next round;
- on the deciding throw, it already said "Match over".

All three now wait for the impact. `arenaView` holds the previous health, score and round number during the reveal. Unit tests cover a normal round, a tie, the final round and a 3–0 match.

### Q2. On a phone held sideways the arena overflowed (Medium, Fix)

At 844×390 the arena's 420 px minimum height made the page scroll by 30 px and cut off the top of the HUD. The throw buttons stayed 91 px tall, which left the stage only 157 px tall.

Below 500 px of height, the HUD, the status line and the buttons now go compact, and each button puts its icon beside its name. At 844×390 the stage is now 557×242 and the buttons are 48 px tall. The HUD and buttons also keep clear of a landscape notch, since the page uses `viewport-fit=cover`. A new end-to-end test checks this size, and it fails against the old CSS.

### Q3. Forced colours hid the health state (Medium, Fix)

This rechecks milestone 2's Q8. In forced-colours mode every background is replaced with the system Canvas colour, so full and empty health segments looked identical. The big callout also got a solid backplate that covered the pick tags under it.

Filled segments and the timer bar now use the system text colour, so they still show. The callouts keep their own colours, because they sit on stage art, which forced colours leaves alone. Nok's white headband, the other half of Q8, now always sits on a stage, so it no longer disappears against a white page.

### Q4. The CPU's "scores" callout wrapped on phones (Low, Fix)

"COSMICSQUID_66 SCORES" ran onto two lines at 390 px wide. The callout now says "CPU scores". The status line under the stage still gives the handle.

### Q5. Between rounds the timer looked as if it were running (Low, Fix)

The timer showed a bright 5 through the reveal and the impact. It is now dimmed outside the pick phase. Once both sides lock in, it holds the seconds that were left through the pumps.

### Q6. There is no way to leave a match partway (Info, Accept)

The spec doesn't ask for a quit button, and a match runs well under a minute. Raise in milestone 9, along with pausing when the tab is hidden (R3).

## Red team

### R1. The floodlight flicker was sharper than it needed to be (Medium, Fix)

Each floodlight cone dimmed by up to 40% of its opacity and flashed back twice within 250 ms. Per cone, that stays under the three-flashes-a-second limit for photosensitive seizures. But the four cones flicker independently and overlap, so where they overlap the combined rate could go over it.

The dips are now shallow, under a 10% change in brightness, and at least a second apart. With reduced motion turned on, the cones hold still. The same check applies to every flickering stage in milestone 4: Neon District's signs and Backwater Temple's lamps.

### R2. The bot's move and seed sit in page memory (Low, Accept)

The bot picks at the start of each pick phase and holds its move in a React ref until the throw. The move stays out of the DOM, so milestone 2's R4 holds, but anyone with devtools can read the ref. They could also read the RNG seed and predict every later move. Any bot that runs in the browser has this problem.

The fix is the server running the rounds, which is option 1 of milestone 2's R2. That option has been chosen, and the plan is in [`docs/design/server-rounds.md`](../design/server-rounds.md).

### R3. The pick timer keeps running in a hidden tab (Info, Accept)

If the player switches tabs during the pick phase, the timer runs out and the engine picks for them, as the spec says it should, and the status line says so. Pausing while the tab is hidden could come with milestone 9's polish.

## Milestone 2 follow-ups

| # | Outcome | Evidence |
|---|---|---|
| R3 | **Done for milestone 3.** The bot's handle always appears as "CPU · handle" in the HUD, the screen-reader heading and the result screen. Rejecting the pattern at sign-up remains for milestone 7. | Unit and end-to-end tests check the label. |
| R4 | **Done.** | `RoundState` never holds the opponent's move before the throw. Unit tests check that both fists stay closed through the picks and pumps. The end-to-end test compares the opponent's markup across rounds, and it failed when a leak was planted on purpose. |
| Q5 | **Done.** | Each pick is printed above the fighter at the reveal, with "auto" if the timer chose. Fighters stand 192 px tall at 320×568 and 168 px at 844×390. An end-to-end test keeps them at least 140 px. |
| Q8 | **Done.** | See Q3 above. |
