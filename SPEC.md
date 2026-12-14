# Arcade fighter build spec for Claude Code

_Dec 13, 2026_

Build a web fighting game where eight martial artists settle rounds with rock-paper-scissors throws, each with a home stage, a signature special, and a finisher that only fires on a flawless 3–0 win. Players sign up, pick one fighter to start, and earn the other seven.

## Setup and ground rules

Save this document as `SPEC.md` at the repo root and start Claude Code with: _"Read SPEC.md and build it. Work through the milestones in order and stop after each one so I can test it."_

### Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Vite + React + TypeScript | Fast dev server, typed game state |
| Styling | Plain CSS with custom properties | No utility-class churn in animation code |
| Art | Hand-authored inline SVG components | No binary assets, no licensing, scales to any screen |
| Backend | Supabase (Postgres + Auth) | Email/password login, profiles, scores, unlock state |
| Hosting | Static build on Vercel or Netlify | Supabase handles everything server-side |

### Hard rules for the agent

- No emoji, no raster images, no icon fonts anywhere in the game. Every character, stage and effect is SVG or CSS written in this repo.
- No third-party sprite packs or copied character designs. All eight fighters are original creations built to the rig in the art standard section.
- Never put the Supabase service-role key in client code. Only the anon key ships to the browser; row-level security does the rest.
- Game logic lives in pure TypeScript modules with no React imports, so it is unit-testable.
- Every animation must respect `prefers-reduced-motion`.

### Repo layout

```
src/
  game/        engine.ts, resolve.ts, bots.ts, unlocks.ts   (pure, no React)
  fighters/    one .tsx per fighter + rig.tsx + index.ts
  stages/      one .tsx per stage + index.ts
  fx/          specials.tsx, finishers.tsx
  screens/     Title, Login, Select, Arena, Result, Account
  lib/         supabase.ts, auth.ts, profile.ts
  styles/      tokens.css, arcade.css
supabase/
  migrations/  schema.sql, policies.sql
```

## The roster

Eight original fighters, each built around a real martial art. Names and designs are invented for this game, not borrowed from any existing franchise.

| Fighter | Art | Build and look | Signature special (round win) | Unlock condition |
|---|---|---|---|---|
| Rei Tamura | Shotokan Karate | Lean, white gi, black belt, bare feet, tight stance | Rising Sun — a straight reverse punch with a white shockwave ring | Starter |
| Nok Chaiyo | Muay Thai | Wiry, red trunks, rope hand wraps, prajioud armbands | Eight Limbs — flying knee, impact burst in red | Starter |
| Ji-woo Han | Taekwondo | Tall, long legs, blue-trimmed dobok | Thunder Axe — spinning hook kick trailing a blue arc | Starter |
| Ana Beatriz Vilar | Capoeira | Athletic, loose white trousers, yellow cord, bare torso wrap | Ginga Reversal — inverted kick on a swinging golden arc | Win 5 matches total |
| Mei Lin Fok | Wing Chun | Compact, close stance, black mandarin jacket | Chain Punch — six rapid centerline strikes in jade green | Win a match without losing a round |
| Dmitri Volkov | Judo | Heavy, thick blue judogi, braced posture | Tenchi Throw — lifts and slams the opponent, dust burst | Win 3 matches in a row |
| Ozeki Tetsuya | Sumo | Massive, mawashi belt, topknot, wide base | Tsuppari Wall — double palm thrust, ground shock rings | Land 5 finishers |
| Ravi Menon | Kalaripayattu | Sinewy, oiled skin, red waistcloth, coiled stance | Serpent Strike — low whipping lunge in orange | Beat every other fighter at least once |

**Starter rule.** On first sign-in the player chooses exactly one of the three starters. The other two starters still have to be earned like the rest — Rei, Nok and Ji-woo unlock after 2 wins, 3 wins and 4 wins respectively if not chosen first.

**Per-fighter data.** Each fighter exports a typed record so the engine never hardcodes names:

```ts
export type Fighter = {
  id: string;
  name: string;
  art: string;
  stageId: string;
  palette: { primary: string; secondary: string; skin: string; accent: string };
  special: { label: string; kind: 'shockwave' | 'burst' | 'arc' | 'rapid' | 'slam' | 'ground' | 'lunge'; color: string };
  finisher: { label: string; durationMs: number };
  unlock: UnlockRule;
};
```

## The stages

Eight stages, one per fighter, drawn as layered SVG with CSS-animated elements. That makes sixteen graphics in total: eight fighters and eight stages.

| Stage | Fighter | Setting | Layers to draw | Motion |
|---|---|---|---|---|
| Hall of the Shrine | Rei | Mountain dojo at dawn, torii gate, snow peaks | Sky gradient, distant peaks, torii silhouette, wooden floor | Drifting cherry petals |
| Rooftop Stadium | Nok | Bangkok rooftop ring under floodlights, city haze | Night skyline, haze band, floodlight cones, canvas ring | Flicker on the floodlights |
| Beach at Sundown | Ana | Bahia shoreline, drum circle silhouettes, palms | Sunset gradient, sun disc, sea band, palm and drummer shapes | Rolling surf line |
| Neon District | Ji-woo | Seoul alley rooftop, signage, rain | Dark skyline, stacked neon signs, wet floor reflection | Rain streaks and sign flicker |
| Harbour Loft | Mei Lin | Hong Kong workshop, wooden dummies, junk boats in window | Window frame, harbour backdrop, dummy rack, plank floor | Boat drifting across the window |
| Tatami Hall | Dmitri | Formal judo hall, hanging banners, high windows | Beam ceiling, banner row, light shafts, tatami grid | Dust motes in the light shafts |
| The Dohyo | Tetsuya | Sumo ring under a suspended roof, clay circle | Hanging roof with tassels, crowd band, raised clay ring | Swaying tassels |
| Backwater Temple | Ravi | Kerala temple courtyard at night, oil lamps, banyan roots | Night sky, temple facade, lamp row, root-laced stone | Lamp flames flickering |

### Rules for stage art

- Each stage is one component exporting a `<svg viewBox="0 0 960 540">` with a `preserveAspectRatio="xMidYMid slice"` so it fills any arena size.
- Fighters stand on a ground line at y=460 in stage coordinates. Keep that band free of detail so characters read clearly against it.
- Darken the lower third with a gradient overlay. Characters are light-on-dark in every stage.
- In a match the two fighters' home stages split diagonally down the middle, so both players see their own world. The seam flashes on each reveal.
- Stage motion must be CSS or SMIL only — no per-frame JavaScript animation loops for backgrounds.

## Match rules

A match is best of five rounds. Each fighter has a three-segment health bar; losing a round shatters one segment. First to take three segments off the opponent wins.

### Round sequence

1. Both fighters stand in idle stance. A five-second timer starts.
2. Each player picks strike (rock), guard (paper) or grapple (scissors) from three buttons, or keys 1/2/3.
3. If the timer expires with no pick, the engine chooses randomly and the status line says so.
4. Once both have locked in, the fighters pump their lead arm three times while the callouts read **strike — guard — grapple — throw**.
5. On "throw", both commit their move simultaneously and the stage seam flashes.
6. The winner's signature special fires at the loser, who takes a hit-stun flash and loses a health segment.
7. A tie replays the round with no damage and no round-counter increment.

### Resolution

`strike` beats `grapple`, `grapple` beats `guard`, `guard` beats `strike`. Put this in `src/game/resolve.ts` as a pure function with unit tests covering all nine combinations.

### Opponents

This release is single-player against bots. Build the match loop against an `Opponent` interface with a single `chooseMove(history): Move` method, so a networked opponent can be dropped in later without touching the arena.

Three difficulty tiers scale with the account's match count. The move-selection algorithm, its tier parameters and its fairness limits are specified in the next section.

Bot opponents get a generated handle in the format `AdjectiveNoun_NN` (for example `IronCrane_47`) and a fighter that is never the same as the player's pick.

## CPU opponent algorithm

The CPU must feel like it is reading the player without ever becoming unbeatable. It is built in three layers — a randomness floor, a pattern model, and a per-fighter personality bias — all inside one pure function.

```ts
// src/game/bots.ts — no React, no DOM, fully deterministic given a seed
export function chooseMove(ctx: BotContext): Move {
  const { tier, history, personality, rng } = ctx;

  // 1. Randomness floor: always some chance of an unreadable throw
  if (rng() < tier.randomFloor) return weightedPick(personality, rng);

  // 2. Pattern model: what is the player most likely to throw next?
  const prediction = predictPlayerMove(history, tier.window);

  // 3. Counter it only some of the time
  if (prediction && prediction.confidence >= tier.minConfidence
      && rng() < tier.counterRate) {
    return counterTo(prediction.move);
  }

  return weightedPick(personality, rng);
}
```

### Tier parameters

| Tier | Window | Counter rate | Random floor | Min confidence | When used |
|---|---|---|---|---|---|
| Novice | 0 | 0% | 100% | n/a | First 3 matches on an account |
| Veteran | 6 | 20% | 25% | 0.40 | Matches 4–10 |
| Master | 10 | 35% | 15% | 0.34 | After 10 matches, and always for the last locked fighter |

**The pattern model** (`predictPlayerMove`) blends two signals over the player's recent moves in the current match:

- **Frequency.** How often each move appears in the last `window` throws. Needs at least 3 samples before it returns anything.
- **Transition.** An order-1 Markov count: given the player's last throw, what did they throw next, historically. Needs at least 2 observations of that transition.
- Blend them 40% frequency, 60% transition. Confidence is the blended probability of the top move; below `minConfidence` the prediction is discarded and the bot falls back to a personality pick.
- **Repeat punish.** If the player has thrown the same move three times running, override both signals: predict that move with confidence 0.75. Humans do this and it should cost them.

**Personality bias.** Each fighter carries a move weighting tied to their art, so playing against Tetsuya feels different from playing against Mei Lin. Weights must stay within 25–40% per move — never more lopsided, or the bot becomes readable.

| Fighter | Strike | Guard | Grapple | Rationale |
|---|---|---|---|---|
| Rei, Ji-woo, Nok | 40% | 30% | 30% | Striking arts lead with attacks |
| Mei Lin | 30% | 40% | 30% | Wing Chun trades on structure and deflection |
| Dmitri, Ravi | 30% | 30% | 40% | Grappling and close-control arts |
| Ana | 33% | 34% | 33% | Capoeira is evasive and unpredictable |
| Tetsuya | 40% | 25% | 35% | Forward pressure, little retreat |

### Fairness constraints — these are hard requirements

- No rubber-banding in either direction. The bot's parameters must not change based on the current score. Raising the counter rate when the bot is 0–2 down would make perfect scores unreachable, and the finisher depends on them.
- Counter rate never exceeds 35%, at any tier, under any condition.
- The bot sees only the player's move history, never the player's current pick. Assert this with a test that would fail if the current throw leaked into `BotContext`.
- The pattern model resets between matches. Carrying a profile across sessions makes the game feel rigged.

### Human feel

- Thinking delay is a random 700–1600ms per round, never instant and never fixed.
- After a tie, the bot avoids repeating its own previous move 70% of the time, which is what people do.
- The bot's choice is committed before any reveal animation, not resolved mid-sequence.

### Testing

The RNG is injected as a seeded function, never `Math.random()` directly, so every test is reproducible. Required tests:

- Over 10,000 seeded rounds against a fixed-pattern player, Master counters within 35% ± 2%.
- Against a player throwing uniformly at random, every tier's win rate sits within 45–55%.
- A player throwing the same move repeatedly loses to Veteran and Master more than 60% of the time.
- A perfect 3–0 is achievable against Master: assert at least one perfect win occurs across 1,000 seeded simulated matches.

## Finishers

A perfect score is a 3–0 match win with all three of the player's health segments intact. Ties do not break it. When the third round is won with a full bar, the match does not cut to the result screen — it runs the winner's finisher first.

**The finisher sequence**, about 4.5 seconds end to end:

1. Time freeze. All stage motion pauses, the stage desaturates to near-greyscale, and a vignette closes in.
2. The word **PERFECT** slams onto the screen in the arcade display face, then shrinks away.
3. The camera pushes in: scale the arena container to 1.35 and shift it toward the two fighters.
4. The finisher animation plays — each fighter's own, listed below.
5. White screen flash, then the loser drops out of frame.
6. The winner holds a victory pose while the finisher's name prints across the screen.
7. The result screen fades in with a **PERFECT** badge beside the score.

| Fighter | Finisher | What plays |
|---|---|---|
| Rei | Thousand Fists | A flurry of afterimage punches, then one still frame and the opponent folds |
| Nok | Ruin of the Ram | Clinch, five knees, a closing elbow, screen crack lines radiating from impact |
| Ana | Wheel of the Moon | A full inverted cartwheel kick on a glowing golden circle that stays painted on screen |
| Ji-woo | Storm of Nine | Nine rapid kicks drawn as expanding blue arcs that layer into a lightning burst |
| Mei Lin | Centerline Collapse | Rapid chain punches down the center, the opponent's silhouette cracking into jade shards |
| Dmitri | Mountain Falls | A lift into the air and a slam that sends ground rings across the whole stage |
| Tetsuya | Immovable | A single thrust; the opponent is blown off screen and the stage itself shakes |
| Ravi | Coil of the Serpent | A low spiralling lunge drawn as an orange ribbon that wraps the opponent and snaps shut |

### Implementation notes

- Finishers live in `src/fx/finishers.tsx`, one component per fighter, all accepting the same props: `{ winner, loser, onComplete }`.
- Use the Web Animations API with explicit durations, not CSS keyframe classes — the sequence needs reliable completion callbacks.
- Offer a skip: any key or tap jumps straight to `onComplete`.
- With `prefers-reduced-motion`, skip the camera push and the screen shake, keep the sequence under 1.5 seconds, and still show the PERFECT badge.
- Record `finisher_landed` on the match row. Tetsuya's unlock depends on this count.

## Progression

A new account owns exactly one fighter. The other seven are earned by playing.

**First run.** After sign-up the player lands on a starter-pick screen showing Rei, Nok and Ji-woo full-size on their home stages, with the art name and signature move. The choice writes to `profiles.starter_id` and inserts one row into `unlocks`. It cannot be changed later; say so on the screen.

**Unlock evaluation.** Unlock rules are pure functions over a stats object, evaluated server-side in a Postgres function after every match insert, never in the browser:

```ts
type UnlockRule =
  | { kind: 'starter' }
  | { kind: 'totalWins'; n: number }
  | { kind: 'perfectWins'; n: number }
  | { kind: 'winStreak'; n: number }
  | { kind: 'findersLanded'; n: number }
  | { kind: 'beatAll' };
```

Evaluating client-side would let anyone unlock the roster from the browser console. The client only reads the `unlocks` table.

**The unlock moment.** When a match result returns newly unlocked ids, the result screen holds and plays an unlock card before anything else: the stage slides in, the new fighter steps on and strikes a pose, their name and art print, and a **NEW CHALLENGER** banner stamps across. The card is dismissible, and the fighter appears in select from that point on.

**Locked characters in select.** Show every fighter as a card on their stage. Locked ones are silhouetted in black with the stage still visible behind, the name hidden, and the unlock condition printed underneath in plain language — "Win 3 matches in a row" — with progress where it is countable, such as "2 of 5 wins". Players should always know what they are chasing.

## Accounts and data

Supabase Auth with email and password, plus a magic-link option. Guests may play unranked matches, but scores and unlocks only persist for signed-in accounts; prompt once after a guest's first win.

### Schema (`supabase/migrations/schema.sql`)

| Table | Columns | Notes |
|---|---|---|
| `profiles` | `id` (FK auth.users), `handle` unique citext, `starter_id`, `created_at` | One row per user, created by trigger on sign-up |
| `unlocks` | `user_id`, `fighter_id`, `unlocked_at` | Primary key on the pair; insert-only |
| `matches` | `id`, `user_id`, `fighter_id`, `opponent_fighter_id`, `opponent_handle`, `result`, `rounds_won`, `rounds_lost`, `perfect` bool, `finisher_landed` bool, `played_at` | One row per completed match |
| `stats` | materialized view: `user_id`, `wins`, `losses`, `perfects`, `finishers`, `best_streak`, `current_streak`, `fighters_beaten` | Refreshed by the post-match function |

### Security

- Row-level security on every table. Read and write policies restricted to `auth.uid() = user_id`.
- Match results are written through a `record_match()` Postgres function with `security definer`, which validates the round counts, derives `perfect` itself rather than trusting the client, recomputes stats, evaluates unlock rules and returns any newly unlocked fighter ids.
- The leaderboard reads a view exposing only handle, wins and perfects — never emails or user ids.
- Handles: 3–16 characters, letters, digits, underscore. Rejected on a profanity list before insert.

**The account page** at `/account`, reachable from the title bar:

- Header: handle, member-since date, and the player's chosen starter drawn full-size on their home stage.
- Record: wins, losses, win rate, perfect victories, finishers landed, current streak, best streak.
- Roster progress: all eight fighters as a grid, unlocked ones in colour, locked ones silhouetted with the condition and progress underneath, plus a count such as "4 of 8 unlocked".
- Per-fighter record: a table of matches played, won and perfects for each unlocked fighter.
- Recent matches: the last 10, newest first — date, your fighter, opponent, result, and a PERFECT tag where it applies.
- Account controls: change handle, change password, sign out, and delete account with a typed confirmation that cascades every row.

## Art standard

All eight fighters are drawn against one shared rig so poses, specials and finishers work on every character without per-fighter special-casing. Build `src/fighters/rig.tsx` first and draw the roster against it.

### Canvas and skeleton

- `viewBox="0 0 150 220"`, character faces right, mirrored with `scaleX(-1)` for the right-hand side.
- Fixed anchors: ground line y=210, hips y=120, shoulders y=82, head centre y=46, lead shoulder at (78, 82).
- Limbs are stroked paths with `stroke-linecap="round"`, not filled outlines. Torso, head and clothing are filled paths.
- The lead arm is a `<g className="arm">` with `transform-box: view-box` and `transform-origin: 78px 82px`, so the rig can rotate it: 48° at rest, pumping between 48° and 12°, 0° extended on a throw, −46° raised on a win.
- The hand is an empty `<g className="hand">` the rig fills from a shared `hand(pose)` function with three poses: fist, open palm, two extended fingers. Drawing hands per fighter is forbidden — the pose must swap identically on all eight.

### Style rules

- Flat colour with one shadow tone per fill. No gradients on characters, no outlines thinner than 2 units, no photo-realism.
- Silhouette first: each fighter must be identifiable in pure black. Vary height, mass, stance width and hair or headwear so no two read alike at thumbnail size.
- Four colours per fighter from their palette record, plus white and near-black. Keep each fighter legible against their own stage and every other stage.
- Faces are minimal: eye shapes, brow line, mouth line. No detailed features at this scale.

### Typography and chrome

- Display face for logos, names and callouts: a heavy condensed sans. HUD numerals and timers: a monospace.
- Health bars are three chunky segments per side with a hard border and a shatter animation on loss.
- Palette tokens in `styles/tokens.css`, with a dark base, a bone-white UI chrome, an amber signal colour and a hot red for damage.

## Build order

Work through these in order and stop after each milestone for review. Do not start a milestone before the previous one passes its checks.

1. **Scaffold and engine.** Vite + React + TS project, token stylesheet, and `src/game/` with resolve, match state and bot logic as pure modules. Check: unit tests cover all nine throw combinations, round scoring, tie handling and the perfect-score condition.
2. **The rig and two fighters.** Build `rig.tsx`, then Rei and Nok against it. Check: both render at any size, all three hand poses swap correctly, and the arm animates through rest, pump, throw and win states.
3. **Two stages and the arena.** Hall of the Shrine and Rooftop Stadium, the split-diagonal arena, HUD, health bars, throw buttons and the full round loop against a Novice bot. Check: a complete best-of-five is playable start to finish on desktop and on a phone.
4. **The remaining six fighters and stages.** Check: all eight silhouettes are distinct in black, and every fighter is legible on every stage.
5. **Specials.** One signature effect per fighter, firing on round wins. Check: all eight fire in the correct direction on both sides of the screen and clean up their DOM nodes.
6. **Finishers.** The freeze, push-in and eight finisher sequences, triggered only on a 3–0 with a full bar. Check: a finisher fires on a perfect win and never on a 3–1 or 3–2; the skip works; reduced-motion runs the short version.
7. **Supabase and auth.** Migrations, RLS policies, the `record_match()` function, sign-up, sign-in and the starter-pick screen. Check: a second browser profile cannot read the first account's rows, and unlock state cannot be altered from the browser console.
8. **Progression and the account page.** Unlock evaluation, the NEW CHALLENGER card, locked silhouettes with progress, and the full account page. Check: a fresh account owns exactly one fighter, and each of the seven unlock conditions fires when its condition is met and not before.
9. **Polish and ship.** Reduced-motion pass, keyboard play throughout, focus states, a 44px minimum touch target, and deployment. Check: Lighthouse accessibility at 90 or above, and the game is fully playable with keyboard alone.

### Definition of done

A new visitor can sign up, pick one fighter from three, play a best-of-five against a bot on a split stage, win 3–0, watch a finisher, unlock a new character, and find all of it recorded on their account page after signing out and back in.
