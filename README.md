# RPS Throwdown

A web fighting game where eight martial artists settle rounds with rock-paper-scissors throws: strike beats grapple, grapple beats guard, guard beats strike. The full design is in [SPEC.md](SPEC.md).

## Status

Built milestone by milestone, following the build order in the spec.

| # | Milestone | State |
|---|---|---|
| 1 | Scaffold and engine | Done |
| 2 | The rig and two fighters | Done: ready for review |
| 3 | Two stages and the arena | Not started |
| 4 | Remaining six fighters and stages | Not started |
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

`npm run dev` serves the app at http://localhost:5173. At milestone 2 it opens the **rig lab**, a test bench for the fighters:

- Rei and Nok face each other at full size, with Nok mirrored on the right.
- **Hand** switches both lead hands between strike (fist), guard (open palm) and grapple (two fingers).
- **Arm** sets rest (48°), pump (three swings between 48° and 12°), throw (0°) or win (−46°).
- **Silhouette** draws both in solid black, as locked fighters will appear.
- **Play a round** runs the arena's timing: three pumps with closed fists, the picks shown on the throw, then Rei raises an arm.
- Below, the same pair at 48, 96 and 160 px tall.

With reduced motion turned on in the OS, the pump and the idle breathing stop and the arm snaps between angles.

## Layout

```
src/
  game/          pure TypeScript game logic, no React (milestone 1)
    types.ts     Move, Exchange, Rng
    rng.ts       seeded RNG (mulberry32); game code never calls Math.random
    resolve.ts   who beats whom
    engine.ts    match state: rounds, health, ties, the perfect condition, the Opponent interface
    bots.ts      CPU opponent: tiers, pattern model, personalities, handles
    *.test.ts    unit tests
    fighter.ts   the Fighter record type and unlock rules (milestone 2)
  fighters/      fighter art on the shared rig (milestone 2)
    rig.tsx      canvas anchors, arm states, colour rules, the shared hand(), <FighterRig>
    rig.css      arm rotation, pump, mirroring, silhouettes, reduced motion
    rei.tsx      Rei Tamura: record and art
    nok.tsx      Nok Chaiyo: record and art
    index.ts     ROSTER and entryById
  lab/           rig lab, the milestone 2 test bench
  styles/
    tokens.css   palette, type and sizing tokens
    arcade.css   base styles
  App.tsx        shows the rig lab until the screens arrive
prototype/
  rps-throwdown.html   the original single-file prototype, kept for visual reference
docs/reviews/          QA and red-team review for each milestone
.github/workflows/     CI: typecheck, tests and build on every pull request
```

Fonts (Anton for display, Space Mono for the HUD) are self-hosted through Fontsource, so the build makes no third-party requests. The built `index.html` carries a Content-Security-Policy that allows only the app's own scripts, styles, fonts and connections. The dev server leaves it out, because hot reloading needs inline scripts.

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
