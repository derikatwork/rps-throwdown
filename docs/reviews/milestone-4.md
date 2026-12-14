# Milestone 4 review: QA and red team

**Scope:** milestone 4: the six remaining fighters (Ji-woo, Ana, Mei Lin, Dmitri, Tetsuya and Ravi), their six home stages, their pixel art, and the select screen, arena and rig lab with eight fighters.
**Date:** Dec 14, 2026
**Method:**
- Code read against SPEC.md, with each fighter record checked against the roster table.
- Unit tests for the records, the stages, the pixel data, and the milestone's own check (`src/pixel/roster.test.ts`).
- Playwright end-to-end tests against the production build, with its Content-Security-Policy, on a desktop and a phone (Pixel 7).
- Headless Chromium screenshots of the select screen at 320×568, 390×844, 844×390, 1024×768, 1280×800, 1920×1080 and 2560×1080. The HUD was checked at eight widths from 320 to 1280 with the longest names. The frame rate was measured at 4× CPU throttle.
- The rig lab's grid of every fighter on every stage (64 pairings), on both sides of the arena.
- Each new test that guards a fix was run against the broken code first, to check that it fails.

Findings use the same marks as the earlier reviews: **Fix**, **Plan** or **Accept**.

**What held up:**
- **All eight silhouettes are distinct in black.** No two standing sprites overlap by more than 0.73 (intersection over union), at full size or at a quarter size, the spec's "thumbnail size". The closest pair is Dmitri and Tetsuya, two big grapplers. A unit test holds every pair at or under 0.8.
- **Every fighter is legible on every stage**, on both sides, in a 16:9 frame and on a portrait phone. At least 46% of every fighter's pixels differ clearly from the stage behind them (ΔE76 ≥ 30), and most fighters score over 60%. A unit test holds every pairing at or over 40%.
- **The records match the spec**: names, arts, home stages, specials and their kinds, finishers, unlock rules and CPU personalities, for all eight.
- **Stage motion.** Every stage has at least one moving layer, in vector and in pixels. All nine moving classes stop when the stage is paused and for reduced motion, in both stylesheets. Tests cover each class.
- **Production build.** The end-to-end tests play full matches as Ravi and as Rei against random CPU fighters, with no console errors, no CSP violations and no requests to other hosts. Ji-woo and Mei Lin were also run in the arena with no console errors.
- **Rendering.** No stage uses text, images or outside references. Ids stay unique when the same stage is drawn twice, including the new clip-path ids.
- **Performance.** The select screen, with all eight stages animating, holds 60 fps at 4× CPU throttle at 1920×1080 and on a Pixel 7, with about 4,700 elements. The arena holds 53 to 59 fps.
- **Layout.** The select screen never scrolls sideways at any size tested, and no card text overflows. It shows two columns below 760 px and four above.
- **Supply chain.** No new dependencies. `npm audit` still reports 0 vulnerabilities.

## Summary

| # | Finding | Area | Severity | Decision |
|---|---|---|---|---|
| Q1 | The Harbour Loft's boat never appeared in the pixel art | QA: functional | Medium | Fix |
| Q2 | One Tatami Hall dust mote drew no pixels | QA: visual | Low | Fix |
| Q3 | Long names were cut off in the HUD on phones | QA: layout | Low | Fix |
| Q4 | Select cards in a row had different heights | QA: visual | Low | Fix |
| Q5 | Legibility was only measured in a 16:9 frame | QA: test coverage | Low | Fix |
| Q6 | The JavaScript bundle grew to 565 kB | QA: performance | Info | Accept, revisit in milestone 9 |
| R1 | One neon sign's dip counted as a flash | Red team: photosensitivity | Low | Fix |
| R2 | New designs could read as characters from other games | Red team: originality | Info | Accept |
| R3 | Real martial-art traditions are depicted | Red team: representation | Info | Accept, review before ship |
| R4 | The automated checks only guard against regressions | Red team: test strength | Info | Accept |
| R5 | The rain is a fast-moving fine pattern | Red team: photosensitivity | Info | Accept |

## QA

### Q1. The Harbour Loft's boat never appeared in the pixel art (Medium, Fix)

The spec's motion for the Harbour Loft is a boat drifting across the window. In the vector art the boat sailed, but its pixel layer was empty, so the game showed an empty window. To pixelate one layer on its own, the generator hides the whole stage and shows only that layer. The window's clip shape was hidden with everything else, and a hidden clip shape clips everything away.

**Fix:** the generator now leaves clip paths and masks visible. A layer with its own window (`data-px-clip`) is drawn whole and clipped by the game. A unit test now requires every moving layer to draw at least one pixel, and it failed on the old data. Screenshots with the animation frozen show the boat cut off at the window's left edge as it enters, whole in the middle, and cut off at the right edge as it leaves.

### Q2. One Tatami Hall dust mote drew no pixels (Low, Fix)

One of the twelve motes was centred exactly on a pixel corner. Its coverage split four ways, so no pixel reached the threshold. The same new test caught it.

**Fix:** the mote moved two stage units, onto the middle of a pixel.

### Q3. Long names were cut off in the HUD on phones (Low, Fix)

At 320 px every HUD name was cut off with an ellipsis, and at 412 px "Ana Beatriz Vilar" was too. This predates milestone 4 ("Nok Cha…"), but the new names made it worse: "Ozeki Tetsuya" was cut to "OZEKI T…", which is his sumo rank, not his name.

**Fix:** each fighter record has a `shortName`, the name they go by: Ji-woo, Mei Lin, Tetsuya and so on. Below 600 px the HUD shows the short name. From 600 px the full name fits at every width tested. The end-to-end layout test now fails if any HUD name is cut off. With the short names removed, it failed whenever the CPU drew Ana. The rig lab and the README sprite sheet now use the same field instead of keeping their own lists.

### Q4. Select cards in a row had different heights (Low, Fix)

"Ana Beatriz Vilar" wraps to two lines on a card, so her card stood taller than the other three in its row.

**Fix:** every card in a row now stretches to the tallest card's height. Measured at 1280×800 and on a Pixel 7.

### Q5. Legibility was only measured in a 16:9 frame (Low, Fix)

The legibility test placed each fighter where a 16:9 arena puts them. On a portrait phone the frame crops the stage to its middle columns and draws the fighters at 0.87 scale, so they stand on different stage pixels.

**Fix:** the test also checks the phone placement, measured in the browser on a Pixel 7. The lowest there is 0.50, Mei Lin on the Rooftop Stadium.

### Q6. The JavaScript bundle grew to 565 kB (Info, Accept)

The bundle went from 336 kB (98 kB gzipped) to 565 kB (152 kB gzipped). Most of the growth is the generated pixel art for the six new fighters and stages. The select screen needs all eight at once, so splitting would only help the arena. `vite.config.ts` now sets the size warning at 700 kB, so a further jump still warns. Milestone 9 (polish and ship) can revisit this, for example by loading the stage data separately.

## Red team

### R1. One neon sign's dip counted as a flash (Low, Fix)

The Neon District's signs dim briefly, twice a cycle, each on its own 5.7 to 8.6 second rhythm. WCAG counts a flash as a change of at least 0.1 in relative luminance, where the darker state is below 0.8. The yellow sign, the brightest, changed by 0.12 at its deeper dip. That is one flash about every two seconds on a small area, far inside the three-a-second limit, but the milestone 3 floodlights were kept under 0.1 (milestone 3, R1).

**Fix:** the dips are shallower (to 90% and 92% opacity). The largest change is now 0.075, so no dip counts as a flash. Dips on any one sign stay at least 2.1 seconds apart. Reduced motion stops them.

### R2. New designs could read as characters from other games (Info, Accept)

The spec forbids copied character designs. Some of these arts have famous fighting-game characters, so each new design was checked against the obvious one:
- **Dmitri** is a big Russian grappler, a well-worn archetype. He wears a blue judogi, with a flat-top and a full beard: no wrestling trunks, mohawk or scars.
- **Tetsuya** has no face paint and wears a purple mawashi with a fan topknot.
- **Mei Lin** wears a long braid and a mandarin jacket over trousers, not twin buns or a qipao.
- **Ji-woo** has black spiky hair and a plain white dobok with a blue collar: no jacket, gloves or dyed hair.
- **Ana** and **Ravi** wear their arts' own training dress: white trousers and a cord for capoeira; a waistcloth and oil for Kalaripayattu.

The names, arts and stages come from the spec. The 16-bit look removed Rei's headband for the same reason. No change.

### R3. Real martial-art traditions are depicted (Info, Accept, review before ship)

Each fighter wears their art's real training dress. Skin tones come from each fighter's palette, and faces stay minimal, as the spec requires (eyes, brows and a mouth line). Nothing is exaggerated for comedy. A check by people who practise these arts, before the game ships, would still be worth having. This is noted for milestone 9.

### R4. The automated checks only guard against regressions (Info, Accept)

The silhouette and legibility thresholds (0.8 overlap, 40% clear) sit just past today's worst cases (0.73 and 0.46). They catch a fighter or stage that gets worse, but they do not show that a design reads well. They also measure only the standing frame. The rig lab's "On every stage" grid stays the place for a person to judge, and the README records how the numbers were chosen.

### R5. The rain is a fast-moving fine pattern (Info, Accept)

The Neon District's rain loops every 0.35 seconds as thin diagonal streaks. This is motion, not a change in brightness, so it is not a flash. The streaks are sparse, thin and drawn at 55% opacity, which keeps them far from the dense high-contrast stripes that trouble pattern-sensitive viewers. Reduced motion stops it.

## Earlier follow-ups

No findings from the milestone 2 or 3 reviews were planned for this milestone. Milestone 3's Q6 (leaving a match partway) remains planned for milestone 9.
