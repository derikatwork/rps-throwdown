# Graphics Artist report: PR 9 (milestone 8), round 1, 2026-12-18

**Build:** 7427744 · **What I checked:** the visual work PR 9 adds, in the running build (`npm run build -- --mode e2e`, `vite preview` on port 4303, Chromium at deviceScaleFactor 1):
- the NEW CHALLENGER card for all eight fighters in the rig lab (`/#lab`), frame by frame. I paused each beat's CSS animation with the Web Animations API and stepped it to the middle of every `steps()` frame: the stage slide (6 frames), the walk-on (8), the name and art print (one frame per letter), and the banner stamp (4);
- locked silhouettes on every fighter's own stage, in ranked select and on the account roster;
- the account page: the starter on their home stage, the roster grid, the PERFECT tag, progress bars and the delete button in every state;
- the SPEC hard rules on the built bundle (no emoji, no raster images, no icon fonts), font glyph coverage, the font's licence data, asset records, and the size cost.

Every number below was re-run on 2026-12-19, after the stack restart, against a fresh preview server on 4303. I used three of my own `@example.com` accounts: account 1 (Nok starter, 6 recorded matches, one perfect), account 2 (Rei starter) and account 3 (Ji-woo starter). Evidence is in `/tmp/claude-0/s/754126305224/scratchpad/agents/art/r2/`, written below as `<art>/`.

**How the pixel checks work:** the stage is hidden and the stage box filled with pure green (`#00ff00`). Then I count the pixels in a sprite's box that are neither one of the sprite's own palette colours (read from its SVG `fill`s) nor the green. A crisp sprite scores 0. Every such pixel is a blend, made when the browser resamples the sprite. For stages and text, the allowed colours are the stage's own fills, or the banner's three colours.

**Tools run:** `npm run build -- --mode e2e`: pass (CSS 40.82 kB, main JS 754.49 kB, Account chunk 12.81 kB) · base `e5af920` built the same way for the size comparison: pass · `npx vitest run src/pixel src/screens/challenger.test.tsx src/stages`: 122/122 pass · Playwright scripts `<art>/*.cjs`: all ran · Python/Pillow pixel scripts (`offpal.py`, `offmask.py`, `silcontrast.py`, `woffname.py`): all ran · SVGO: not run, because PR 9 adds no SVG asset files (the card and the account page reuse the milestone 4 sprite and stage data) · `npm test` (full), `npm run test:db`, `npx playwright test`: not run by me, because the Developer and QA own them and nothing in my findings depends on them.

**Summary:** defects: Critical 0 · High 0 · Medium 0 · Low 5; pre-existing 4 (Medium 1, Low 3); enhancements 1

## Findings

### ART-1: [NEW CHALLENGER] The card's motion draws the sprite, stage and banner off the pixel grid, so they blur
- **Type:** defect
- **Severity:** Low
- **Route to:** Designer
- **Stage of origin:** 2 Build
- **Where:** `src/screens/screens.css:351-352` (`challenger-slide`), `:356-357` (`challenger-walk`), `:374-379` (`challenger-stamp`).
- **Steps or proof:** In the lab, play the card for each fighter at 1280×900. Pause each animation and step it frame by frame (`<art>/frames.cjs`, `<art>/walk-iso.cjs`, `<art>/walk2.cjs`, `<art>/stage-iso.cjs`, `<art>/banner.cjs`).
- **Expected:** "Every pixel is a crisp square; motion moves in whole frames" (`src/pixel/pixel.css:1-2`, and the brief's standard: no sub-pixel positions or smoothing on pixel sprites). Every frame of the card should be as sharp as the finished card.
- **Actual:**
  - **The finished card is crisp.** All 8 fighters have 0 blended pixels and 17–33 colours, at 1280×900 and 390×844 (`<art>/sprite-iso.cjs`, output `<art>/iso/iso.json`).
  - **Walk-on.** Each step is 45% of a 121.31 px box (54.59 px), and the walk starts from x = 579.34. So all 8 frames land on a fraction of a pixel: x = 142.62, 197.21, …, 524.75. Every fighter fully on the stage shows 1,658–2,083 blended pixels of 21,594 (about 9%) and 178–366 colours. The mask `<art>/mask-Rei-walk6.png` shows a column of blends down every vertical colour edge. Side by side with the finished sprite: `<art>/zoom-Ravi-walk6-vs-done.png`.
  - **Cause, by control** (`<art>/translate-control.cjs`, Rei and Ravi, finished card, the fighter held with a static `translate`):

    | Held at | Composited (as an animation is) | Blended pixels |
    | --- | --- | --- |
    | x = 470.164 | no | 0 |
    | x = 470.344, 470.164 or 469.844 | yes | 1,655 (Rei) / 1,896 (Ravi) |
    | x = 470.000 or 579.000 | yes | 0 |

    An animated layer is crisp only at a whole-pixel x.
  - **Stage slide.** The steps are 95.33 px. Four of the six frames land on thirds of a pixel (x = 860.67, 765.33, 574.67, 479.33), and these frames have twice the blends of the whole-pixel frames (956 and 670):

    | Fighter | Fractional frames | Whole-pixel frames |
    | --- | --- | --- |
    | Rei | 16.1–16.7% | 8.1–8.6% |
    | Ana | 27.9–28.3% | 17.0–17.1% |

    The other six fighters follow the same pattern (`<art>/stage/stage.json`).
  - **Banner stamp.** The pixel-font band is scaled by 2.2, 1.9, 1.6 and 1.3, and fades in at opacities 0.25, 0.5 and 0.75 over the stage (computed style at 20–300 ms). At scale 1.3 the text box shows 289 colours, and at 1.6, 620. Set crisp, the same banner shows 43 colours (ART-2). Frames: `<art>/sheet-Ana-stamp.png`.
- **Evidence:** the scripts and images above. The frame screenshots for all 8 fighters are in `<art>/frames/`.
- **Recommended fix:**
  - **Walk-on and slide.** Move them in whole pixels. The lowest-risk way is to animate a property that isn't composited, such as `left` or `margin-inline-start`, with the same `steps()`. Painted frames snap to the pixel grid: the static control shows 0 blends at x = 470.164. With 6 to 8 frames, the paint cost is negligible. Otherwise, place the fighter at a whole pixel (CSS `round()`) and make each step a whole number of pixels.
  - **Stamp.** Use whole-number scales from a crisp base size (for example 3×, 2×, 1×, or font-size steps of 8 px), and cut it in with no part-opacity frames.
  - **Regression test.** Add a Playwright test that pauses each beat on each frame and asserts 0 blended pixels in the sprite box, as `<art>/walk2.cjs` does.

### ART-2: [Type] The pixel font is set off its 8-pixel grid in the card and on the account page
- **Type:** defect
- **Severity:** Low
- **Route to:** Designer
- **Stage of origin:** 2 Build
- **Where:**
  - the card: `screens.css:365` (banner `clamp(14px, 6.2cqw, 34px)`), `:387` and `:415` (name `clamp(12px, 4.6vw, 20px)` and `clamp(12px, 2vw, 20px)`), `:406` (name 28px), `:401` (note 9px);
  - the account page: `:432` (handle `clamp(16px, 6.4vw, 32px)`), `:441` and `:510` (section titles 14px and 18px), `:511` (stat value 28px).
- **Steps or proof:** read the computed font sizes in the finished card at six screen sizes (`<art>/cardsizes.cjs`) and on the account page (`<art>/acct2.cjs`). Then count the banner's colours as built and set crisp (`<art>/banner.cjs`, `<art>/weight.cjs`).
- **Expected:** `docs/design/pixel-art.md`, "Where this departs from the spec": Press Start 2P "is sized in steps (8, 10, 12, 16, 20, 24 px and up), because the font is drawn on an 8-pixel grid."
- **Actual:**
  - **Card sizes.** The banner is 17.856 px at 360×740, 19.716 px at 390×844, 24.632 px at 844×390, 20.252 px at 667×375 and 31.744 px on desktop. The name is 16.56, 17.94, 16.88 and 13.34 px on phones, and 28 px on desktop. The note is 9 px.
  - **Account sizes.** The handle is 24.96 px at 390. The section titles are 14 and 18 px, and the stat values 28 px.
  - **Effect.** Glyph pixels come out unevenly 2 and 3 px wide (`<art>/zoom-banner-390-asbuilt-vs-16px.png`: as built on top, 16 px below). The finished banner at 1280×900 shows 405 colours. At weight 400 it shows 255; at 400, 32 px and a whole-pixel position, 13.
  - **Bold.** The banner and name are also faux-bold (computed `font-weight: 700`; the face has only 400). The UX report already raises this as UX-3; fixing it is part of getting the type crisp.
- **Evidence:** `<art>/banner/` (screenshots per frame and size), and the console output of `cardsizes.cjs` and `weight.cjs` quoted above.
- **Recommended fix:**
  - Use the documented steps only. Banner: 16, 24 or 32 px by breakpoint, in place of `6.2cqw`. Name: 16 px on phones (Ana Beatriz Vilar is 17 × 16 = 272 px, which fits the 288 px stage at 360 px wide) and 24 or 32 px on desktop. Note: 8 px. Handle: 16, 24 or 32 px. Section titles: 16 or 24 px. Stat values: 24 or 32 px.
  - Set `font-weight: 400` on the banner and the name.
  - Add a unit or e2e check that every computed `font-size` set in Press Start 2P is one of the allowed steps.

### ART-3: [NEW CHALLENGER] The name print flashes a 1-px sliver of the next letter
- **Type:** defect
- **Severity:** Low
- **Route to:** Designer
- **Stage of origin:** 2 Build
- **Where:** `screens.css:382-399` (the `clip-path: inset()` print).
- **Steps or proof:** step the `challenger-print` animation through every letter of every name at 1280×900 (`<art>/frames.cjs`). In each frame, look in the empty eighth glyph column just left of the clip edge for ink that isn't the shadow (a script over `<art>/frames/report-1280x900.json`).
- **Expected:** each step shows whole letters only.
- **Actual:** 20 of 86 name frames show a 1-px half-tone column of the next letter (for example `#957537`, half amber, at x = 513 in Ana's frame 4). The name box starts at a fractional x (401.98 for Ana), so the clip edge cuts a glyph's first pixel column. Zoomed: `<art>/zoom-Ana-name4-sliver.png` and `<art>/zoom-name-sliver-MeiLin8-Jiwoo7.png`.
- **Evidence:** as above.
- **Recommended fix:** reveal whole glyph cells at whole pixels:
  - snap the name's box to a whole pixel, and use an 8-px-step size (ART-2) so each cell is a whole number of pixels wide; or
  - render each letter as its own span and show the spans in steps with `visibility`, which can't leak a part of a letter.

  Regression test: the same per-frame check.

### ART-4: [NEW CHALLENGER] The stage slide isn't clipped to the card: it crosses the card's frame, and the overlay scrolls sideways
- **Type:** defect (the UX report found the same issue independently as UX-4; fix it once)
- **Severity:** Low
- **Route to:** Designer
- **Stage of origin:** 2 Build
- **Where:** `screens.css:320-327` (`.challenger`, `overflow-y: auto`) and `:351-352`.
- **Steps or proof:** `<art>/scrollbar.cjs`, with Chromium's scrollbars shown (as on Windows and most Linux desktops), stepping the slide.
- **Expected:** the stage slides in inside the card's window, and nothing outside the card moves.
- **Actual:**
  - **Over the frame.** The framed stage starts 110% to the right and slides across the card's own bone frame and the dimmed backdrop (`<art>/sheet-Ravi-slide.png`).
  - **At 1280×900.** For frames 1–3 the overlay is 200, 104 and 9 px too wide, and shows a 15 px horizontal scrollbar. When the scrollbar goes, the card jumps 7.5 px (card y 173.53 → 181.03) (`<art>/sheet-scrollbar-1280.png`).
  - **At 390×844.** The scrollbar shows for all 6 frames, and the card jumps 7.5 px (220.20 → 227.70).
- **Evidence:** `<art>/scrollbar-1280x900-slide*.png` and `<art>/scrollbar-390x844-slide*.png`.
- **Recommended fix:**
  - Clip the slide to the card, with `overflow: clip` on `.challenger-card` (its padding leaves room for the stage's drop shadow), or slide the stage art inside a fixed stage frame.
  - Set `overflow-x: clip` on `.challenger`.
  - Regression test: no horizontal overflow on `.challenger` on any slide frame.

### ART-5: [Palette] New colours bypass the design tokens
- **Type:** defect (the UX report found the same issue independently as UX-13; fix it once)
- **Severity:** Low
- **Route to:** Designer
- **Stage of origin:** 2 Build
- **Where:** `screens.css:492`, `:498`, `:502` and `:505` (`#ff8197`, `#ff5c77`, `#ff9aac`), and `:327` (`rgb(7 6 11 / 0.88)`).
- **Steps or proof:** `git diff e5af920...7427744 -- '*.css' | grep '^+' | grep -oi '#[0-9a-f]\{3,8\}\b\|rgba\?([^)]*)'` finds those four. The same search over the base's `screens.css` and `arcade.css` finds no raw colours: PR 9 is the first to use them.
- **Expected:** role card, "use colours from the design tokens only"; `tokens.css` holds the palette.
- **Actual:**
  - **The delete button.** It looks right (`<art>/sheet-danger-states.png`: disabled, enabled, hover, pressed, focus), but its highlight and hover colours are raw hex values. `tokens.css` has only `--danger` and `--danger-shade`.
  - **The card's scrim.** It is `--black` at 88%, written out as a raw `rgb()` value.
- **Evidence:** as above.
- **Recommended fix:** add tokens (for example `--danger-light`, `--danger-hover`, `--danger-hover-light` and `--scrim`) to `src/styles/tokens.css`, and use them.

### ART-6: [Locked silhouettes] Black silhouettes nearly vanish on the darker stages (Ji-woo 1.19:1)
- **Type:** pre-existing defect. Milestone 7's select already drew locked fighters as black silhouettes on their stage. PR 9 moves the card into `src/screens/RosterCard.tsx`, adds it to the account roster, and is the milestone SPEC gives "locked silhouettes with progress" to. Under the shop's rule, a defect in code this item relies on is this item's to fix.
- **Severity:** Low
- **Route to:** Artist
- **Stage of origin:** 1 Design
- **Where:** `src/fighters/rig.css:21` (`filter: brightness(0)`), `src/screens/RosterCard.tsx:33-35`.
- **Steps or proof:**
  - Ranked select at 1280×900 and 390×844, for account 2 (Rei starter: the other seven are locked) and account 3 (Ji-woo starter: Rei is among the locked), so every fighter is seen locked on their own stage (`<art>/sil2-signin.cjs`).
  - `silcontrast.py` compares the black silhouette with the stage pixels within 3 px of it.
- **Expected:** SPEC, Art standard: "Silhouette first: each fighter must be identifiable in pure black" and "Keep each fighter legible against their own stage"; SPEC, Progression: "Players should always know what they are chasing." Non-text contrast of 3:1 (WCAG 1.4.11) is a reasonable bar for a shape meant to be read.
- **Actual:** mean contrast of the surrounding stage against the black, at 1280×900 (390×844 within 0.1):

  | Fighter | Contrast | Surrounding pixels under 3:1 |
  | --- | --- | --- |
  | Ji-woo | **1.19:1** | 99% |
  | Mei Lin | 1.92:1 | 91% |
  | Tetsuya | 2.08:1 | 89% |
  | Dmitri | 2.20:1 | 83% |
  | Nok | 3.45:1 | |
  | Rei | 4.06:1 | |
  | Ravi | 4.36:1 | |
  | Ana | 5.88:1 | |

  Ji-woo's legs and lower body merge into Neon District's floor (`<art>/locked-jiwoo-1280-native.png`, all eight in `<art>/sheet-locked-all8-1280.png`). `src/pixel/roster.test.ts` checks that silhouettes differ in shape (IoU), but never checks them against a stage, so nothing catches this.
- **Evidence:** as above. `<art>/sil/boxes-*.json` and `<art>/sil/select-*.png`.
- **Recommended fix:**
  - Give locked silhouettes a 1-sprite-pixel rim in a chrome tone (for example `--ink-3` or `--bone-dim`), generated as an outline path in the pixel data so it stays crisp. Avoid a blur-based filter.
  - Or lighten the stage behind a locked fighter.
  - Extend `roster.test.ts` so that, on each fighter's own stage, a set share of the silhouette's edge pixels meets 3:1.

### ART-7: [Scaling] Stages and sprites are drawn at non-integer scales: dithers blur, pixels come out uneven, and phones drop pixels
- **Type:** pre-existing defect. `StageBox` dates from milestone 7. PR 9 relies on it for the card, the account starter and the account roster.
- **Severity:** Low
- **Route to:** Designer (sizing), with the Artist to retest
- **Stage of origin:** 1 Design
- **Where:** `src/screens/screens.css:46-60`. `--s` follows the box, and `--fig-h: 100 × s` for a 90-row sprite, so a sprite pixel is 10/9 of a stage pixel and the two can never both be whole.
- **Steps or proof:** `<art>/cardsizes.cjs`, `<art>/stage-scale.cjs`, `<art>/acct2.cjs`, and the widths that rounding gives each of the sprite's 62 columns.
- **Expected:** pixel art drawn at a whole multiple of its size (no sub-1× downscaling, even pixel sizes, crisp dithers).
- **Actual:**

  | Where | CSS px per sprite pixel | Effect |
  | --- | --- | --- |
  | Card, 1280×900 | 1.957 | 59 columns 2 px wide, 3 columns 1 px |
  | Account starter | 2.269 | 45 columns 2 px wide, 17 columns 3 px |
  | Select and account roster, 1280×900 | 1.167 | |
  | Select and account roster, 390×844 | **0.773** | 14 of 62 columns, and 20 of 90 rows, drop out |

  - **Dropped pixels.** On the phone roster, Rei's outline and face break up (`<art>/zoom-roster-390-rei.png`).
  - **Stage dithers.** The card's stage is 1.761 CSS px per stage pixel. The same 271×316 region shows 1,462 colours as built and 165 at exactly 2 px per stage pixel (Rei; Ana 1,781 against 145, Ravi 836 against 66). The 2×2 dither patterns smear (`<art>/zoom-stage-dither-1761-vs-2x-Rei.png`).
  - **Uneven pixels.** Account starter: `<art>/zoom-account-starter-nok.png`.
  - **At 360×740** the card's stage falls just under 1× (0.992).
- **Evidence:** as above.
- **Recommended fix:**
  - Snap `--s` to a whole number of CSS px per stage pixel (`round(down, …, 1px)`, never below 1).
  - Make the sprite pixel a whole multiple of the stage pixel, for example `--fig-h: 90 × s`, or a 2× sprite.
  - Size the select and roster cards so the sprite is never under 1× (for example one column under about 420 px wide).

  This is large, and it touches select and the arena too, so the team may want it as its own sprint.

### ART-8: [Sprites] With motion on, the lead arm is resampled: blends at every idle-breath frame
- **Type:** pre-existing defect. `src/pixel/pixel.css` is from milestone 4. PR 9 relies on it: the card's raised-fist pose and the account starter are drawn this way.
- **Severity:** Low
- **Route to:** Artist
- **Stage of origin:** 2 Build
- **Where:** `src/pixel/pixel.css:11` and `:14` (`.pfig-arms { animation: pfig-breath-arm … }`, a CSS `transform` on the arm group).
- **Steps or proof:** `<art>/breath.cjs` holds every animation at 0 ms and at 900 ms on the finished card with motion on. `<art>/arm-select.cjs` does the same on guest select.
- **Expected:** 0 blended pixels, as with reduced motion (ART-1's control).
- **Actual:**
  - **The card.** 454 blended pixels for Rei at both 0 ms and 900 ms, 457 for Tetsuya and 432–434 for Ravi. The mask shows they are all on the arm (`<art>/mask-Rei-done-motion.png`).
  - **Guest select, milestone 7 code.** 229–252 blended pixels on Rei, Nok and Ji-woo.
  - **With reduced motion,** where the animation is off, both are 0.
- **Evidence:** as above.
- **Recommended fix:**
  - Drop the CSS transform on `.pfig-arms`. Generate the 1-px-lower arm frames as data, as the body's two breath frames already are, and swap them with `visibility` in the same `steps(1)` rhythm.
  - Regression test: 0 blended pixels at both breath frames with motion on.

### ART-9: [Licensing] No asset register, and the font's licence text doesn't ship with the build
- **Type:** pre-existing defect. The font came with commit `30e6243`, "Give the game a 16-bit look". PR 9 relies on it for every new label, and adds two new documentation PNGs and changes three, all unrecorded.
- **Severity:** Medium. No user sees it, but it is a licence-compliance risk the moment the game is deployed (milestone 9), and the role card makes the asset register a Gate 3 and Gate 4 check.
- **Route to:** Artist (with the Repo Admin, in the sprint the owner approved for the missing repo files)
- **Stage of origin:** 2 Build
- **Where:** the repo root (no `ASSETS.md`, `.license` files or `LICENSES/`), `dist/assets/press-start-2p-latin-400-normal-*.woff{,2}`.
- **Steps or proof:**
  - `ls ASSETS* *.license .reuse LICENSES`: none exist.
  - `grep -n -i licen README.md`: no matches. The font's licence is mentioned only in a code comment (`src/main.tsx:3`) and in `docs/design/pixel-art.md`.
  - `python3 -I <art>/woffname.py dist/assets/press-start-2p-latin-400-normal-KLytu4cr.woff` reads the font's name table:
    - nameID 0: `Copyright 2012 The Press Start 2P Project Authors (cody@zone38.net), with Reserved Font Name "Press Start 2P"`;
    - nameID 14: `http://scripts.sil.org/OFL`;
    - nameID 13, the licence text, is absent, and the WOFF and WOFF2 metadata blocks are empty (length 0).

    `dist/` holds no OFL text.
- **Expected:**
  - **Role card.** Record every asset in `ASSETS.md`, or in REUSE-style `.license` files, with its file, source, author and licence.
  - **OFL 1.1, condition 2.** Each copy of the font must carry the copyright notice and the licence itself.
- **Actual:**
  - **The font.** The only third-party asset, Press Start 2P (OFL-1.1, from `@fontsource/press-start-2p` 5.3.1), is recorded nowhere a reader of the repo would look. The deployed build would carry the copyright and a link to the licence, but not the licence.
  - **The documentation images.** The 15 PNGs in `docs/screenshots/` are unrecorded, including PR 9's `account.png` (2560×6288, 364 kB) and `new-challenger.png`.
- **Evidence:** as above.
- **Recommended fix:**
  - Add `ASSETS.md`, listing:
    - Press Start 2P: files, the Fontsource package and version, the copyright line, OFL-1.1, and the Reserved Font Name;
    - all fighter, stage, effect and hand art: original, MIT, generated by `npm run pixelate` from `src/fighters` and `src/stages`;
    - the documentation screenshots: original captures, MIT.
  - Ship the OFL text with the build: copy `node_modules/@fontsource/press-start-2p/LICENSE` into `public/licenses/`, and link to it from the README, or from a credits line in the game.
  - Add a CI check that every file in `docs/screenshots/` and every bundled font has an `ASSETS.md` entry.
  - Have the Repository Administrator record in `ASSETS.md` how the Fontsource Latin subset stands under the Reserved Font Name.

### ART-10: [NEW CHALLENGER] The walk-on is the rest pose gliding in 28-pixel jumps, with no walk cycle
- **Type:** enhancement
- **Severity:** none
- **Route to:** Artist
- **Stage of origin:** 1 Design
- **Where:** `src/screens/NewChallenger.tsx:123-125`, `screens.css:356-357`.
- **Steps or proof:** the walk frames (`<art>/sheet-Tetsuya-walk.png`). Each of the 8 steps moves the unchanged rest sprite 54.6 px, which is about 28 sprite pixels at 1.957 CSS px each. Then the arm swaps straight to the win frame. The sprite data has no walk frames: the body has its 2 breath frames, and the arm has rest, mid, high, throw and win.
- **Expected:** SPEC says only "steps on and strikes a pose", which a glide in steps meets. The PR's "walks on" reads as more than that.
- **Actual:** a glide, then a one-frame pose.
- **Recommended fix:** for the backlog:
  - a 2–4 frame walk cycle per fighter (legs only), generated by `npm run pixelate` from the rig;
  - pass the arm through its existing mid and high frames on the way to the win pose;
  - make each step a whole number of pixels, as ART-1 needs.

## What held up

- **Sprites at rest are crisp.** The finished card has 0 blended pixels for all 8 fighters, at 1280×900 and 390×844, with reduced motion. Locked silhouettes are exactly two colours (pure black on the green) in select at both sizes (`<art>/sprite-iso.cjs`).
- **Locked cards meet SPEC.** Every fighter is seen locked on their own stage, with:
  - the stage visible behind;
  - the name hidden (accessible name "Locked fighter");
  - the condition in plain words, with progress where it can be counted ("0 OF 3 IN A ROW", "0 OF 7 FIGHTERS BEATEN"), and none for Mei Lin's perfect win.

  Re-run after the stack restart (`<art>/sil2-signin.cjs`).
- **SPEC's hard rules hold in the build:**
  - `dist/` holds only JS, CSS, `index.html` and the two font files;
  - the only `data:image` string is the Supabase client's MFA QR code, which the game never uses;
  - there are no icon fonts;
  - the only non-ASCII text PR 9 prints is –, … and ·, and Press Start 2P has a glyph for each, so nothing falls back to another font (`<art>/glyphs.cjs`);
  - the arrows in `src/App.tsx:1` are in a code comment.
- **The PERFECT tag is pixel-true:** 8 px (on the font's grid), exactly three colours, and 0 blended pixels at 1280 and 390. The progress bars are four colours, 0 blended, at both sizes (`<art>/progress.cjs`, after the restart).
- **The delete button's states match the chrome:** bevel, lighter hover, pressed with no drop, and the cyan focus ring (`<art>/sheet-danger-states.png`). Its text contrast is 5.6:1 (`#07060b` on `#ff3355`). The danger form's border is `--danger`.
- **The account starter is "full-size on their home stage":** 204 px tall on a 601×376 stage at 1280×900, in the win pose, standing on the ground line (`<art>/acct/account-1280-top.png`).
- **Reduced motion:** the card opens finished, with 0 card animations running, at 360×740, 390×844, 844×390, 667×375, 1280×800 and 1920×1080 (`<art>/cardsizes.cjs`).
- **Phone layouts:** the longest name fits on one line at 360×740 (16.56 px type, a 19.9 px line). The side-by-side layout at 844×390 and 667×375 needs no scrolling (`<art>/sheet-card-phone.png`).
- **Two cards in turn:** "Unlocked 1 of 2", then "2 of 2", then none left (`<art>/pair.cjs`).
- **Size cost is small**, measured against base `e5af920` built the same way:

  | Asset | Raw | Gzipped |
  | --- | --- | --- |
  | CSS | +7.8 kB | +1.3 kB |
  | Main JS | +9.8 kB | +3.2 kB |
  | New Account chunk | 12.8 kB | 3.8 kB |

  No new art data: the card and the page reuse the milestone 4 sprites and stages. The new documentation PNGs are 2× captures (`account.png` 364 kB). A lossless re-save saves under 1%, so there is nothing material to fix there.
- **Originality:** PR 9 adds no character or stage art. The "NEW CHALLENGER" wording is SPEC's own, and the treatment (a red band with amber pixel type over the fighter's own stage) is generic, not a copy of any game's screen.
- **Unit tests:** the 122 pixel, stage and challenger tests pass.

## Improvements needed
| ID | Title | Type | Severity | Route to | Effort (S/M/L) |
| --- | --- | --- | --- | --- | --- |
| ART-1 | Card motion (walk-on, stage slide, banner stamp) draws pixel art at sub-pixel positions and non-integer scales, so it blurs | defect | Low | Designer | M |
| ART-2 | Pixel font set off its 8-px grid (fluid and odd sizes in the card and account page; faux bold, as in UX-3) | defect | Low | Designer | S |
| ART-3 | Name print flashes a 1-px sliver of the next letter (20 of 86 frames) | defect | Low | Designer | S |
| ART-4 | Stage slide not clipped to the card; the overlay scrolls sideways and the card jumps 7.5 px (same as UX-4) | defect | Low | Designer | S |
| ART-5 | Danger-button colours and the card scrim are raw values outside the tokens (same as UX-13) | defect | Low | Designer | S |
| ART-6 | Locked silhouettes nearly vanish on dark stages (Ji-woo 1.19:1; Mei Lin, Tetsuya, Dmitri about 2:1) | pre-existing defect | Low | Artist | M |
| ART-7 | StageBox scales stages and sprites by non-integer factors: dither blur, uneven pixels, pixels dropped at 0.77× on phones | pre-existing defect | Low | Designer (Artist retests) | L |
| ART-8 | Idle-breath CSS transform resamples the lead arm whenever motion is on | pre-existing defect | Low | Artist | S |
| ART-9 | No ASSETS.md; Press Start 2P's OFL text isn't shipped with the build; documentation PNGs unrecorded | pre-existing defect | Medium | Artist (+ Repo Admin) | S |
| ART-10 | Walk-on is a rest-pose glide with no walk cycle | enhancement | none | Artist | M |
