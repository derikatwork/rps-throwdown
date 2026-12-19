# Rock Paper Scissors Throwdown

![Rei Tamura, in a white gi on the Hall of the Shrine, throws rock and beats Nok Chaiyo's scissors in the Rooftop Stadium. Rei's special, Rising Sun, has landed on Nok as a white shockwave ring, and "RISING SUN" and "YOU SCORE" are stamped across the split arena.](docs/screenshots/arena.png)

An arcade fighting game where every exchange is a game of rock, paper, scissors. Eight martial artists, each with a home stage, a signature special and a finisher, settle their fights one throw at a time, drawn in 16-bit pixel art. Rock beats scissors, scissors beats paper, paper beats rock. Win a throw and your special hits the other fighter. First to three wins, and a 3–0 win without a scratch ends with your fighter's finisher.

The full design is in [SPEC.md](SPEC.md). This README describes the finished game and marks what is built so far: see [Status](#status).

## The game

### How a round plays

1. **Pick.** You have five seconds to choose rock, paper or scissors, with the three buttons or the keys 1, 2 and 3 (R, P and S work too). If the clock runs out, the game throws for you and says so.
2. **Pump.** Once both sides are locked in, both fighters pump a fist three times while the callouts read **Rock, Paper, Scissors**.
3. **Shoot!** Both throws are revealed together, each fighter's hand changes shape, and the seam between the two stages flashes.
4. **Impact.** The winner's signature special crosses the gap and hits the loser, who flashes and loses one of three health segments. Its name shows over the callout. A tie replays the round with no damage.

A match is best of five: the first fighter to break all three of the other's segments wins. Win it 3–0 with your health bar still full, and your fighter's finisher plays before the result: see [Perfect wins and finishers](#perfect-wins-and-finishers).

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

Win a match 3–0 without losing a health segment, and the match doesn't cut to the result screen. Ties don't count against you. Instead, about four and a half seconds play out:

1. Time freezes. The stage stops moving and drains of colour, and a vignette closes in.
2. **PERFECT** slams onto the screen and shrinks away.
3. The camera pushes in on the two fighters.
4. Your fighter plays their finisher, a move unique to them.
5. The screen flashes white and your opponent drops out of the frame.
6. Your fighter holds their victory pose while the finisher's name prints across the screen.
7. The result screen fades in with a **PERFECT** badge beside the score.

Any key, a click or a tap skips straight to the result, and a skipped finisher still counts. With reduced motion turned on, the camera stays put, nothing shakes or flashes, and the whole thing takes 1.3 seconds: PERFECT over one still picture of the finisher, then the pose and the name.

To watch any fighter's finisher without winning 3–0 first, use the **Finisher** buttons in the [rig lab](#rig-lab).

![Rei's Thousand Fists in the arena: the stage frozen in grey behind a vignette, the camera pushed in, and a flurry of white punch streaks crossing to Ana with a white impact flash on her chest. A Skip button sits in the corner.](docs/screenshots/perfect.png)

| Finisher | Fighter | What you see |
|---|---|---|
| Thousand Fists | Rei | A flurry of afterimage punches, one still frame, and the opponent folds |
| Ruin of the Ram | Nok | A clinch, five knees and a closing elbow, then red crack lines radiate across the screen from the impact |
| Wheel of the Moon | Ana | A full inverted cartwheel kick on a golden circle that stays painted on the air |
| Storm of Nine | Ji-woo | Nine kicks drawn as blue arcs that layer up and burst into lightning |
| Centerline Collapse | Mei Lin | Chain punches down the centre line, then the opponent's outline cracks into jade shards |
| Mountain Falls | Dmitri | A lift into the air, a slam, and ground rings running across the whole stage |
| Immovable | Tetsuya | Power gathers, one thrust blows the opponent off the screen, and the stage shakes |
| Coil of the Serpent | Ravi | A low spiralling lunge as an orange ribbon that wraps the opponent and snaps shut |

### The roster

Eight original fighters, each built on a real martial art. The names and designs are invented for this game. Each fighter's move weighting comes from their art, so playing against a sumo wrestler feels different from playing against a Wing Chun fighter.

| Fighter | Martial art | Home stage | Special | Finisher | How to get them |
|---|---|---|---|---|---|
| Rei Tamura | Shotokan Karate | Hall of the Shrine | Rising Sun | Thousand Fists | Starter, or win 2 matches |
| Nok Chaiyo | Muay Thai | Rooftop Stadium | Eight Limbs | Ruin of the Ram | Starter, or win 3 matches |
| Ji-woo Han | Taekwondo | Neon District | Thunder Axe | Storm of Nine | Starter, or win 4 matches |
| Ana Beatriz Vilar | Capoeira | Beach at Sundown | Ginga Reversal | Wheel of the Moon | Win 5 matches |
| Mei Lin Fok | Wing Chun | Harbour Loft | Chain Punch | Centerline Collapse | Win a perfect match (no round lost) |
| Dmitri Volkov | Judo | Tatami Hall | Tenchi Throw | Mountain Falls | Win 3 matches in a row |
| Ozeki Tetsuya | Sumo | The Dohyo | Tsuppari Wall | Immovable | Land 5 finishers |
| Ravi Menon | Kalaripayattu | Backwater Temple | Serpent Strike | Coil of the Serpent | Beat every other fighter at least once |

All eight are in the game, each with their special and their finisher.

### Specials

Every fighter has their own special, drawn in the same pixels as the fighters and in their own colour. It fires from whichever side the winner stands on.

| Special | Fighter | What you see |
|---|---|---|
| Rising Sun | Rei | A reverse punch sends a white streak across the gap, then white shockwave rings spread from the hit |
| Eight Limbs | Nok | A flying knee's red spark arcs over and bursts in eight red spikes |
| Thunder Axe | Ji-woo | A spinning kick whips a blue arc over the top, and lightning cracks where it lands |
| Ginga Reversal | Ana | An inverted kick swings a golden arc up from the floor and lands with a star |
| Chain Punch | Mei Lin | Six jade-green fists land one after another on the centre line |
| Tenchi Throw | Dmitri | Dmitri lifts the opponent, slams them down, and dust bursts along the floor |
| Tsuppari Wall | Tetsuya | Two palm thrusts push the opponent back, and shock rings run along the ground |
| Serpent Strike | Ravi | Ravi lunges, and an orange ribbon whips in low with a snake's bite |

With reduced motion turned on, each shows as one still picture at the moment it lands, and nobody moves.

### Progression

A new account owns exactly one fighter: you choose Rei, Nok or Ji-woo as your starter, and the choice is permanent. The other seven are earned by playing ranked matches:

| Fighter | How to unlock |
|---|---|
| Rei, Nok, Ji-woo | The two starters you didn't choose: win 2 matches (Rei), 3 (Nok) or 4 (Ji-woo) |
| Ana | Win 5 matches |
| Mei Lin | Win a perfect match (no round lost) |
| Dmitri | Win 3 matches in a row |
| Tetsuya | Land 5 finishers |
| Ravi | Beat every other fighter at least once |

Ravi's "every other fighter" means seven different opponents beaten, whichever of your fighters beat them. You never face your own fighter, so a player of one fighter beats the other seven. A player who has unlocked more than one can count a different seven: Nok beating Rei counts, so Ravi can unlock without Ravi ever being beaten (`db/unlocks.test.ts` tests both).

**In fighter select**, a locked fighter stands as a black silhouette on their stage, with a one-pixel grey rim so the shape reads on the darkest stages, name hidden, with the condition printed underneath and your progress where it can be counted: "2 of 5 wins", "1 of 3 in a row", "4 of 7 fighters beaten". A guest sees the conditions with "Sign up to earn", and a **Sign up to earn fighters** button under the cards.

**Unlocks are worked out on the server** after each match, never in the browser. When a match unlocks someone, the result screen holds and plays a **NEW CHALLENGER** card before anything else: the stage slides in, the fighter walks on and strikes a pose, their name and martial art print a letter at a time, and the banner stamps down. Any key or tap shows the finished card, and **Continue** dismisses it. One match can unlock more than one fighter (a perfect third win can unlock Nok, Mei Lin and Dmitri at once), and then each gets a card in turn. The fighter is in fighter select from then on. With reduced motion turned on, the card opens finished.

### Your account

Signed in, the title bar has an **Account** button. The account page, at `/account`, shows:

- **You:** your handle, when you joined, and your starter full-size on their home stage.
- **Record:** wins, losses, win rate, perfect wins, finishers landed, your current streak and your best.
- **Roster:** all eight fighters, the unlocked ones in colour and the locked ones as silhouettes with their condition and progress, and a count such as "4 of 8 unlocked".
- **Fighter records:** matches played, won and perfect with each fighter you have unlocked.
- **Recent matches:** your last 10, newest first: the date, your fighter, the opponent, the result and a PERFECT tag where it applies.
- **Account settings:** change your handle, change your password, sign out, and delete your account.

**A new handle** follows the sign-up rules. You can change it once a day, and changing only its case is allowed any time. Your old handle is kept for you for 30 days, so you can take it back; after that anyone can.

**Changing your password** needs your current one, unless you signed in with an email link or code. If you signed in more than a day ago, the page asks you to sign in again first. Supabase emails you when the password changes, so a change you didn't make doesn't go unnoticed.

**Deleting your account** removes it for good, with every row it owns: the profile, the record, the fighters, every match and any match still being played, and Supabase Auth's records of its sign-ins. To confirm, you send yourself a 6-digit code by email and type it in, then type your handle exactly as it is. The code proves you hold the account's inbox, so neither a session left signed in nor a password someone has seen is enough. The server checks it too: it deletes only for a sign-in by email code or link in the last 10 minutes. Your handle is then held for nobody for 30 days, so no one can take it straight away and pass as you. Nothing that names the account is kept with it. Backups are another matter: [docs/database.md](docs/database.md) says how long they keep a deleted account.

### Accounts and ranked play

You can play without an account. A guest plays the three starters against a Novice CPU, and nothing is saved: fighter select says so, the other five fighters read "Sign up to earn", and after a guest's first win the result screen invites them to sign up, once.

**Signing up** takes an email, a password of at least 8 characters, and a handle for the leaderboard: 3 to 16 letters, digits or underscores. Handles are unique whatever their case, and are checked against a list of blocked words, including common digit swaps such as 0 for o. You sign in with your password, or with a one-time link sent by email. A new account then picks its starter.

**Signed-in matches are ranked, and run on the server.** The browser sends your pick. The server chose the CPU's throw before your pick arrived, works out the result, and sends it back with both health bars. The CPU's throw never reaches the browser before you pick, and the browser never reports a result: the server writes the match to your account when it ends and works out any unlocks in the same step. So that you don't have to take the server's word for it, it sends a seal of each CPU throw (a SHA-256 hash) before you pick, and the game checks the throw against the seal when it is revealed.

**The CPU gets harder as you play**: Novice for your first 3 matches, Veteran up to your 10th, then Master. The last fighter you have left to unlock always fights at Master.

**Leaving a match.** A ranked match you leave unfinished counts as a loss when you start another, or after 15 minutes without a throw. If the page reloads or the connection drops, the title screen offers **Resume match**, and a throw whose answer went missing is sent again. If the server can't be reached when a match starts, you can play an unranked match instead, which isn't saved.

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

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/signup.png" alt="The sign-up screen: Sign in and Create account tabs, then email, password and handle fields with their rules, and a Create account button."></td>
    <td width="33%"><img src="docs/screenshots/starter.png" alt="Pick your starter: Rei, Nok and Ji-woo on their home stages, with Nok chosen, a Start with Nok button, and a warning that the choice is permanent."></td>
    <td width="33%"><img src="docs/screenshots/select-ranked.png" alt="Fighter select for a ranked player who started with Nok and has won four of six matches: Rei, Nok, Ji-woo and Mei Lin in colour. Ana, Dmitri, Tetsuya and Ravi are black silhouettes with a thin grey rim, marked Locked, each with its condition and a progress bar: Win 5 matches, 4 of 5 wins; Win 3 matches in a row, 1 of 3 in a row; Land 5 finishers, 1 of 5 finishers; Beat every other fighter at least once, 4 of 7 fighters beaten."></td>
  </tr>
  <tr>
    <td align="center">Sign up</td>
    <td align="center">Starter pick</td>
    <td align="center">Fighter select, ranked</td>
  </tr>
</table>

<table>
  <tr>
    <td width="40%"><img src="docs/screenshots/new-challenger.png" alt="The NEW CHALLENGER card: a red banner reading New Challenger across the top of the Beach at Sundown stage, Ana standing on it with a fist raised, her name Ana Beatriz Vilar and Capoeira printed below, the line Now in fighter select, and a Continue button."></td>
    <td width="60%"><img src="docs/screenshots/account.png" alt="The account page: the handle and member-since date beside Nok on the Rooftop Stadium in a bone frame; a record of 4 wins, 2 losses, 67% win rate, 1 perfect win, 1 finisher landed, current streak 1, best streak 2; the roster with 4 of 8 unlocked and progress under the locked four; a table of matches played, won and perfect for each unlocked fighter; the six recent matches newest first, each naming the CPU's handle, one tagged Perfect; and forms to change the handle and password, sign out, and delete the account."></td>
  </tr>
  <tr>
    <td align="center">A match unlocked a fighter</td>
    <td align="center">The account page</td>
  </tr>
</table>

<img src="docs/screenshots/sprites.png" alt="Sprite sheet: all eight fighters, each in five frames: ready, rock, paper, scissors and win.">

Every frame each fighter can show: ready, the three throws, and the win pose.

<img src="docs/screenshots/lineup.png" alt="The eight fighters standing in a row, first in colour and then in black with a thin grey rim, as locked fighters are drawn. Each black shape is different: a bun, a headband's tails, spiky hair, big curls, a long braid, a flat-top and beard, a sumo topknot over a heavy body, and a fist raised high.">

The roster in colour and in solid black, as locked fighters will stand on the select screen. No two share a shape.

<img src="docs/screenshots/stages.png" alt="The eight stages in two rows of four, each labelled with its fighter: Hall of the Shrine (Rei), Rooftop Stadium (Nok), Neon District (Ji-woo), Beach at Sundown (Ana), Harbour Loft (Mei Lin), Tatami Hall (Dmitri), The Dohyo (Tetsuya) and Backwater Temple (Ravi).">

The eight stages at their 16-bit resolution, 320×180 pixels each.

<img src="docs/screenshots/specials.png" alt="The eight specials, two frames each, with the winner on the left on their home stage: Rei's white streak and shockwave ring, Nok's red spark and burst, Ji-woo's blue arc and lightning bolt, Ana's golden arc, Mei Lin's green fists, Dmitri lifting Tetsuya with dust on the floor, Tetsuya's palm prints and ground ring, and Ravi's orange ribbon striking low.">

Each special in flight and as it lands.

<img src="docs/screenshots/finishers.png" alt="The eight finishers, two frames each, on the winner's home stage frozen in grey: Rei's punch streaks, Nok's knee then red cracks across the screen, Ji-woo's blue arcs then a lightning burst, Ana upside down on a golden circle then the circle closing, Mei Lin's green punches then Dmitri's outline in jade shards, Dmitri lifting Tetsuya then slamming him down, Tetsuya's gathering lines then his palm thrust, and Ravi's orange ribbon spiralling then biting.">

Each finisher winding up and as its main blow lands, without the camera push.

<img src="docs/screenshots/phone.png" width="300" alt="The arena on a phone in portrait: Rei and Tetsuya on their split stages, their short names in the HUD, the PICK callout, and the Rock, Paper and Scissors buttons along the bottom.">

On a phone, the arena fills the screen and the three throws sit under your thumb.

### The 16-bit look

Each fighter is drawn as vector art on a shared rig, and each stage as a layered vector scene. A generator then turns them into pixel art at a 16-bit console's resolution:

- Fighters become 62×90-pixel sprites in 15-bit colour, with a dark outline, light on the top-left edges and shade on the bottom-right.
- Stages become 320×180-pixel scenes, cut down to 28 colours, with dithered gradients.
- Moving parts are separate layers: cherry petals, floodlight cones, rain and neon, surf, a boat crossing a window, dust motes, tassels and lamp flames.

The specials and finishers don't go through the generator. They are drawn straight onto the sprite grid in code, in four tones of each fighter's colour, so an effect pixel is the same size as a fighter pixel.

The game draws all of this as SVG with hard edges, so the pixels stay sharp at any screen size. Animation moves in whole frames, the way sprite games did. Outside the arena, a fighter on their stage is drawn at a whole number of screen pixels per pixel, never smaller than the art itself. A narrow screen crops the stage instead of shrinking it. [docs/design/pixel-art.md](docs/design/pixel-art.md) explains the pipeline.

## Status

Built milestone by milestone, following the build order in the spec.

| # | Milestone | State |
|---|---|---|
| 1 | Scaffold and engine | Done |
| 2 | The rig and two fighters | Done |
| 3 | Two stages and the arena, and the 16-bit look | Done |
| 4 | Remaining six fighters and stages | Done |
| 5 | Specials | Done |
| 6 | Finishers | Done |
| 7 | Supabase and auth | Done |
| 8 | Progression and the account page | Done |
| 9 | Polish and ship | Not started |

## Running it

Needs Node 22.18 or newer. Vitest needs 22.12, and `npm run screenshots` runs a TypeScript helper with Node's built-in type stripping, which is on by default from 22.18.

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

`npm run coverage` runs the unit tests with a coverage report. The screens are covered by the end-to-end tests below, not by unit tests, so their figures there are low.

The end-to-end tests play full matches (including seeded ones that end 3–0, 3–1 and 3–2) and fire every special and finisher from both sides, in Chromium against the production build. The first time, install the browser:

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

`npm run dev` serves the app at http://localhost:5173: title, fighter select, a best-of-five against the CPU with a special on every round win and a finisher on a perfect win, and the result screen with Rematch, Change fighter and Title. Without a Supabase project there is no sign-in, all eight fighters are open, and every match runs in the browser against a Novice CPU, as before milestone 7.

### Accounts

Accounts need a Supabase project: a local one for development and the tests, or a hosted one.

**Locally**, the Supabase CLI (a dev dependency) runs the whole stack in Docker: Postgres with the migrations in `supabase/migrations`, auth, the API, the `play` Edge Function, and Mailpit, which catches sign-in emails at http://127.0.0.1:54324. With Docker running:

```bash
npx supabase start
```

```bash
npm run test:db
```

`npm run test:db` runs against that stack. It checks that one account can't read another's rows, that the browser can't write a match, an unlock or a stat, and that a server-run match plays, seals, refuses and forfeits as it should. It also checks that each unlock condition fires on the match that meets it and not one match before, the account page's handle change and account deletion, the Auth settings they rely on, and that a match and a deletion at the same moment can't deadlock.

```bash
npm run test:rollback
```

```bash
npm run test:restore
```

`npm run test:rollback` runs every migration forward, back through its rollback in `supabase/rollbacks`, and forward again, comparing the schema at each step. `npm run test:restore` backs up a seeded database, restores it into a new one built from the migrations, and checks every row came back. [docs/database.md](docs/database.md) is the runbook for changes, backups and restores. To play against the stack, copy `.env.e2e` to `.env.local` (it holds the stack's public URL and publishable key, the same on every machine) and run `npm run dev`.

The end-to-end tests build with `.env.e2e` and use the same stack. They sign up through the game's own form and confirm the email from Mailpit, and read deletion codes there too. When it isn't running, the account tests skip; in CI they fail instead, and CI starts the stack before the tests. To stop it:

```bash
npx supabase stop
```

**A hosted project.** Create one on supabase.com, then link it, push the schema and deploy the function:

```bash
npx supabase link --project-ref your-project-ref
```

```bash
npx supabase db push
```

```bash
npx supabase functions deploy play
```

Then, in the project's authentication settings:
- Set the site URL to the address the game is served from, and add it to the redirect URLs, so sign-in links come back to the game.
- Keep email confirmations on, and confirming an email change at both addresses. With confirmations off, sign-up tells anyone whether an email already has an account, and one click in a new inbox moves an account's email, so a session left open could take the account over.
- Keep the minimum password length at 8 or more, to match the sign-up form.
- Turn on requiring the current password to change it, and secure password change, which asks a session older than a day to sign in again first. The account page asks for the current password.
- Give the magic-link email the template in `supabase/templates/magic_link.html`. It carries the 6-digit code (`{{ .Token }}`) as well as the link: deleting an account takes the code.
- Turn on the password-changed notification, with `supabase/templates/password_changed.html`.

`supabase/config.jsonc` has each of these on for the local stack, with the reason beside it.

**The static host** must serve `index.html` for `/account` as well as `/`, so the account page can be opened, bookmarked and reloaded at its own address, and send three headers with every page: `Content-Security-Policy: frame-ancestors 'none'`, `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff`, so another site can't frame the game. `vercel.json` sets both up on Vercel, and `public/_headers` and `public/_redirects` on Netlify. `npm run dev` and `vite preview` send the same headers. `src/headers.test.ts` checks that all of them agree with `SECURITY_HEADERS` in `vite.config.ts`.

Deleting an account runs as the database owner (`postgres`). It removes the user from Supabase Auth's `auth.users`, with Auth's flow-state and audit-log rows for them, and reads `auth.sessions` and `auth.mfa_amr_claims` to check the sign-in is fresh and came from the inbox. The local stack allows that. It hasn't been tried on a hosted project yet, along with the function deploy below.

Last, copy `.env.example` to `.env.local` (or set the same two variables wherever the game is built) with the project's URL and its anon or publishable key. Only those two values go into the build. The `play` function reads the service key from its own environment on Supabase. The game refuses a secret key at start-up, and `npm run build` fails if one reaches the bundle.

The function imports the game code from `src/game` and `src/server`, outside `supabase/functions`. That works with the local stack; deploying it has not yet been tried against a hosted project.

### Rig lab

http://localhost:5173/#lab opens the **rig lab**, the test bench for the fighters, their specials and their finishers:

- Any two fighters face each other at full size, chosen with **Left fighter** and **Right fighter**. The right one is mirrored.
- **Hand** switches both lead hands between strike (fist), guard (open palm) and grapple (two fingers).
- **Arm** sets rest (48°), pump (three swings between 48° and 12°), throw (0°) or win (−46°).
- **Silhouette** draws both in solid black, as locked fighters appear.
- **Vector source** swaps the 16-bit sprites for the vector art they are generated from.
- **Play a round** runs the arena's timing: three pumps with closed fists, the picks shown on the throw, then the left fighter's special hits the right one and the left raises an arm.
- **Special** fires either fighter's special at the other, from the left or from the right.
- **Finisher** plays either fighter's whole finisher sequence on the other, from the left or from the right: the freeze, PERFECT, the push, the finisher, the flash, the drop and the name. Any key or click skips it.
- **New challenger** plays the NEW CHALLENGER card for any fighter, or for the two chosen above in turn, as one match can unlock two.
- Below, the same pair at 48, 96 and 160 px tall.
- **The roster, in colour and in black:** all eight side by side, then as silhouettes, to compare their shapes.
- **On every stage:** one fighter on all eight stages, standing where the arena puts the player and the opponent. **Whose row** picks the fighter, or **All** shows all 64 pairings.

With reduced motion turned on in the OS, the pump and the idle breathing stop, the arm snaps between frames, a special shows as one still picture, and a finisher runs its short version.

## Layout

```
src/
  game/          pure TypeScript game logic, no React (milestone 1)
    types.ts     Move, Exchange, Rng
    rng.ts       seeded RNG (mulberry32); game code never calls Math.random
    resolve.ts   who beats whom
    engine.ts    match state: rounds, health, ties, the perfect condition, the Opponent interface
    bots.ts      CPU opponent: tiers, pattern model, personalities, handles
    round.ts     the arena's round flow as a pure state machine (milestone 3; the finisher in milestone 6)
    *.test.ts    unit tests
    fighter.ts   the Fighter record type and unlock rules (milestone 2)
    roster.ts    fighter ids, starters, bot styles and unlock rules, without the art (milestone 7)
    authority.ts the RoundAuthority seam; LocalAuthority runs a match in the browser
    commit.ts    the seal on each server-chosen throw: SHA-256 of match, throw, move and nonce
    progress.ts  each unlock condition in words, and the player's progress toward it (milestone 8)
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
    roster.test.ts  milestone 4's check: distinct silhouettes, every fighter legible on every stage, locked outlines 3:1
  fx/            effects drawn over the arena (milestones 5 and 6)
    skip.ts      which keys skip a beat, shared by the finishers and the NEW CHALLENGER card
    pixels.ts    a sparse pixel canvas and the shapes the effects are drawn with
    reel.ts      what specials and finishers share: geometry, placing, moves, palettes
    specials.tsx one reel of frames per fighter, and <SpecialFx>, which places and plays it
    finisherReels.ts  each fighter's finisher as frames and moves, and the sequence's timing
    finishers.tsx     the finisher sequence, one component per fighter, and the camera push
  screens/       Title, Select, Arena and Result (milestone 3)
    Arena.tsx    the split-diagonal arena, HUD and round clock
    Login.tsx    sign in, create an account, or get a sign-in link (milestone 7)
    Starter.tsx  a new account's one-time starter pick
    Waiting.tsx  waiting for the server, with the unranked offer when it's down
    RosterCard.tsx  a fighter's card on their stage: in colour, or locked with condition and progress (milestone 8)
    NewChallenger.tsx  the NEW CHALLENGER card the result screen plays for each fighter a match unlocks
    CardQueue.tsx      the queue of cards still to show, over the result screen or the title
    Account.tsx  the account page at /account: record, roster, each fighter, recent matches, settings
  lib/           the browser's side of accounts (milestone 7)
    supabase.ts  the auth and API clients, from the public URL and anon key only
    keys.ts      recognises secret keys, for the start-up check and the build's guard
    errors.ts    AccountError and the sentences a player sees when a request fails
    auth.ts      sign-up, sign-in, sign-in links, sign-out and the account state
    profile.ts   the player's profile, unlocks and record, and the starter pick
    account.ts   the account page's data, changing the handle, and deleting the account by emailed code
    unseen.ts    cards a player hasn't seen yet, kept in the browser until they are
    play.ts      ServerAuthority: calls the play function, retries, and checks every seal
  server/
    play.ts      the play function's logic: start, throw and resume; tested in Node, served on Deno
  lab/           rig lab, the fighters' test bench (at #lab)
  styles/
    tokens.css   palette, type and sizing tokens
    arcade.css   base styles
  App.tsx        screen flow: title, select, arena, result, and the account page at /account
public/
  _headers, _redirects the static host's headers and the /account address, on Netlify
vercel.json            the same on Vercel
supabase/
  migrations/          the schema, row-level security, record_match and the play functions; the account page's functions
  rollbacks/           each migration's rollback, with the same name (npm run test:rollback)
  functions/play/      the Edge Function's entry point on Deno
  templates/           the sign-in email, with its code, and the password-changed email
  config.jsonc         the local stack's settings
db/                    database tests against the local stack (npm run test:db)
scripts/pixelate/      the generator: vector art to pixel data (npm run pixelate)
scripts/screenshots/   retakes the README screenshots (npm run screenshots)
scripts/rollback-check.sh, restore-check.sh   migrations forward and back; a backup restored (npm run test:rollback, test:restore)
scripts/e2e-ci.sh      the end-to-end tests in Playwright's image, as CI runs them (npm run e2e:ci)
scripts/secret-scan.sh gitleaks over the history, or the staged changes from the pre-commit hook (npm run secrets)
e2e/                   Playwright: full matches on desktop and phone, the whole roster on select, every special and finisher
  accounts.spec.ts     sign-up, ranked matches, resume, retries and tampering, against the local stack
  progression.spec.ts  the NEW CHALLENGER card, a real unlock in a ranked match, and the account page, its controls and failures
  hosting.spec.ts      the framing and sniffing headers, and the game served at /account
  accounts.ts          signing up (confirmed by email), the test mail server, the session and live play, shared by the account specs
  outcomes.ts          seeded matches that end 3–0, 3–1 and 3–2
prototype/
  rps-throwdown.html   the original single-file prototype, kept for visual reference
docs/reviews/          QA and red-team review for each milestone
docs/database.md       the database runbook: changes, rollbacks, backups, restores and what deletion can't undo
docs/design/           the 16-bit art pipeline, and plans for later milestones such as server-run rounds
docs/screenshots/      the README screenshots (documentation only, not part of the build)
.github/workflows/     CI: typecheck, unit tests and build; a secret scan; then a local Supabase stack, the database tests, the rollback and restore checks, and the end-to-end tests
```

The build is about 760 kB of JavaScript (208 kB gzipped), plus the account page, a 16 kB chunk that loads when it is first opened. Most of the main bundle is the generated pixel art for eight fighters and eight stages, which the select screen shows all at once. The specials and finishers are drawn by code, and add about 17 kB and 22 kB. The Supabase auth and API clients add about 140 kB (35 kB gzipped): only those two, not the whole Supabase library. `vite.config.ts` sets the size warning at 765 kB, so a jump still warns.

The font, Press Start 2P, is self-hosted through Fontsource, so the build makes no third-party requests. The built `index.html` carries a Content-Security-Policy that allows only the app's own scripts, styles and fonts, and connections only to itself and the Supabase project. The dev server leaves it out, because hot reloading needs inline scripts.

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
- **The winner's special** (step 6 of the round sequence) arrived in milestone 5: see below.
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
- **"All eight silhouettes are distinct in black"** is tested, not just eyeballed. `src/pixel/roster.test.ts` measures how much each pair of standing sprites overlaps (intersection over union), at full size and at a quarter size, since the spec asks that no two read alike at thumbnail size. Every pair must stay at or under 0.8. The closest pair is Dmitri and Tetsuya, two big grapplers, at 0.73. Rei and Nok, approved in milestone 2, are at 0.71. A locked fighter's outline must also stand out on their own stage: at least 95% of its edge at 3:1 against the black (all of it, with the rim). In black alone, Ji-woo's and Mei Lin's outlines were under 1%.
- **"Every fighter is legible on every stage"** is tested too. Each fighter is placed where the arena puts them, on both sides of every stage. At least 40% of their pixels must differ clearly from the stage pixel behind them (a colour difference, ΔE76, of 30 or more). The lowest is Mei Lin on the Rooftop Stadium at 0.46; most are over 0.6. To get there, the Tatami Hall's walls were darkened, the Harbour Loft's walls painted green, and the Dohyo's crowd made cooler.
- **Mei Lin's black jacket is a navy-black** (`#3a4158`), because a true black disappeared against the night stages.
- **The Neon District's signs show pictures, not writing**: rings, a bowl, a star, music notes and a cup. The stages draw no lettering (their tests reject `<text>`), and marks drawn to look like a real script would read as nonsense to anyone who reads it.
- **The Harbour Loft's boat sails behind the window frame.** Pixel layers can now have a window they show through (`data-px-clip`), so the boat is clipped to the window as it crosses.
- **The fighter-select grid** is four across on wide screens and two across on phones. Cards in a row share the height of the tallest, since a long name runs to two lines.
- **Each fighter record has a `shortName`**, the name they go by (Ji-woo, Mei Lin, Tetsuya), which the spec's `Fighter` type doesn't have. The HUD shows it on screens narrower than 600 px, where full names would be cut off. "Ozeki Tetsuya" would otherwise read as his rank.
- **The neon signs dim very slightly**, so that even the brightest changes by less than 0.1 in relative luminance and no dip counts as a flash. The QA and red-team findings are in [the milestone 4 review](docs/reviews/milestone-4.md).

Milestone 5 (specials):

- **The impact has three beats.** The special leaves the winner's fist as the impact starts and lands at 320 ms. Then the loser flashes, drops their arm and loses the segment, and the health bar changes. The winner raises an arm at 640 ms, and every special is over by 900 ms, well inside the 1.2 s impact. `SPECIAL_TIMING` sets them.
- **Specials are pixel art drawn by code**, not pixelated from vector art like the fighters. Each is a short reel of frames on the fighters' 62×90 sprite grid, in four tones of the fighter's special colour: white, the colour, and two darker shades. The game draws them as SVG paths, so there are still no raster images.
- **One reel serves both sides.** The arena places the two fighters symmetrically, so each reel is drawn for a winner on the left and mirrored as a whole when the winner is on the right. Distances are worked out from the fighters' real boxes, so a special still lands on the body on a phone, where the fighters stand closer.
- **The sprites have no kick frames**, so the kicks and the knee (Nok, Ji-woo and Ana) are shown by their path and their impact rather than by the leg. Dmitri, Tetsuya and Ravi do move: Dmitri lifts and drops the loser, Tetsuya's palms push the loser back, and Ravi lunges. Every move is in whole pixels and ends where it started.
- **Each fighter's special is drawn by its own function.** The spec's `kind` field stays on each record, but it doesn't choose the drawing, since Ji-woo and Ana share the kind `arc` and look nothing alike.
- **"All eight fire in the correct direction on both sides of the screen"** is checked twice. Unit tests run every reel against two opponents at three gaps: the front edge never moves back toward the winner, and the hit lands inside the loser's box and touches their body. The end-to-end tests fire all eight from both sides in the rig lab, step through the frames on screen, and check where each one starts and lands.
- **"Clean up their DOM nodes"**: a special removes itself when its last frame ends, or straight away if the arena moves on or the screen closes, and cancels its moves on the fighters. The end-to-end tests check that no effect nodes, animations or transforms are left, and the match tests check that a special only shows during an impact, on the winner's side.
- **The specials play through the Web Animations API**, not CSS keyframes, so each frame's timing comes from the reel's data, the arena learns when the last frame ends, and leaving the screen cancels them.
- **No special can count as a flash.** No frame draws more than 1,000 sprite pixels at once, under the area WCAG 2.3.1 allows a flash. Mei Lin's six strikes come 56 ms apart, so this matters. Rei's rings stay white for longer than the loser's white hit flash, which would otherwise hide them. The QA and red-team findings are in [the milestone 5 review](docs/reviews/milestone-5.md).

Milestone 6 (finishers):

- **Finishers are the player's.** The spec calls it "the winner's finisher" but defines a perfect score by the player's health, and the engine has done the same since milestone 1. When the CPU wins 3–0, the player has lost, and the result screen comes straight up as before.
- **The beats** are set in `FINISHER_TIMING`. The stage greys over 240 ms, and PERFECT slams on at 80 ms and has shrunk away by 1 s. The camera pushes in from 0.7 to 1.1 s, and the fighter's finisher plays from 1.1 to 2.9 s. Then the white flash, the loser's drop from 2.96 to 3.32 s, the pose from 3.2 s, and the name a letter every 45 ms from 3.3 s. The result comes at 4.5 s.
- **The freeze greys the stage, not the fighters.** The stage's moving layers and both fighters' breathing stop. The stage turns 85% grey and a little darker, and the fighters keep their colour, so the finisher stays easy to follow.
- **The push stops short of 1.35 where the fighters wouldn't fit.** It is measured from what the two sprites paint, and leaves both inside the frame: 1.35 on a desktop, 1.24 on a Pixel 7 held upright, and none in the rig lab on a phone. It scales about a point low on the fighters, so the floor barely moves, and shifts across to centre them without ever uncovering an edge of the stage.
- **The finisher is drawn inside the camera**, so it grows with the push and stays on the fighters. PERFECT, the name, the vignette, the flash and the Skip button sit over the frame and don't move.
- **Each finisher is drawn by code, like the specials.** Each is a reel of frames on the sprite grid, in four tones of the fighter's special colour, with whole-pixel moves for both fighters: steps, lifts, quarter-turns and squashes. The sprites have no kick or knee frames, so the kicks and knees show by their path and impact, and Ana's cartwheel turns her whole sprite on the circle.
- **"The loser drops out of frame"** is measured, like the push. The loser falls straight down, faster each step, until they are below the frame, on any screen and pushed in or not. Tetsuya's and Mei Lin's finishers have already taken the loser away (blown off the screen, or shattered), so there is nothing left to drop.
- **What skips.** Any key skips except a modifier on its own (Shift, Ctrl, Alt, Meta), a key held down, or a shortcut with Ctrl, Alt or Meta. So does a click or tap anywhere, or the Skip button. It listens for the click rather than the pointer going down, so the end of a tap can't land on the result screen that follows. It starts listening a frame after the finisher starts, so the click that starts one in the rig lab doesn't also skip it.
- **A skipped finisher still lands.** The match records `finisherLanded` for every perfect win, skipped or not. Tetsuya unlocks after 5 finishers, and skipping a finisher shouldn't cost the player progress. Milestone 7 stores it on the match row.
- **Reduced motion has no white flash either.** The spec drops the push and the shake. A full-screen white flash is the kind of change reduced motion is for, so it goes too. PERFECT shows over the finisher's one still picture for 0.7 s. Then the loser is gone, the winner poses, the name shows whole, and the result arrives at 1.3 s with its PERFECT badge.
- **Only a perfect result fades in**, in four steps over 400 ms, as the spec's step 7 says. Other results still cut straight in.
- **Three things can end a finisher**: its own animation at 4.5 s, a safety timer 1.5 s later in case the animation never reports (as in a background tab), and the arena's own fallback 3 s after the end. The result is sent once, whichever comes first.
- **No finisher can count as a flash.** The white flash is a single flash: it jumps to 90% white and fades out in three steps over 240 ms. Within a finisher, fewer than 800 sprite pixels may change more than three times in any second, under the area WCAG 2.3.1 allows. The most is about 210, in Rei's flurry.
- **"Never on a 3–1 or 3–2" is tested on real matches.** The end-to-end tests fix the match's random seed (the game asks the browser for one random number per match), then play throws known to end 3–0, 3–1 and 3–2 against the seeded opponent. A unit test replays those matches against the real bot to prove the scores, so a change to the bot fails there first, with a clear message. The QA and red-team findings are in [the milestone 6 review](docs/reviews/milestone-6.md).

Milestone 7 (Supabase and auth; the plan is [docs/design/server-rounds.md](docs/design/server-rounds.md)):

- **Signed-in matches run on the server**, as the accepted plan sets out, so the browser never reports a result. The spec has the browser call `record_match()`. Here only the `play` Edge Function calls it, at the end of a match the server played itself. That closes forged results (milestone 2 review, R2) and the CPU's move sitting in the browser (milestone 3 review, R2).
- **The migrations are named with timestamps** (`20261217000000_schema.sql` and `20261217000100_policies.sql`), because the Supabase CLI applies them in the order of that prefix. Their contents are the spec's `schema.sql` and `policies.sql`.
- **`stats` is a table, not a materialized view.** It has the spec's columns and lives in the private schema. Refreshing a materialized view recomputes every player's record and makes every other match wait for it: with 200,000 matches stored, recording one took 0.9 s. `record_match()` now rewrites only the one player's row, in 5 to 9 ms for a typical player. `public.stats` is a view that shows each player their own row.
- **"Read and write policies restricted to `auth.uid() = user_id`"** is read as read policies only. The browser has no write policy and no write grant on any table. It writes in exactly one place, the one-time starter pick, through `choose_starter()`. Everything else is written by functions only the server may call. Tables and functions that later migrations add start closed to the browser too, and a database test checks that.
- **`matches` has four more columns:** `seq` orders matches for streaks, `forfeit` marks a match left unfinished, `live_match_id` is unique so a match is recorded once (milestone 6 review, R4), and `throws` keeps every exchange for audits. `finisher_landed` is worked out like `perfect`, never taken from the caller (milestone 6 review, R3).
- **The plan's `apply_throw` is called `play_throw`**, beside `play_start`, `play_live` and `play_context`. They take the user id from the play function, which has checked the session, and the browser can't call any of them.
- **A forfeit is a loss** (decision D2). It ends a win streak, and its row keeps the rounds as they stood.
- **The rate limits** (D5) are one live match per account, throws at least 1.5 s apart and at most 100 throws in a match. The red-team pass added one: a new start within 1.5 s of the last is refused if it would forfeit that match, because each forfeit is a recorded loss.
- **A ranked match starts before the arena opens**, not during the round-one intro as the plan said. The intro shows the opponent and their handle, which the server chooses. The wait is usually too short to notice.
- **Guests play the three starters, against a Novice CPU.** The spec lets guests play unranked matches without saying with whom, and opening all eight would give away what an account has to earn. A build with no Supabase project keeps all eight open, as before.
- **The guest's sign-up prompt** shows once per browser, after the first win.
- **The sign-in link is for existing accounts only.** A new account needs a handle, which only the sign-up form asks for.
- **Handles** are unique whatever their case (`citext`). Blocked words are checked after folding case and common digit swaps (0 for o, 1 for i, 3 for e, 4 for a, 5 for s, 7 for t). Short words that turn up inside ordinary words are blocked only as a whole handle or a whole part between underscores. `handle_status()` lets the form explain a refusal before the account is made.
- **The unlock rules live in the database** (`private.roster`), copied from the fighter records. `src/game/roster.test.ts` fails if the fighter records, `src/game/roster.ts` and the migration ever disagree. "Beat every other fighter at least once" means wins over seven different fighters, and "3 matches in a row" counts your best streak so far, so it can't be lost.
- **The leaderboard view** (handle, wins and perfects) can already be read by anyone, signed in or not. The leaderboard screen comes in a later milestone.
- **On the server, the CPU's random numbers come from `crypto.getRandomValues`**, as the plan says, not from a seed.
- **The browser uses only Supabase's auth and API clients** (`@supabase/auth-js` and `@supabase/postgrest-js`), the parts of `supabase-js` the game needs.
- **The NEW CHALLENGER card and the account page** are milestone 8. `record_match()` already returns the fighters each match unlocks. The QA and red-team findings are in [the milestone 7 review](docs/reviews/milestone-7.md).

Milestone 8 (progression and the account page):

- **"Each of the seven unlock conditions fires when its condition is met and not before"** is tested in the database (`db/unlocks.test.ts`). For each condition a fresh account plays the matches that lead up to it, recorded the way the play function records them, and the test checks exactly which fighters every match unlocks: nothing until the match that meets the condition, then that fighter, and never the same fighter twice. The starters count as the seventh condition, tested from all three starting points. A fresh account owns exactly its starter.
- **Progress counts what the next match adds to.** "Win 3 matches in a row" shows your current run, not your best: a best run of 3 would already have unlocked Dmitri. "Beat every other fighter" counts the different fighters you have beaten, out of 7. A one-off condition (a single perfect win) shows no count.
- **The NEW CHALLENGER card opens over the result screen**, which can't be reached behind it until the last card is dismissed. Its beats are set in `challengerTimeline()`: the stage slides in over 0.48 s, the fighter walks on from 0.52 s and raises an arm at 1.18 s, the name prints from 1.5 s at 70 ms a letter and the art at 35 ms a letter, then the banner stamps down. The longest, for Ana Beatriz Vilar, is complete at 3.67 s.
- **What dismisses the card.** Any key or tap during the beats shows the finished card, and never dismisses it: focus starts on the card itself, so a key pressed to skip the finisher can't also skip the card, and a key held down from the arena is ignored. When the card is complete, focus moves to **Continue**. Continue, Enter, Space or Escape dismisses it.
- **Several unlocks get a card each**, in roster order, marked "Unlocked 1 of 3" and so on.
- **The account page has its own address**, `/account`, so the browser's Back button leaves it and it can be reloaded or bookmarked. Anyone not signed in who opens it is sent to the title, which offers sign-in. It loads when first opened, so the rest of the game doesn't carry it.
- **Fighter records** list every unlocked fighter, with zeros for any not yet played, from a new `fighter_records` view that only ever sees the player's own matches. **Recent matches** are ranked matches, since unranked ones aren't saved; a forfeit says so. The win rate is rounded to a whole percentage and shows a dash before the first match. Dates are in the browser's own format.
- **A new handle** follows the sign-up rules, and changing only its case is allowed. A real change can be made once a day, and the old handle is held for its owner for 30 days, so a moment's rename can't hand it to someone waiting for it (the team review, SEC-3).
- **Changing the password needs the current one** (Supabase's `require_current_password`), unless the session came from an email link or code: Supabase doesn't ask then, because whoever holds the inbox could reset it anyway. Secure password change makes a session older than a day sign in again first, and the owner is emailed about every change (the team review, SEC-1).
- **Deleting the account needs a code from the account's inbox as well as the typed handle.** The spec asks for a typed confirmation. The milestone 8 review found that alone lets anyone at a signed-in browser delete the account for good ([R1](docs/reviews/milestone-8.md)), and its fix, the password, still let a session signed in by email link delete without proof (the team review, SEC-1). So the page sends a 6-digit code, signs in with it, and the server deletes only for a sign-in by email code or link in the last 10 minutes. The handle must be typed exactly, in its own case, and the page explains a near miss.
- **Deletion clears Supabase Auth's leftovers too**: its flow-state rows and its audit-log rows for the account, which hold its id and email (the team review, DB-1). Deleted handles are held for nobody for 30 days, with no account id kept.
