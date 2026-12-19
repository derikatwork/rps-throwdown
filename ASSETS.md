# Assets

Every asset in the game, where it came from, and its licence. The game's art is code
written in this repository (SPEC.md, "Hard rules"): no emoji, no raster images, no icon
fonts, no third-party sprite packs or copied character designs. The one third-party asset
in the build is the pixel font.

## In the build

| Asset | Files | Source | Licence |
| --- | --- | --- | --- |
| Fighters (8), the rig and their poses | `src/fighters/*.tsx`, `src/fighters/rig.*` | Drawn in this repository as SVG | MIT, this repository's `LICENSE` |
| Stages (8) | `src/stages/*.tsx`, `src/stages/stages.css` | Drawn in this repository as SVG and CSS | MIT |
| Specials and finishers | `src/fx/*` | Drawn in this repository as SVG and CSS | MIT |
| Pixel art (fighters and stages) | `src/pixel/data/*.ts` | Generated from the SVG art above by `npm run pixelate` (`scripts/pixelate/`) | MIT |
| Screen chrome: borders, bevels, colours | `src/styles/*.css`, `src/pixel/pixel.css` | Written in this repository | MIT |
| Press Start 2P font, latin subset | `@fontsource/press-start-2p` 5.x, imported in `src/main.tsx`; built to `dist/assets/press-start-2p-latin-400-normal-*.woff(2)` | Copyright 2012 The Press Start 2P Project Authors, packaged by Fontsource | SIL Open Font License 1.1. The build ships the package's licence as `licenses/press-start-2p-OFL.txt` (`vite.config.ts`, `fontLicences`) |

## Not in the build

| Asset | Files | Source | Licence |
| --- | --- | --- | --- |
| README screenshots | `docs/screenshots/*.png` | Taken from the game by `npm run screenshots` (`scripts/screenshots/run.mjs`). Documentation only | MIT |
| Original prototype | `prototype/rps-throwdown.html` | The owner's single-file prototype, kept for visual reference | MIT |

## Adding an asset

Record it here in the same change, with its source and licence. A new font also needs its
licence shipped: any `@fontsource/*` dependency gets one automatically, and
`src/licences.test.ts` checks that each is recorded here.
