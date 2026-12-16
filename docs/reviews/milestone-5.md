# Milestone 5 review: QA and red team

**Scope:** milestone 5: one signature special per fighter, firing on round wins, in the arena and the rig lab.
**Date:** Dec 15, 2026
**Method:**
- Code read against SPEC.md: the roster table's specials, round step 6, and the milestone's check ("all eight fire in the correct direction on both sides of the screen and clean up their DOM nodes").
- Unit tests on every special as data: each winner against two opponents, at the gaps of a phone (3 sprite pixels), a 16:9 screen (10) and the rig lab (30).
- Playwright end-to-end tests against the production build, with its Content-Security-Policy, on a desktop and a phone (Pixel 7). In the rig lab, every special was fired from both sides, its animations were paused and stepped through, and its frames were measured on screen. In the arena, full matches checked when and where specials appear.
- Screenshots of all eight specials from both sides in the lab, and of specials in the arena at 1280×800, 1920×1080 and on a Pixel 7.
- Frame rate at 4× CPU throttle, in the arena and the lab.
- Reduced motion, forced colours, rapid re-fires, and leaving a screen while a special plays.
- Each new test that guards a fix, and each of the milestone's own checks, was run against broken code first, to check that it fails.

Findings use the same marks as the earlier reviews: **Fix**, **Plan** or **Accept**.

**What held up:**
- **All eight fire the right way from both sides.** Unit tests run every special through 48 pairings. Each starts at the winner's hand, its front edge never moves back toward the winner, and its hit lands inside the loser's box, touching the body. It stays between the two fighters, and not far above or below them. The end-to-end tests repeat this on screen for all eight, from the left and from the right, on a desktop and a phone.
- **They clean up.** After each special, no `.fx-special` or `.fx-frame` nodes are left, and no animations or transforms remain on either fighter. This holds after a special ends, after six re-fires 70 ms apart in the lab, and after leaving the lab partway through one. In full matches, a special never shows outside an impact, never shows twice at once, and always fires from the winner's side.
- **Timing.** Every special is over by 900 ms, inside the 1.2 s impact, so the arena never has to cut one short. The health bar, the loser's flash and the winner's raised arm all wait for the special to land.
- **The milestone's checks fail when broken.** Each of these broke the end-to-end or unit tests:
  - placing the special without mirroring it for a winner on the right;
  - drawing it without mirroring it;
  - never removing it when it finishes;
  - firing it from the loser's side in the arena.
- **Performance.** A special adds 44 elements. Its frames are built in under 4 ms in Node (under 10 ms the first time). The arena holds 57 to 59 fps at 4× CPU throttle while specials play. The lab holds 41 to 51 fps, mostly spent redrawing the lab itself.
- **Reduced motion.** One still picture shows from the moment of contact for 560 ms, and nobody moves. The end-to-end tests check this in the lab and through a whole match at real speed.
- **Forced colours.** Under Windows high contrast (emulated), the specials keep their own colours (`forced-color-adjust: none`) and still show where they land.
- **Screen readers.** The effect is hidden from them. The status line names the special: "Rising Sun lands. You win the round."
- **Supply chain.** No new dependencies. `npm audit` still reports 0 vulnerabilities.

## Summary

| # | Finding | Area | Severity | Decision |
|---|---|---|---|---|
| Q1 | Rei's white ring was lost in the loser's white hit flash | QA: visual | Low | Fix |
| Q2 | A new phase drew its first frame with the last phase's beat | QA: functional | Low | Fix |
| Q3 | The first drafts were too thin to read at a glance | QA: visual | Low | Fix |
| Q4 | The match tests' fake clock doesn't drive the specials | QA: test coverage | Info | Accept |
| Q5 | A special is placed once, when it starts | QA: layout | Info | Accept |
| Q6 | The JavaScript bundle grew by 17 kB | QA: performance | Info | Accept |
| R1 | Some specials change faster than three times a second | Red team: photosensitivity | Info | Accept, guarded by a test |
| R2 | A karate fighter's punch that crosses the screen | Red team: originality | Info | Accept |
| R3 | An unknown fighter id stops the arena | Red team: input handling | Low | Plan for milestone 7 |
| R4 | How the direction check is measured | Red team: test strength | Info | Accept |

## QA

### Q1. Rei's white ring was lost in the loser's white hit flash (Low, Fix)

Rei's special colour is white. The loser's sprite turns white for 120 ms from the moment a special lands, and Rei's shockwave ring was white over the loser for most of that time. It then turned grey 80 ms after the flash ended. In play, the white ring was barely seen. In the README screenshot, it was either hidden by the flash or already grey.

**Fix:** the ring stays white until 280 ms after contact, 160 ms past the flash, and stands a little wider. A unit test now checks that every special can be seen through the flash. A special in a colour shows that colour during the flash; a near-white special stays white for at least 150 ms after it. The test fails on the old ring. The arena screenshot is taken after the flash.

### Q2. A new phase drew its first frame with the last phase's beat (Low, Fix)

The arena counts beats within a phase: the pumps while pumping, and now the special's beats during the impact. The count was reset by an effect, which runs after the first render of the new phase. In milestone 3 this meant the second exchange's first pump could show "Scissors" for one frame before "Rock". With specials, an impact would have opened with the loser already hit and the winner's arm up, for one frame.

**Fix:** each beat is stored with the phase and exchange it belongs to, so a new phase always starts on beat 0. Unit tests cover what the arena draws at each beat. The fix itself has no test of its own: a one-frame glitch can't be caught reliably in a browser.

### Q3. The first drafts were too thin to read at a glance (Low, Fix)

A special plays for under a second, and on a Pixel 7 a sprite pixel is 2.9 CSS pixels wide (3.65 at 1280×800). In the first drafts, several specials were mostly one-pixel lines: Ji-woo's arc, Mei Lin's fists and streaks, Tetsuya's rings and Ravi's ribbon. Dmitri's dust and the head of Rei's streak were also small. They were hard to make out in play.

**Fix:** Ji-woo's arc is 2 to 4 pixels wide with a white core, and Ravi's ribbon is 3 wide. Mei Lin's fists are 5×5 with 2-pixel streaks, and Tetsuya's first rings are 2 wide. Dmitri's dust puffs are 4 to 6 pixels, and Rei's streak has a bigger head. All of this stays under the flash cap (R1).

### Q4. The match tests' fake clock doesn't drive the specials (Info, Accept)

The match tests run the arena on Playwright's fake clock to get through a best-of-five quickly. The fake clock moves timers but not the Web Animations API, so in those matches the arena's own timer ends the impact and removes the special before its frames play out. The checks that matter for specials are in `e2e/specials.spec.ts`, which steps through the real animations. The reduced-motion match runs at real speed.

### Q5. A special is placed once, when it starts (Info, Accept)

A special measures the two fighters when it starts and plays from there. If the window is resized or a phone turned during the 900 ms it plays, it is misplaced until it ends. The next special is measured afresh.

### Q6. The JavaScript bundle grew by 17 kB (Info, Accept)

The build is now 582 kB (159 kB gzipped), up from 565 kB. The specials are drawn by code rather than stored as pixel data, which keeps them small. The 700 kB warning set in milestone 4 still has room, and milestone 9 can still revisit loading.

## Red team

### R1. Some specials change faster than three times a second (Info, Accept, guarded by a test)

Mei Lin's six punches land 56 ms apart, and every special steps through 40 ms frames. WCAG 2.3.1 lets content flash more than three times a second only if the flashing area stays small: under a quarter of a 10° field of view, about 2.8% of a 1024×768 screen. At 16:9 the arena is 320×180 sprite pixels, so that is about 1,600 of them.

No special draws 1,000 sprite pixels at once, at any gap. A unit test holds that cap every 10 ms through every pairing, and for the reduced-motion stills. The same cap covers Nok's red burst, since WCAG's red-flash rule uses the same area. The loser's hit flash and the health segment's break come with the landing, once per round, as they did before.

### R2. A karate fighter's punch that crosses the screen (Info, Accept)

A karate fighter sending something across the screen with a punch is close to a famous move from another fighting game. The spec asks for "a straight reverse punch with a white shockwave ring". Rei's special is a short white streak from the fist, led by a small bright head 7 pixels across. It crosses only the gap between the fighters, 3 to 10 sprite pixels, and the white rings at the hit are what stays on screen. There is no glowing ball pushed out with both hands, and no blue. The other seven are each their own art's technique, shown as its path and its impact. No change.

### R3. An unknown fighter id stops the arena (Low, Plan for milestone 7)

A special is looked up by the winner's fighter id, and an id with no special throws an error that takes the arena down. Today both fighters come from the roster, so this can't happen. The fighter art (`entryById` and `spritesFor`) already behaves the same way. When the server starts sending match data (milestone 7, [docs/design/server-rounds.md](../design/server-rounds.md)), fighter ids must be checked against the roster when they arrive, before anything is drawn. Noted for that milestone.

### R4. How the direction check is measured (Info, Accept)

"Fires in the correct direction" is measured by the front edge of the effect, not its centre. Ana's golden arc stays painted on the air from behind her, so its centre trails, and her arc rises and falls on its way. The unit tests therefore require all of these:
- the front edge never moves back toward the winner by more than 3 pixels;
- the effect as a whole moves more than 10 pixels toward the loser;
- the hit lands inside the loser's box and touches their body.

The end-to-end tests check the same front edge on screen every 40 ms, starting in the front half of the winner's box. This doesn't judge whether a special looks good; the lab's **Special** buttons and the README sheet remain the place for a person to judge that.

## Earlier follow-ups

No findings from earlier reviews were planned for this milestone. Milestone 3's Q6 (leaving a match partway) and milestone 4's Q6 (bundle size) and R3 (a review of the depicted arts) remain planned for milestone 9.
