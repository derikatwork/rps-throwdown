# Milestone 6 review: QA and red team

**Scope:** milestone 6: the finisher sequence (freeze, PERFECT, push-in, eight finishers, flash, drop, pose and name), fired on a perfect win, in the arena and the rig lab.
**Date:** Dec 16, 2026
**Method:**
- Code read against SPEC.md: the Finishers section, its implementation notes, and the milestone's check ("a finisher fires on a perfect win and never on a 3–1 or 3–2; the skip works; reduced-motion runs the short version").
- Unit tests on every finisher as data: each winner against two opponents, at the gaps of a phone (3 sprite pixels), a 16:9 screen (10) and the rig lab (30). The round machine was checked on 3–0, 3–0 with ties, 3–1, 3–2, 0–3 and 2–3.
- Seeded matches: the e2e tests fix the match's random seed and play throws known to end 3–0, 3–1 and 3–2. A unit test replays those matches against the real bot to prove the scores.
- Playwright end-to-end tests against the production build, with its Content-Security-Policy, on a desktop and a phone (Pixel 7). In the rig lab, every finisher was played from both sides with the page's timers held, its animations paused and stepped through, and the hit measured on screen.
- Contact sheets of all eight finishers from both sides in the lab, and of the arena sequence on a desktop, on a phone and with reduced motion.
- Frame rate at 4× CPU throttle in the arena, forced colours, rapid re-fires in the lab, and leaving the lab partway through a finisher.
- Each new test that guards a fix, and each of the milestone's own checks, was run against broken code first, to check that it fails.

Findings use the same marks as the earlier reviews: **Fix**, **Plan** or **Accept**.

**What held up:**
- **A finisher fires on a perfect win and never on a 3–1 or 3–2.** The round machine goes to the finisher only on a perfect, and unit tests cover all six endings above, including a 3–0 with ties. End to end, the seeded 3–0 plays Rei's Thousand Fists, and the seeded 3–1 and 3–2 go straight to a Victory with no PERFECT badge, on a desktop and a phone. The full-match tests also check that a finisher shows only after a 3–0, and only the player's.
- **The skip works.** A key, a tap, a click or the Skip button each bring up the result within a second, and the result still shows PERFECT. The tap goes no further than the skip: the result screen is still showing 300 ms later. A lone Shift doesn't skip.
- **Reduced motion runs the short version.** Every animation it starts is over by 1.3 s. None of them moves the camera or flashes, the camera's scale stays at 1, and the result arrives with its PERFECT badge.
- **All eight land from both sides and clean up.** In the lab, every finisher's main blow reaches more than a quarter of the way into the loser's box, drawn on the loser's side of the winner. At the end the loser is gone and the winner is posing. After a skip, no finisher nodes, animations, transforms or frozen-stage classes are left. Unit tests check all 48 pairings: each lands on the loser's body, keeps to the sequence's beats, puts the winner back where they stood by the pose, and leaves the loser gone.
- **The push keeps both fighters in frame.** It reaches 1.35 on a desktop and 1.24 on a Pixel 7, and the tests check that both painted sprites stay inside the frame. Unit tests check that the stage never shows an edge, that the push never goes past its limit, and that the loser's drop always clears the bottom of the frame.
- **The milestone's checks fail when broken.** Each of these broke the unit or end-to-end tests:
  - running the full sequence under reduced motion (48 unit tests);
  - letting the push go past 1.35 (2);
  - not mirroring a quarter-turn for a winner on the right (1);
  - never dropping the loser (37);
  - firing a finisher at the end of every match (8 unit tests);
  - firing one on every win (all four "never on a 3–1 or 3–2" end-to-end tests);
  - never firing one (5 unit tests);
  - a sequence that never ends by itself (the perfect-win and reduced-motion end-to-end tests, on both projects, after Q6).
- **Performance.** A finisher adds 171 elements and about 60 animations. The arena holds 58 fps at 4× CPU throttle while one plays, with no frame over 33 ms. Firing six finishers in the lab 70 ms apart leaves one playing, and when it ends the page is back to the lab's own animations.
- **Leaving partway.** Going from the lab back to the title mid-finisher leaves no finisher nodes, frozen classes or animations, and the title works.
- **Forced colours.** Under Windows high contrast (emulated), the finisher keeps its own colours (`forced-color-adjust: none`), and PERFECT, the flash and the name all show.
- **Screen readers.** The visuals are hidden from them. The status line says "Perfect! Thousand Fists. You win the match 3–0. Press any key or tap to skip.", and the Skip button's full name is "Skip the finisher".
- **Supply chain.** No new dependencies. `npm audit` still reports 0 vulnerabilities.

## Summary

| # | Finding | Area | Severity | Decision |
|---|---|---|---|---|
| Q1 | PERFECT ran off the frame as it slammed on | QA: visual | Low | Fix |
| Q2 | The click that started a finisher in the lab also skipped it | QA: functional | Low | Fix |
| Q3 | The push cropped the fighters on a phone, then hardly pushed | QA: layout | Low | Fix |
| Q4 | Mei Lin's shattered opponent still showed through the shards | QA: functional | Low | Fix |
| Q5 | Two finishers didn't read until redrawn | QA: visual | Low | Fix |
| Q6 | The perfect-win test could pass on a fallback timer | QA: test strength | Low | Fix |
| Q7 | The lab's new buttons broke the specials tests | QA: test coverage | Info | Fix |
| Q8 | The README's specials sheet pushed Tetsuya's opponent the wrong way | QA: docs | Info | Fix |
| Q9 | The match tests' fake clock doesn't drive the finishers | QA: test coverage | Info | Accept |
| Q10 | A finisher is measured once, when it starts | QA: layout | Info | Accept |
| Q11 | The JavaScript bundle grew by 22 kB | QA: performance | Info | Accept |
| R1 | The white flash and the finishers' fast frames | Red team: photosensitivity | Info | Accept, guarded by a test |
| R2 | Moments that look like other games' finishers | Red team: originality | Info | Accept |
| R3 | A client could claim finishers it never landed | Red team: integrity | Low | Plan for milestone 7 |
| R4 | A match result sent twice would count twice | Red team: integrity | Low | Plan for milestone 7 |
| R5 | Which keys skip | Red team: input handling | Info | Accept |
| R6 | How "never on a 3–1 or 3–2" is tested | Red team: test strength | Info | Accept |

## QA

### Q1. PERFECT ran off the frame as it slammed on (Low, Fix)

PERFECT first slammed on at 2.5 times its size, then at 2. Either way, for its first frames it ran off both sides of the frame, on a desktop and even more on a phone, so the slam read as a cropped smear rather than the word.

**Fix:** it slams on at 1.5, 1.3, 1.15 and then its own size, 67 ms apart, and the type is set to 8.5% of the frame's width (24 to 96 px, down from 10% and 28 px). Contact sheets at 100 and 170 ms, on a desktop and a Pixel 7, show the whole word inside the frame.

### Q2. The click that started a finisher in the lab also skipped it (Low, Fix)

Any click skips a finisher. In the rig lab, a finisher starts from a button, and that button's click was still on its way up to the window when the finisher began listening, so it ended the finisher it had started. A first fix compared the click's time with the finisher's start, but Playwright's fake clock also fakes `performance.now()`, so it couldn't be tested reliably.

**Fix:** the finisher starts listening once its animations are running, a frame after it starts, when the click that started it has gone. The lab end-to-end tests click a finisher button and step through the whole sequence, so they fail if the click skips it.

### Q3. The push cropped the fighters on a phone, then hardly pushed (Low, Fix)

The spec's push is 1.35. On a Pixel 7 held upright the arena is narrow, and at 1.35 both fighters were cut by the frame's sides. Capping the push by the fighters' boxes kept them in frame, but the boxes are much wider than the figures in them, so the phone pushed in by only 1.05.

**Fix:** the push is capped by what the two sprites actually paint (`paintedRect`, the union of the body and every arm frame), so that both stay inside 96% of the frame's width. It is 1.35 on a desktop, 1.24 on a Pixel 7, and 1.00 in the lab on a phone, where the fighters already fill the frame. The arena end-to-end test checks that both painted bodies stay in the frame while pushed in, and unit tests check the push on wide, narrow and full frames.

### Q4. Mei Lin's shattered opponent still showed through the shards (Low, Fix)

Centerline Collapse ends with the opponent's outline breaking into jade shards, and the opponent hidden. The fighter's box was hidden with `visibility: hidden`, but the sprite's own arm frames set `visibility: visible`, which shows through a hidden parent. So the opponent stood there among their own shards. Tetsuya's blown-away opponent would have done the same.

**Fix:** a hidden fighter is also set to opacity 0, which children can't override. Unit tests check that every finisher ends with the loser hidden and that they stay hidden. The lab and arena end-to-end tests check that the loser's opacity is 0 at the end.

### Q5. Two finishers didn't read until redrawn (Low, Fix)

The contact sheets showed two problems in the first drafts:
- Dmitri lifted the opponent 44 pixels, which took their head out of the top of the frame once the camera had pushed in.
- Tetsuya's gathering lines were drawn in the two darkest tones and disappeared against the Dohyo's dark crowd.

**Fix:** Dmitri's lift now peaks at 26 pixels, and the slam comes down in steps. Tetsuya's lines use the lighter tones.

### Q6. The perfect-win test could pass on a fallback timer (Low, Fix)

Three things can end a finisher: its own animation at 4.5 s, a safety timer at 6 s, and the arena's fallback at 7.5 s. The perfect-win end-to-end test allowed anything from 3.5 to 7.5 s, so if the sequence never ended by itself, the safety timer would still have brought up the result in time and the test would have passed.

**Fix:** once the finisher starts, the test holds the page's timers, so only the sequence's own animation can bring up the result. The test fails when that animation never ends the sequence. The reduced-motion test was already strict enough, since its 2.5 s limit falls before the 2.8 s safety timer, and it fails the same way.

### Q7. The lab's new buttons broke the specials tests (Info, Fix)

The rig lab gained "*Finisher* from the left" and "from the right" buttons beside the specials' own. The specials end-to-end tests found their buttons by the end of the name, "from the left", which now matched two buttons. All 18 failed.

**Fix:** they now look for the button within the lab's **Special** group, as the finisher tests do with the **Finisher** group.

### Q8. The README's specials sheet pushed Tetsuya's opponent the wrong way (Info, Fix)

The screenshot sheet (`scripts/screenshots/sheet.tsx`) drew the loser at `165 - x`, so in milestone 5's sheet Tetsuya's shove moved the opponent toward him. The game itself moves them away, and its tests check that. Only the documentation was wrong.

**Fix:** the sheet moves the loser the way the game does. `docs/screenshots/specials.png` has been retaken, along with the new `finishers.png` and `perfect.png`.

### Q9. The match tests' fake clock doesn't drive the finishers (Info, Accept)

As with the specials (milestone 5, Q4), the full-match tests run on Playwright's fake clock, which moves timers but not the Web Animations API. In those matches a finisher can be ended by the arena's fallback timer rather than by its own animation. The checks that matter for finishers are in `e2e/finishers.spec.ts`, which steps through the real animations or holds the timers (Q6).

### Q10. A finisher is measured once, when it starts (Info, Accept)

A finisher measures the frame, the camera and the two fighters when it starts, and plays from there. If the window is resized or a phone turned during its 4.5 s, the push and the reel are off until it ends. A key or tap skips it. The same was accepted for specials in milestone 5.

### Q11. The JavaScript bundle grew by 22 kB (Info, Accept)

The build is now 604 kB (167 kB gzipped), up from 582 kB. The finishers are drawn by code, and their frames are built when one starts, in a few milliseconds. The 700 kB warning still has room, and milestone 9 can still revisit loading.

## Red team

### R1. The white flash and the finishers' fast frames (Info, Accept, guarded by a test)

The sequence has one full-screen white flash. It is a single flash: the frame jumps to 90% white and fades out in three steps over 240 ms. WCAG 2.3.1 allows up to three flashes a second, and nothing else large changes within a second of it. Before it, the stage greys once. After it, the name prints in small letters and the result fades in 1.3 s later.

Within the finishers, Rei's flurry, Mei Lin's chain punches and Ji-woo's kicks change fast. A unit test counts, for every pairing, the pixels that change more than six times in any one second (more than three flashes). It requires fewer than 800, well under a quarter of a 10° field of view even pushed in to 1.35. The most is about 210, in Rei's flurry. With reduced motion there is no white flash at all, and the finisher is one still picture.

### R2. Moments that look like other games' finishers (Info, Accept)

The spec asks for an opponent's "silhouette cracking into jade shards" (Mei Lin), "a flurry of afterimage punches" (Rei), and a "PERFECT" stamp. Each of these is a common arcade idea. The one closest to a single famous move is a fighter breaking into shards, which recalls a freeze-and-shatter finishing move from another series. Here there is no ice, no freezing and no blue. Jade cracks spread over the outline in the fighter's own green, the outline breaks into 18 shards, and they vanish. No finisher shows injury: every opponent folds, falls, is blown away or breaks into light, and then drops out of the frame. The names come from the spec's roster. No change.

### R3. A client could claim finishers it never landed (Low, Plan for milestone 7)

Tetsuya unlocks after 5 finishers landed, and the spec records `finisher_landed` on each match row. Today the engine sets it to the same value as `perfect`, in the browser. If milestone 7 took that flag from the client, anyone could post `finisher_landed: true` for matches they didn't win 3–0, and unlock Tetsuya early. `record_match()` must work out `finisher_landed` for itself from the validated round counts, exactly as the spec already asks for `perfect`, and ignore any value the client sends. With server-run rounds ([docs/design/server-rounds.md](../design/server-rounds.md)) it would come from the server's own record of the match. Noted for that milestone.

### R4. A match result sent twice would count twice (Low, Plan for milestone 7)

A finisher can end in three ways (Q6), and a skip can come at the same moment as the end. The arena sends the result once: the finisher completes only once, and the arena keeps a flag of its own as well. When results start going to the server, a retry after a dropped connection could still send one twice. `record_match()` should accept each match id once, so a repeat changes nothing. Noted for milestone 7.

### R5. Which keys skip (Info, Accept)

Any key skips, so a keyboard user who presses Tab to reach the Skip button skips straight away, which is what they wanted. These don't skip: a modifier on its own, a key held down from the last throw, and a shortcut with Ctrl, Alt or Meta (so switching tabs doesn't throw the finisher away). Keys a screen reader keeps for itself never reach the page. Anyone who wants to watch can simply not press anything. No change.

### R6. How "never on a 3–1 or 3–2" is tested (Info, Accept)

The end-to-end tests need matches that end 3–1 and 3–2 every time. A match's opponent, handle and every CPU throw come from one seed, and the seed is the only random number the game asks the browser for. The tests answer that request with a fixed number and play known throws. If the bot changes, those throws stop giving those scores, so `src/game/outcomes.test.ts` replays the same matches against the real bot and fails first, with a clear message. The end-to-end tests also check the seeded opponent and handle before they play.

One caution came out of checking these tests against broken code. The first attempt left an unused import, so `npm run build` failed its typecheck and the end-to-end tests ran against the previous build. They passed, and could have been mistaken for weak tests. A mutation run now checks that the build succeeded before it trusts the result. Re-run on a good build, all four tests failed as they should.

## Earlier follow-ups

- Milestone 5's R3 (an unknown fighter id stops the arena) applies to finishers too: `Finisher` throws for a winner with no finisher, as `SpecialFx` does. It stays planned for milestone 7, when fighter ids start arriving from the server.
- Milestone 3's Q6 (leaving a match partway) and milestone 4's Q6 (bundle size) and R3 (a review of the depicted arts) remain planned for milestone 9.
