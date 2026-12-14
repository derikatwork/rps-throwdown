# Rock Paper Scissors Throwdown

![Rei Tamura, in a white gi on the Hall of the Shrine, throws rock and beats Mei Lin Fok's scissors in the Harbour Loft, where a junk boat sails past the window. "YOU SCORE" is stamped across the split arena.](docs/screenshots/arena.png)

An arcade fighting game where every exchange is a game of rock, paper, scissors. Eight martial artists, each with a home stage, settle their fights one throw at a time, drawn in 16-bit pixel art. Rock beats scissors, scissors beats paper, paper beats rock. First to three wins.

The full design is in [SPEC.md](SPEC.md). This README describes the finished game and marks what is built so far: see [Status](#status).

## The game

### How a round plays

1. **Pick.** You have five seconds to choose rock, paper or scissors, with the three buttons or the keys 1, 2 and 3 (R, P and S work too). If the clock runs out, the game throws for you and says so.
2. **Pump.** Once both sides are locked in, both fighters pump a fist three times while the callouts read **Rock, Paper, Scissors**.
3. **Shoot!** Both throws are revealed together, each fighter's hand changes shape, and the seam between the two stages flashes.
4. **Impact.** The winner's signature special hits the loser, who flashes and loses one of three health segments. A tie replays the round with no damage.

A match is best of five: the first fighter to break all three of the other's segments wins.

### The arena

Each fighter has a home stage. In a match, the two stages split diagonally down the middle, with yours on the left and your opponent's on the right, so both fighters fight in their own world.

### The stages

Each stage is a scene from its fighter's world, with one thing always moving.

| Stage | Home of | The scene | What moves |
|---|---|---|---|
| Hall of the Shrine | Rei | A mountain dojo at dawn: a torii gate against snow peaks, a wooden floor | Cherry petals drift through |
| Rooftop Stadium | Nok | A Bangkok rooftop ring under floodlights, the city in haze behind | The floodlights flicker |
| Neon District | Ji-woo | A Seoul alley rooftop at night, stacked neon signs, the wet roof throwing their colours back | Rain falls and the signs flicker |
| Beach at Sundown | Ana | A Bahia shoreline at sunset, a drum circle in silhouette, palms | The surf rolls in and out |
| Harbour Loft | Mei Lin | A Hong Kong workshop: wooden dummies, red lanterns and a window on the harbour at dusk | A junk boat drifts across the window |
| Tatami Hall | Dmitri | A formal judo hall: high windows, a row of banners, light slanting onto the tatami | Dust drifts in the light |
| The Dohyo | Tetsuya | A sumo ring under its suspended roof, the crowd banked up in the dark | The four corner tassels sway |
| Backwater Temple | Ravi | A Kerala temple courtyard at night, brass lamp towers, banyan roots across the stone | The lamp flames flicker |

With reduced motion turned on, the stages hold still.

### The CPU

This release is single-player against CPU opponents, each with a handle such as `IronCrane_47` and a fighter different from yours. The CPU reads patterns in your throws (what you throw most, and what you tend to throw after each move), and repeating a move three times running gets punished. It is also built to be fair:

- It never sees your current pick, only the throws you have already made.
- It counters a read at most 35% of the time, at every level, and otherwise plays to its fighter's style.
- It never changes how it plays based on the score, so a 3–0 is always within reach.
- It forgets you between matches.

It starts as a Novice for your first three matches, becomes a Veteran up to match ten, and plays as a Master after that.

### Perfect wins and finishers

Win a match 3–0 without losing a health segment, and the match doesn't cut to the result screen. The stage freezes and drains of colour, **PERFECT** slams onto the screen, and your fighter plays their finisher, a move unique to them, before the result screen shows a PERFECT badge.

### The roster

Eight original fighters, each built on a real martial art. The names and designs are invented for this game. Each fighter's move weighting comes from their art, so playing against a sumo wrestler feels different from playing against a Wing Chun fighter.

| Fighter | Martial art | Home stage | Special | Finisher | How to get them |
|---|---|---|---|---|---|
| Rei Tamura | Shotokan Karate | Hall of the Shrine | Rising Sun | Thousand Fists | Starter, or win 2 matches |
| Nok Chaiyo | Muay Thai | Rooftop Stadium | Eight Limbs | Ruin of the Ram | Starter, or win 3 matches |
| Ji-woo Han | Taekwondo | Neon District | Thunder Axe | Storm of Nine | Starter, or win 4 matches |
| Ana Beatriz Vilar | Capoeira | Beach at Sundown | Ginga Reversal | Wheel of the Moon | Win 5 matches |
| Mei Lin Fok | Wing Chun | Harbour Loft | Chain Punch | Centerline Collapse | Win a match without losing a round |
| Dmitri Volkov | Judo | Tatami Hall | Tenchi Throw | Mountain Falls | Win 3 matches in a row |
| Ozeki Tetsuya | Sumo | The Dohyo | Tsuppari Wall | Immovable | Land 5 finishers |
| Ravi Menon | Kalaripayattu | Backwater Temple | Serpent Strike | Coil of the Serpent | Beat every other fighter at least once |

All eight are in the game. Specials arrive in milestone 5 and finishers in milestone 6.

### Progression

A new account owns exactly one fighter: you choose Rei, Nok or Ji-woo as your starter, and the choice is permanent. The other seven are earned by playing. In fighter select, locked fighters stand as black silhouettes on their stages, with the unlock condition and your progress printed underneath ("2 of 5 wins"). When a match unlocks someone, the result screen stops for a **NEW CHALLENGER** card. Unlocks are worked out on the server after each match, never in the browser.

Accounts and progression arrive in milestones 7 and 8. Until then every visitor can play all eight fighters against a Novice CPU.

## Screenshots

These are taken from the game itself with `npm run screenshots`. They are documentation only: the game draws everything as SVG and CSS, and ships no raster images.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/title.png" alt="The title screen: three pixel-art hands (rock, paper and scissors) above the words Rock Paper Scissors Throwdown, the rules in one line, and a Play button."></td>
    <td width="50%"><img src="docs/screenshots/select.png" alt="Fighter select: eight cards in two rows of four, each fighter standing on their home stage with their name, martial art and special."></td>
  </tr>
  <tr>
    <td align="center">Title</td>
    <td align="center">Fighter select</td>
  </tr>
</table>

<img src="docs/screenshots/sprites.png" alt="Sprite sheet: all eight fighters, each in five frames: ready, rock, paper, scissors and win.">

Every frame each fighter can show: ready, the three throws, and the win pose.

<img src="docs/screenshots/lineup.png" alt="The eight fighters standing in a row, first in colour and then in solid black. Each black shape is different: a bun, a headband's tails, spiky hair, big curls, a long braid, a flat-top and beard, a sumo topknot over a heavy body, and a fist raised high.">

The roster in colour and in solid black, as locked fighters will stand on the select screen. No two share a shape.

<img src="docs/screenshots/stages.png" alt="The eight stages in two rows of four, each labelled with its fighter: Hall of the Shrine (Rei), Rooftop Stadium (Nok), Neon District (Ji-woo), Beach at Sundown (Ana), Harbour Loft (Mei Lin), Tatami Hall (Dmitri), The Dohyo (Tetsuya) and Backwater Temple (Ravi).">

The eight stages at their 16-bit resolution, 320×180 pixels each.

<img src="docs/screenshots/phone.png" width="300" alt="The arena on a phone in portrait: Rei and Tetsuya on their split stages, their short names in the HUD, the PICK callout, and the Rock, Paper and Scissors buttons along the bottom.">

On a phone, the arena fills the screen and the three throws sit under your thumb.

### The 16-bit look

Each fighter is drawn as vector art on a shared rig, and each stage as a layered vector scene. A generator then turns them into pixel art at a 16-bit console's resolution:

- Fighters become 62×90-pixel sprites in 15-bit colour, with a dark outline, light on the top-left edges and shade on the bottom-right.
- Stages become 320×180-pixel scenes, cut down to 28 colours, with dithered gradients.
- Moving parts are separate layers: cherry petals, floodlight cones, rain and neon, surf, a boat crossing a window, dust motes, tassels and lamp flames.

The game draws this pixel data as SVG with hard edges, so the pixels stay sharp at any screen size. Animation moves in whole frames, the way sprite games did. [docs/design/pixel-art.md](docs/design/pixel-art.md) explains the pipeline.

## Status

Built milestone by milestone, following the build order in the spec.

| # | Milestone | State |
|---|---|---|
| 1 | Scaffold and engine | Done |
| 2 | The rig and two fighters | Done |
| 3 | Two stages and the arena, and the 16-bit look | Done |
| 4 | Remaining six fighters and stages | Done |
| 5 | Specials | Not started |
| 6 | Finishers | Not started |
| 7 | Supabase and auth | Not started |
| 8 | Progression and the account page | Not started |
| 9 | Polish and ship | Not started |

## Running it

Needs Node 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

```bash
npm run build
```

The end-to-end tests play full matches in Chromium against the production build. The first time, install the browser:

```bash
npx playwright install chromium
```

```bash
npm run e2e
```

After changing any fighter, the rig or a stage, regenerate the pixel art (it uses the same Chromium) and commit `src/pixel/data`. `npm test` fails until you do. [docs/design/pixel-art.md](docs/design/pixel-art.md) explains how it works.

```bash
npm run pixelate
```

To retake the screenshots in this README (also with that Chromium), run:

```bash
npm run screenshots
```

`npm run dev` serves the app at http://localhost:5173: title, fighter select with all eight fighters, a best-of-five against a Novice CPU, and the result screen with Rematch, Change fighter and Title.

### Rig lab

http://localhost:5173/#lab opens the **rig lab**, the test bench for the fighters:

- Any two fighters face each other at full size, chosen with **Left fighter** and **Right fighter**. The right one is mirrored.
- **Hand** switches both lead hands between strike (fist), guard (open palm) and grapple (two fingers).
- **Arm** sets rest (48°), pump (three swings between 48° and 12°), throw (0°) or win (−46°).
- **Silhouette** draws both in solid black, as locked fighters will appear.
- **Vector source** swaps the 16-bit sprites for the vector art they are generated from.
- **Play a round** runs the arena's timing: three pumps with closed fists, the picks shown on the throw, then the left fighter raises an arm.
- Below, the same pair at 48, 96 and 160 px tall.
- **The roster, in colour and in black:** all eight side by side, then as silhouettes, to compare their shapes.
- **On every stage:** one fighter on all eight stages, standing where the arena puts the player and the opponent. **Whose row** picks the fighter, or **All** shows all 64 pairings.

With reduced motion turned on in the OS, the pump and the idle breathing stop and the arm snaps between frames.

## Layout

```
src/
  game/          pure TypeScript game logic, no React (milestone 1)
    types.ts     Move, Exchange, Rng
    rng.ts       seeded RNG (mulberry32); game code never calls Math.random
    resolve.ts   who beats whom
    engine.ts    match state: rounds, health, ties, the perfect condition, the Opponent interface
    bots.ts      CPU opponent: tiers, pattern model, personalities, handles
    round.ts     the arena's round flow as a pure state machine (milestone 3)
    *.test.ts    unit tests
    fighter.ts   the Fighter record type and unlock rules (milestone 2)
  fighters/      fighter art on the shared rig (milestone 2; six more in milestone 4)
    rig.tsx      canvas anchors, arm states, colour rules, the shared hand(), <FighterRig> (vector)
    rig.css      arm rotation, pump, mirroring, silhouettes, reduced motion
    rei.tsx      one file per fighter, with their record and art: rei, nok, jiwoo, ana,
    ...          meilin, dmitri, tetsuya, ravi
    index.ts     ROSTER, findEntry and entryById
  stages/        stage art, one component per stage (milestone 3; six more in milestone 4)
    HallOfTheShrine.tsx, RooftopStadium.tsx, NeonDistrict.tsx, BeachAtSundown.tsx,
    HarbourLoft.tsx, TatamiHall.tsx, TheDohyo.tsx, BackwaterTemple.tsx
    stages.css   each stage's motion (vector), and reduced motion
    index.ts     STAGES, findStage and stageById
  pixel/         the 16-bit art the game draws: sprites, stages and hand icons as SVG
    PixelArt.tsx <PixelFighter>, <PixelStage>, <StageLayer>, <HandIcon>
    pixel.css    sprite frames, breathing, pumping and every stage's moving layers, in whole steps
    format.ts    the pixel data format and its decoder
    seam.ts      the arena's 1-pixel seam and the clip paths either side of it
    data/        generated by npm run pixelate; do not edit by hand
    roster.test.ts  milestone 4's check: distinct silhouettes, every fighter legible on every stage
  screens/       Title, Select, Arena and Result (milestone 3)
    Arena.tsx    the split-diagonal arena, HUD and round clock
  lab/           rig lab, the fighters' test bench (at #lab)
  styles/
    tokens.css   palette, type and sizing tokens
    arcade.css   base styles
  App.tsx        screen flow: title, select, arena, result
scripts/pixelate/      the generator: vector art to pixel data (npm run pixelate)
scripts/screenshots/   retakes the README screenshots (npm run screenshots)
e2e/                   Playwright: full matches on desktop and phone, and the whole roster on select
prototype/
  rps-throwdown.html   the original single-file prototype, kept for visual reference
docs/reviews/          QA and red-team review for each milestone
docs/design/           the 16-bit art pipeline, and plans for later milestones such as server-run rounds
docs/screenshots/      the README screenshots (documentation only, not part of the build)
.github/workflows/     CI: typecheck, unit tests, build and end-to-end tests on every pull request
```

The build is about 565 kB of JavaScript (152 kB gzipped). Most of that is the generated pixel art for eight fighters and eight stages, which the select screen shows all at once. `vite.config.ts` sets the size warning just above that, so a jump still warns.

The font, Press Start 2P, is self-hosted through Fontsource, so the build makes no third-party requests. The built `index.html` carries a Content-Security-Policy that allows only the app's own scripts, styles, fonts and connections. The dev server leaves it out, because hot reloading needs inline scripts.

## How the spec was read

Where SPEC.md left room for interpretation, the engine does the following. Each point can be changed if it was meant differently.

- **Master's 35% counter rate** is measured over rounds where Master had a confident read. The spec's own pseudocode applies the 15% random floor first, so across *all* rounds Master counters about 10–13% of the time, which is also within the 35% cap.
- **"A repeat player loses to Veteran and Master more than 60% of the time"** is averaged over every bot personality and all three moves. Master sits at about 69%. Veteran sits at about 60.2%, just over the line, so its test runs on 150,000 simulated matches. Some single pairings fall below 60%: for example, a player who always throws guard, against a striker personality, loses about 48% of the time.
- **After a tie**, the bot switches away from its previous move 70% of the time and repeats it 30% of the time. When it switches, it picks between the other two moves by personality weight. A deliberate counter is left alone. The first version repeated only about 10% of the time, and that turned out to be exploitable: see [the milestone 2 review](docs/reviews/milestone-2.md), finding R1.
- **`Opponent.chooseMove`** may return a move or a Promise of one, so a networked opponent can be awaited by the same arena code. Bots answer synchronously.
- **The pattern model** counts transitions over the whole current match and frequency over the last `window` throws. When only one signal has enough data, it is used on its own. If two moves tie for most likely, the one the player threw most recently is predicted.
- **Personality weightings** are defined by fighting style (`striker`, `structure`, `grappler`, `evasive`, `pressure`). Each fighter record names its style in a `personality` field, which the spec's `Fighter` type doesn't have. The engine never names a fighter.

Milestone 2 (the rig and fighter records):

- **`findersLanded`** in the spec's `UnlockRule` is read as a typo for `finishersLanded`.
- **Starters** carry `{ kind: 'starter', winsIfNotChosen }` rather than a bare `{ kind: 'starter' }`. That keeps the "unlock after 2, 3 or 4 wins if not chosen first" rule in each fighter's record rather than in code.
- **The wrist** is fixed at (120, 83). The spec gives the lead shoulder but not where the hand attaches. Every fighter's lead arm is drawn straight out from (78, 82) to there, and the rig places the hand at that point.
- **Rear hands** also come from the shared `hand()`, always as a fist, through `offHand()`. The spec forbids drawing hands per fighter, and this applies the rule to both hands. A test checks that fighter files never call `hand()` directly. A hand drawn freehand from paths still has to be caught in review.
- **"One shadow tone per fill"** means each of the four palette colours may have exactly one darker tone: the same colour at 80% brightness. With white and near-black, that makes ten colours per fighter, and a test rejects any other colour in the rendered SVG.
- **Pump timing** is 420 ms per pump and three pumps, 1.26 s in total. The spec says three pumps but not how fast. It is set once in `RIG.pump` and reaches the CSS through custom properties, so the arena can time the throw from `PUMP_TOTAL_MS`.
- **Nok's rope hand wraps** sit on the forearm, up to the wrist, because the hand itself must be the shared one.

Milestone 3 (stages and the arena):

- **The CPU is always Novice** for now. Tiers scale with the account's match count, and there are no accounts until milestone 7.
- **The CPU's handle always carries a "CPU" tag**, so it can't pass for a player (review R3). The big "scores" callout just says "CPU scores", because a long handle wraps on a phone.
- **Timings:** round intro 1.1 s, pick timer 5 s, pumps 1.26 s, reveal 0.9 s, impact 1.2 s, then 1.9 s on the final callout before the result screen. They are set in `ARENA_TIMING` and `RIG.pump`.
- **On screen, the throws are Rock, Paper and Scissors.** The spec names them strike, guard and grapple. The code keeps those names, but everything the player sees says rock, paper and scissors, so the game reads as what it is. `MOVE_NAME` in `src/game/types.ts` maps one to the other. R, P and S work as keys alongside 1, 2 and 3.
- **The callouts** read Rock, Paper, Scissors across the three pumps, then Shoot! on the reveal, as in the original prototype. The spec's "strike — guard — grapple — throw" was changed to match the point above.
- **The CPU decides** as each pick phase opens, from completed exchanges only. It then "thinks" for its delay before showing Locked in. Its move stays out of the rendered state until the throw (review R4).
- **Health and the round counter change at the impact**, not at the throw, so the reveal doesn't give the result away.
- **The winner's special** (step 6 of the round sequence) arrives with milestone 5. Until then the loser takes the hit-stun flash and loses a segment.
- **The split:** the player's home stage is on the left and the CPU's on the right. The seam runs from 56% of the width at the top to 44% at the bottom.
- **The arena frame is never wider than 2.3 times its height.** With `xMidYMid slice`, a wider frame would crop the ground line at y=460 off the bottom, so wider screens get dark bars at the sides.
- **The floodlight flicker is kept shallow**, with dips at least a second apart, to stay well clear of photosensitive-seizure limits. With reduced motion turned on, it stops.

The 16-bit look (requested after milestone 3; details in [docs/design/pixel-art.md](docs/design/pixel-art.md)):

- **The vector art is still the source.** Fighters are drawn on the rig and stages at 960×540, as the spec says. `npm run pixelate` turns them into pixel data, and the game draws that as SVG paths, so there are still no raster images.
- **One pixel font** (Press Start 2P) replaces the spec's condensed display face and monospace, with hard pixel borders, bevels and drop shadows on the chrome.
- **Rei has no headband.** A white gi with a red headband reads as a famous character from another game, so Rei's hair is tied back in a low bun with a navy tie, and the accent colour is navy.
- **Motion moves in whole steps**, as sprite animation did. Hits flash once, and a lost health segment flashes once and breaks, so nothing comes near the three-flashes-a-second limit.

Milestone 4 (the other six fighters and stages):

- **All eight are open to everyone until accounts arrive.** The spec locks five of them behind unlock rules, but those need a server to count wins (milestones 7 and 8). Each fighter's record already carries its rule.
- **"All eight silhouettes are distinct in black"** is tested, not just eyeballed. `src/pixel/roster.test.ts` measures how much each pair of standing sprites overlaps (intersection over union), at full size and at a quarter size, since the spec asks that no two read alike at thumbnail size. Every pair must stay at or under 0.8. The closest pair is Dmitri and Tetsuya, two big grapplers, at 0.73. Rei and Nok, approved in milestone 2, are at 0.71.
- **"Every fighter is legible on every stage"** is tested too. Each fighter is placed where the arena puts them, on both sides of every stage. At least 40% of their pixels must differ clearly from the stage pixel behind them (a colour difference, ΔE76, of 30 or more). The lowest is Mei Lin on the Rooftop Stadium at 0.46; most are over 0.6. To get there, the Tatami Hall's walls were darkened, the Harbour Loft's walls painted green, and the Dohyo's crowd made cooler.
- **Mei Lin's black jacket is a navy-black** (`#3a4158`), because a true black disappeared against the night stages.
- **The Neon District's signs show pictures, not writing**: rings, a bowl, a star, music notes and a cup. The stages draw no lettering (their tests reject `<text>`), and marks drawn to look like a real script would read as nonsense to anyone who reads it.
- **The Harbour Loft's boat sails behind the window frame.** Pixel layers can now have a window they show through (`data-px-clip`), so the boat is clipped to the window as it crosses.
- **The fighter-select grid** is four across on wide screens and two across on phones. Cards in a row share the height of the tallest, since a long name runs to two lines.
- **Each fighter record has a `shortName`**, the name they go by (Ji-woo, Mei Lin, Tetsuya), which the spec's `Fighter` type doesn't have. The HUD shows it on screens narrower than 600 px, where full names would be cut off. "Ozeki Tetsuya" would otherwise read as his rank.
- **The neon signs dim very slightly**, so that even the brightest changes by less than 0.1 in relative luminance and no dip counts as a flash. The QA and red-team findings are in [the milestone 4 review](docs/reviews/milestone-4.md).
