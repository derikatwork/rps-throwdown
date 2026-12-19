# The 16-bit look

The game draws its fighters, stages and hand icons as 16-bit pixel art. The art is still SVG made in this repo: the spec allows no raster images, so every sprite is a set of crisp SVG paths, one per colour.

## Where the pixels come from

The hand-drawn vector art stays the source. The fighters are drawn on the shared rig (`src/fighters`) and the stages are 960×540 SVG (`src/stages`), exactly as the spec's art standard describes. `npm run pixelate` turns that art into pixel data:

```bash
npm run pixelate
```

It starts the Vite dev server, opens `scripts/pixelate/index.html` in Chromium (from `@playwright/test`), and writes four files to `src/pixel/data`. Commit them. The game reads only those files; it never rasterizes anything at run time.

| Step | Fighters | Stages |
|---|---|---|
| Size | 60×88 pixels, one pixel for every 2.5 rig units, plus a 1-pixel outline: 62×90 with the feet on row 85 | 320×180, one pixel for every 3 stage units; the ground line (y=460) is row 153 |
| Render | Each part at 4× | At 1× |
| Down to pixels | Majority vote over each 4×4 block, using only the fighter's own ten colours, so edges stay hard | — |
| Colours | The fighter's palette, snapped to 15-bit colour (32 levels a channel, as the 16-bit consoles had) | 28 colours picked by k-means, snapped to 15-bit colour |
| Shading | A dark outline in a tone of the colour it wraps; a rim light on upper-left edges and a shade on lower-right ones | 2×2 dither patterns (25%, 50% or 75%) between close colours, where a gradient needs them |
| Clean-up | Lone pixels whose four neighbours agree take their colour | The same |

`scripts/pixelate/quantize.ts` holds these steps as pure functions with unit tests. `scripts/pixelate/sources.tsx` builds the SVG markup for every fighter part, hand icon and stage.

### Fighters are drawn in parts, like the rig

A fighter is a body and a lead arm laid over it, just as the rig draws them:

- **Body:** two frames for the idle breath. The second is squashed toward the feet so the shoulders drop exactly one pixel.
- **Arm:** one frame per angle (rest 48°, mid 30°, high 12°, throw 0°, win −46°) for each hand pose. The rig's `hand()` draws the hand in every frame, so all fighters still share one hand, as the spec requires. The arm has its own outline except at the shoulder joint.

The arena shows a frame per state, and CSS swaps frames in whole steps the way sprite animation did. The pump runs rest → mid → high → mid → rest three times. The idle breath swaps the two body frames, and the arm with them: the arm is drawn twice, the second copy a pixel lower (a fixed SVG `translate`), and `visibility` shows one copy at a time. Nothing on a sprite moves by a CSS transform, because the browser draws an animated transform between screen pixels and blurs the sprite (review ART-8; `src/pixel/pixel.test.tsx` and `e2e/match.spec.ts` check it). With reduced motion turned on, the fighters hold still.

### Stage boxes are drawn at whole scales

`StageBox` (`src/screens/StageBox.tsx`) puts a fighter on their stage in select, the starter pick, the NEW CHALLENGER card, the result and the account page. Its scale `--sb-s` is a whole number of CSS pixels per stage pixel, never under 1, and the fighter's pixel is the stage's pixel. A box narrower than the stage at that scale crops it, centred, and keeps the fighter's feet in view, rather than shrinking it, so no pixel is dropped and the dithers stay crisp (review ART-7). The card's motion moves the stage and the fighter with `left` in `steps()`, which the browser paints on whole pixels, and stamps the banner at 3×, 2× and its own font size (review ART-1). `e2e/pixels.ts` checks this on screenshots: with the stage hidden behind pure green, a crisp sprite shows only its own colours. The arena still scales by the screen (backlog BL-9).

Only the current hand pose is ever in the DOM, so the markup can't give a pick away before the throw. The end-to-end tests check this.

A locked fighter is drawn in black (`SILHOUETTE` in `src/pixel/PixelArt.tsx`) with a one-pixel rim in `#8c84a5`, 5.96:1 against the black: every pixel that touches the body or the arm, diagonals included. A seam of up to 4 pixels that the figure closes round, between an arm and the body, is filled black rather than dotted with rim; a bigger gap, such as Mei Lin's arm against her body, is part of the shape and is rimmed. The game works the rim out from the same frames, one for each arm frame in each breath copy, so it follows the frame on show. Black alone vanished on the darker stages (review ART-6). `src/pixel/roster.test.ts` renders each locked fighter on their own stage, where a stage box stands them, and requires 95% of the outline's edge at 3:1, no dots of rim inside the figure, and every gap of more than 4 pixels left open.

### Animated stage layers

Elements marked `data-px` in a stage are left out of the still image and pixelated on their own, keeping their class and timing. `data-px="name"` becomes a `px-name` layer, and `src/pixel/pixel.css` moves it in whole pixels:

| Stage | Layer | Motion |
|---|---|---|
| Hall of the Shrine | `px-petal` | Cherry petals drift down a pixel at a time |
| Rooftop Stadium | `px-flood` | Floodlight cones, dithered at 60% (`data-px-alpha="dither 0.6"`), with a shallow flicker |
| Neon District | `px-rain`, `px-neon` | Rain falls in a lattice that loops seamlessly; the signs dim briefly now and then |
| Beach at Sundown | `px-surf` | Two foam lines roll in and out |
| Harbour Loft | `px-boat` | A junk boat crosses the window in 70 s, clipped to the window |
| Tatami Hall | `px-mote` | Dust motes drift through the light shafts |
| The Dohyo | `px-tassel` | The four tassels sway a pixel either way |
| Backwater Temple | `px-flame` | The lamp-tower flames flicker up a pixel |

`data-px-alpha` can also be a number of alpha steps; by default, each pixel is either fully there or fully clear. Animated layers are pixelated with a 16-pixel margin round the stage, so they can start off screen and move in.

`data-px-clip="x y w h"`, in stage units, gives a layer a window it shows through, such as the boat behind the Harbour Loft's window frame. The layer is drawn whole, without the clip paths around it in the vector art. The game clips it to that window, and the clip stays put while the layer moves.

To draw one layer alone, the generator hides the whole stage and shows only that layer. Clip paths and masks are shown too: a hidden clip shape clips everything away. That is how the boat first came out empty, and why every layer is now tested to draw at least one pixel.

Every stage must have at least one moving layer, and every layer's class must stop when the stage is paused or the player asks for reduced motion. The unit tests check all three.

### The arena's seam

Both home stages and the seam share one 320×180 SVG, so they share a pixel grid. The seam is a 1-pixel staircase from 56% of the width at the top to 44% at the bottom, and each stage is clipped to its side of it (`src/pixel/seam.ts`). On each reveal it flashes 3 pixels wide.

### Specials are drawn by code

The specials (milestone 5, `src/fx`) don't go through the generator. Each is a short reel of frames drawn straight into a sparse pixel canvas (`src/fx/pixels.ts`) with a few shape helpers: lines, arcs, rings, discs and small stamped pictures such as Tetsuya's palm. The canvas uses the sprite grid, so an effect pixel is the same size as a fighter pixel. Each special has four tones: white, the fighter's special colour, and that colour mixed 40% and 70% toward the ink outline colour.

A reel is drawn for a winner on the left, facing right, with the loser's box a measured gap away. On the right it is mirrored as a whole. The frames are SVG paths, one per tone, shown and hidden in whole steps through the Web Animations API, so effects move the way the sprites do. The reels are plain data, so unit tests check every one for direction, reach, timing and flash area without a browser.

The finishers (milestone 6, `src/fx/finisherReels.ts`) are drawn the same way, on the same grid and in the same four tones, and share the specials' geometry, placing and moves (`src/fx/reel.ts`). A finisher is longer, about 1.8 seconds of its own inside the 4.5-second sequence, and moves the fighters more: steps in, lifts, quarter-turns (Ana's cartwheel) and squashes (Rei's opponent folding), always in whole pixels. Each one also has a single still picture for the reduced-motion version. Their reel is drawn inside the arena's camera, so when the camera pushes in to 1.35, an effect pixel still matches a fighter pixel. The tests hold them to a per-pixel flicker rule rather than the specials' area cap: in any second, fewer than 800 sprite pixels may change more than six times.

## Keeping the data in step with the art

Running the generator records a hash of all the markup it read, plus `GENERATOR_VERSION` and the sizes (`src/pixel/data/source.ts`). A unit test rebuilds the markup in Node and compares hashes. If anyone changes a fighter, the rig, a stage or the sizes without regenerating, `npm test` fails and says to run `npm run pixelate`. Bump `GENERATOR_VERSION` when a change to the generator itself (the quantizer or the page that renders the art) alters its output; milestone 4 bumped it to 2 for clipped layers.

The test can't rerun the generator itself, because that needs a browser and Chromium's anti-aliasing could differ slightly between machines. The hash check is deterministic.

## Adding a fighter or stage

Milestone 4 added six of each this way.

1. Draw it as vector art, as the spec's art standard describes, and add it to `ROSTER` or `STAGES`.
2. Mark any animated stage layers with `data-px`. Give each layer's class a CSS animation in both `src/stages/stages.css` (vector) and `src/pixel/pixel.css` (pixel), and add it to the paused and reduced-motion rules in each.
3. Run `npm run pixelate`. Check the result in the rig lab (`#lab`), which can flip between the sprites and the vector source, and on the select screen.
4. Run `npm test`. `src/pixel/roster.test.ts` checks the milestone 4 rules for every fighter and stage:
   - **Silhouettes:** no two standing sprites overlap by more than 0.8 (intersection over union), at full size or at a quarter size.
   - **Legibility:** on every stage, on both sides, at least 40% of a fighter's pixels differ from the stage behind them by a ΔE76 of 30 or more.

   If a check fails, the rig lab's **On every stage** grid shows the fighter where the arena puts them. Change the stage's colours behind the fighters, or the fighter's palette, and rerun the generator.
5. Commit the art and the regenerated `src/pixel/data`.

## Where this departs from the spec

- **Typography.** The spec asks for a heavy condensed sans and a monospace. The 16-bit look uses one pixel face, Press Start 2P (SIL Open Font License), self-hosted through Fontsource. It is sized in steps (8, 10, 12, 16, 20, 24 px and up), because the font is drawn on an 8-pixel grid.
- **Chrome.** Health segments, the timer and buttons have hard pixel borders, bevels and drop shadows, and no rounding or skew. Borders and shadows are whole multiples of a chrome pixel (`--px`: 2, 3 or 4 CSS pixels by screen size).
- **Rei's headband.** A white gi with a red headband reads as a famous character from another fighting game, so Rei's hair is now tied back in a low bun with a navy tie, and Rei's accent colour moved from red to navy.
- **Motion.** Sprites, hit shakes, the seam flash and the timer bar move in steps rather than tweening. The hit flash is a single white flash, and a lost health segment flashes once and breaks into two pixel shards. Both stay far inside the three-flashes-a-second limit.
