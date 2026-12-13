# RPS Throwdown

A web fighting game where eight martial artists settle rounds with rock-paper-scissors throws: strike beats grapple, grapple beats guard, guard beats strike. The full design is in [SPEC.md](SPEC.md).

## Status

Built milestone by milestone, following the build order in the spec.

| # | Milestone | State |
|---|---|---|
| 1 | Scaffold and engine | Done: ready for review |
| 2 | The rig and two fighters | Not started |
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

`npm run dev` serves the app at http://localhost:5173. At milestone 1 it shows only a title placeholder; the game itself lives in the engine and its tests.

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
  styles/
    tokens.css   palette, type and sizing tokens
    arcade.css   base styles
  App.tsx        placeholder shell until the screens arrive
prototype/
  rps-throwdown.html   the original single-file prototype, kept for visual reference
```

Fonts (Anton for display, Space Mono for the HUD) are self-hosted through Fontsource, so the build makes no third-party requests.

## How the spec was read

Where SPEC.md left room for interpretation, the engine does the following. Each point can be changed if it was meant differently.

- **Master's 35% counter rate** is measured over rounds where Master had a confident read. The spec's own pseudocode applies the 15% random floor first, so across *all* rounds Master counters about 10–13% of the time, which is also within the 35% cap.
- **"A repeat player loses to Veteran and Master more than 60% of the time"** is averaged over every bot personality and all three moves. Master sits at about 69%. Veteran sits at about 60.2%, just over the line, so its test runs on 150,000 simulated matches. Some single pairings fall below 60%: for example, a player who always throws guard, against a striker personality, loses about 48% of the time.
- **After a tie**, 70% of the time the bot rules out its previous move. This applies to its own picks, not to a deliberate counter. It repeats its last move about 10% of the time after a tie, against about 33% otherwise.
- **`Opponent.chooseMove`** may return a move or a Promise of one, so a networked opponent can be awaited by the same arena code. Bots answer synchronously.
- **The pattern model** counts transitions over the whole current match and frequency over the last `window` throws. When only one signal has enough data, it is used on its own. If two moves tie for most likely, the one the player threw most recently is predicted.
- **Personality weightings** are defined by fighting style (`striker`, `structure`, `grappler`, `evasive`, `pressure`), and fighters will point at one in milestone 2. The engine never names a fighter.
