# Milestone 7 review: QA and red team

**Scope:** milestone 7: the Supabase schema and row-level security, `record_match()`, sign-up, sign-in and the starter pick, and the server-run ranked matches from [the accepted plan](../design/server-rounds.md): the `play` Edge Function, the RoundAuthority seam, seals on the CPU's throws, forfeits, rate limits, resume, the CSP and the build's secret-key guard.
**Date:** Dec 17, 2026
**Method:**
- Code read against SPEC.md (Accounts and data, Progression, the hard rule on the service-role key) and the plan's attack table, and the milestone's check: "a second browser profile cannot read the first account's rows, and unlock state cannot be altered from the browser console."
- Unit tests for the play function's logic against a fake database, and for the browser's side (ServerAuthority) against a mocked network with a fake clock.
- Database tests (`npm run test:db`) against a local Supabase stack: real Postgres, PostgREST, auth and the Edge Function, called as a visitor, as a player, as another player and as the server.
- Playwright end-to-end tests against the production build, with its Content-Security-Policy, on a desktop and a phone (Pixel 7), against the same stack. They were also run inside the Playwright Docker image as a non-root user, as CI runs them.
- Attacks from the browser console with a real session: direct writes, calls to the server's functions, another account's match, a forged token. Also scripted starts, oversized bodies, and a probe table and function created the way a later migration would.
- Load: 200,000 matches written to the local database, to time recording one more.
- Screenshots of sign-up, the starter pick and ranked fighter select on a desktop, a phone held upright and a short landscape screen.
- Each new test that guards a fix was run against broken code first, to check that it fails.

Findings use the same marks as the earlier reviews: **Fix**, **Plan** or **Accept**.

**What held up:**
- **"A second browser profile cannot read the first account's rows."** End to end, a second browser context signs up a second account and asks for the first account's profile, unlocks, matches and stats. Asked for by id, every answer is empty, and the full lists never mention the first account. The database tests check the same for every table and view, and check that a visitor with no session gets nothing but the leaderboard.
- **"Unlock state cannot be altered from the browser console."** From inside the page, with the player's own session and the publishable key the bundle carries, the end-to-end test tries to insert an unlock, delete one, change the starter, pick a second starter, call `record_match()` and `play_throw()` directly, and start a match with a locked fighter. It also writes an unlock with a forged service-role token signed with `alg: none`. Each is refused (400, 401 or 403), and after a reload the account owns exactly its starter and has no matches. The database tests repeat this for every table and every function, and check that nothing changed.
- **The CPU's throw never reaches the browser early.** The end-to-end test records every answer the play function sends. Before each throw, an answer carries only the match, the throw number and a seal: the keys are checked exactly. Every revealed throw matches the seal sent before the pick. The database test checks the same from outside the browser.
- **Throws are taken once.** A throw sent again with the same pick gets the same answer. A changed pick, a throw out of order, a throw sooner than 1.5 s after the last, and a throw for another account's match are all refused.
- **Matches are recorded once, from the server's own history.** `record_match()` re-resolves every throw with the 3×3 rule, refuses throws that don't add up to a best-of-five, works out `perfect` and `finisher_landed` itself, and records each live match once. An unchosen starter unlocks at its win count and not one win before.
- **Interruptions.** After a reload, the title offers **Resume match** and the match picks up at the right throw, with the same opponent and health. An answer lost on the way is sent again and gets the same answer. A dead connection shows "Connection lost" with **Try again**, which works once the connection is back. A match left for a new one, or idle for 15 minutes, is recorded as a forfeit and a loss.
- **The secret key can't ship.** A build with an `sb_secret_` key, or a JWT whose role is `service_role`, anywhere in its output fails with the file and the offset. The game also refuses a secret key at start-up. The built page's CSP allows connections only to itself and the Supabase project.
- **Guests.** A guest can play only the three starters, unranked, and is invited to sign up once, after their first win and never again in that browser.
- **The milestone's checks fail when broken.** Before the review fixes, three changes to the database were each caught: an insert policy on `matches`, `record_match()` granted to players, and a stats view that didn't filter by player (4 failing tests between them). The checks added for the findings below fail too: see each one.
- **Supply chain.** Two new runtime dependencies, `@supabase/auth-js` and `@supabase/postgrest-js`, both from Supabase, and the Supabase CLI as a dev dependency. `npm audit` reports 0 vulnerabilities.

## Summary

| # | Finding | Area | Severity | Decision |
|---|---|---|---|---|
| Q1 | The starter button was below the fold on a phone | QA: layout | Low | Fix |
| Q2 | A player whose profile didn't load was shown the guest screens | QA: functional | Low | Fix |
| Q3 | A test file held the local stack's secret key | QA: hygiene | Low | Fix |
| Q4 | A failed profile load takes 7 seconds to show | QA: functional | Info | Accept |
| Q5 | The JavaScript bundle grew by 140 kB | QA: performance | Info | Accept |
| Q6 | Deploying the function to a hosted project is untested | QA: deployment | Info | Plan for milestone 9 |
| R1 | A script could start matches without limit, each one a recorded loss | Red team: abuse | Medium | Fix |
| R2 | Recording a match refreshed every player's stats and made every other match wait | Red team: denial of service | Medium | Fix |
| R3 | Tables and functions added later would start open to the browser | Red team: access control | Low | Fix |
| R4 | A refused throw left the arena on "Connection lost" for good | Red team: resilience | Low | Fix |
| R5 | The play function read a body before checking its size | Red team: denial of service | Low | Fix |
| R6 | Sign-up tells anyone whether an email has an account | Red team: privacy | Info | Accept, with a setting for hosted projects |
| R7 | Sending someone a sign-in link to your own account | Red team: login CSRF | Info | Accept |
| R8 | The leaderboard can be read without signing in | Red team: privacy | Info | Accept |
| R9 | Every play call checks the session with the auth server | Red team: performance | Info | Accept |
| R10 | Locked fighters are still in the page | Red team: integrity | Info | Accept |

## QA

### Q1. The starter button was below the fold on a phone (Low, Fix)

The starter pick shows Rei, Nok and Ji-woo full-size on their stages, as the spec asks. On a Pixel 7 the three cards stack, so after tapping one the **Start with** button was two screens down, with nothing on screen to say it was there. Below 760 px wide the button bar now sticks to the bottom of the screen, above the safe-area inset, with a border to separate it from the cards. A screenshot on the Pixel 7 shows the bar at y = 741 of an 839-pixel screen.

### Q2. A player whose profile didn't load was shown the guest screens (Low, Fix)

If the session was fine but the profile couldn't be read (the database down, say), the title showed the error with **Try again**, but **Play** went to the guest fighter select: three starters, "Guest: matches are unranked and not saved." A signed-in player could then play a match they thought was saved. Fighter select now shows the error with **Back** instead. A new end-to-end test makes the profile fail to load after sign-up, checks the title, fighter select and the recovery once the database answers, on both projects. With the fix taken out, it fails on both.

### Q3. A test file held the local stack's secret key (Low, Fix)

A scan of the tree before the first commit found that `src/lib/keys.test.ts`, which tests the secret-key guard, held the local Supabase stack's default secret key as its example. That key only opens a local stack and is the same on every machine, but secret scanners would flag the repository, and the habit of pasting a real key into a test is the one the guard exists to stop. The tests now build their example keys at run time from pieces, so no complete key appears in the source. A rescan found no secret-format keys or JWTs anywhere in the tree or the commit. `.env.e2e` holds only the stack's publishable key, which is public.

### Q4. A failed profile load takes 7 seconds to show (Info, Accept)

Supabase's API client retries a request that fails with a 503 (or doesn't connect) three times, 1, 2 and 4 seconds apart. So when the database is down, the title reads "Loading your account" for about 7 seconds before the error and **Try again** appear. A brief outage recovers on its own in that time, which is worth the wait. Q2's test waits for it.

### Q5. The JavaScript bundle grew by 140 kB (Info, Accept)

The build is now 745 kB (202 kB gzipped), up from 604 kB (167 kB). The growth is Supabase's auth and API clients. The game imports only those two packages, not `supabase-js`, which would add its realtime, storage and functions clients as well. The size warning moved from 700 to 760 kB, with a comment saying why. Milestone 9 can still revisit loading: the clients aren't needed until the title has drawn.

### Q6. Deploying the function to a hosted project is untested (Info, Plan for milestone 9)

The `play` function imports the game from `src/game` and its logic from `src/server`, outside `supabase/functions`, so that the browser, the server and the tests share one copy of the bot. The local stack serves it that way, and every test passes against it. No hosted project exists yet, so `supabase functions deploy play` hasn't been tried. The README says so. Milestone 9 ships the game and will deploy it; if the deploy doesn't bundle files outside `supabase/functions`, a build step can copy them in.

## Red team

### R1. A script could start matches without limit, each one a recorded loss (Medium, Fix)

The plan limits throws to one every 1.5 s, and an account to one live match. But a new start forfeits the live match, and each forfeit writes a match row and recomputes the player's stats. Nothing limited starts: a script made 20 starts in 371 ms and left 19 forfeit rows. At that pace one account could write thousands of rows a minute, and every one does the stats work in R2.

`play_start()` now refuses a start that would forfeit a match created less than 1.5 s ago, with the same `too_fast` answer and retry time as a throw. A start with no live match is never held back, and the real game can't start two matches that fast. A database test checks the 429 and that only the forfeits it meant to make were recorded; with the check taken out, it fails.

### R2. Recording a match refreshed every player's stats and made every other match wait (Medium, Fix)

The spec's `stats` is a materialized view, refreshed after each match. A refresh recomputes every player's record, and while it runs, every other match that ends waits for it. With 200,000 matches in the local database, recording one match took 0.9 s. With many players, the whole game could record about one match a second, and a script (R1) could keep it there.

`stats` is now a table with the spec's columns, in the private schema. `record_match()` works out the one player's record from their own matches and writes that row, in 5 to 9 ms for a typical player. A player who had played 200,000 matches themselves would wait about 300 ms, and nobody else would wait at all. The browser reads its own row through the `public.stats` view, as before. The README lists this among the ways the spec was read.

### R3. Tables and functions added later would start open to the browser (Low, Fix)

Supabase grants the browser's roles (`anon` and `authenticated`) full rights on every new table and function in the `public` schema, and Postgres lets anyone execute a new function. The milestone's migrations revoke those grants object by object. A later migration that forgot to would open its table or function to the browser, and a security-definer function opened that way could write anything.

The policies migration now changes the default privileges, so new tables, sequences and functions in `public` start with no rights for the browser, and new functions with no execute for anyone. Each migration grants what it means to. A database test creates a table and a function the way a later migration would, and checks that the browser's roles can't use them while the server can. With the default privileges left as Supabase sets them, it fails.

### R4. A refused throw left the arena on "Connection lost" for good (Low, Fix)

If the server refused a throw for good (another tab had started a new match, so this one was over), or its answer didn't match the seal it had sent, the arena showed "Connection lost" with **Try again**. Trying again could never work, so the player was stuck in a match that no longer existed.

The browser now tells the two apart. A network failure or a server error still shows **Try again**. A refusal, or an answer that fails its seal or doesn't add up, ends the match on screen: "This match can't go on", with the reason and **Leave match**, which goes back to the title, where the other tab's match is offered to resume. A new end-to-end test plays this out with a second start from the console. With the arena treating every failure as a lost connection, it fails on both projects.

### R5. The play function read a body before checking its size (Low, Fix)

The function read the whole request body, then refused it if it was over 2 KB. A throw is under 200 bytes. A signed-in player could send a large body and the function would hold all of it in memory first. It now refuses a body whose declared length is over the limit before reading it, with a 413, and still checks the length after reading for a body that declares none. The size is checked only after the session, so a visitor can't make it read anything at all. A unit test sends a request that declares a large body; with the early check taken out, it fails.

### R6. Sign-up tells anyone whether an email has an account (Info, Accept, with a setting for hosted projects)

The local stack runs with email confirmations off, so the end-to-end tests can sign up and play straight away. With them off, signing up with an email that already has an account answers "already registered", so anyone can test whether an email is signed up. With confirmations on, Supabase answers a repeat sign-up the same way as a new one. The README's setup for a hosted project says to turn confirmations on. The game already handles the confirmation step: sign-up tells the player to check their email for a link to confirm the account.

### R7. Sending someone a sign-in link to your own account (Info, Accept)

An attacker could request a sign-in link for their own account, then send it to someone else, hoping they play while signed in as the attacker. The game uses Supabase's PKCE flow: the link carries a one-time code that can only be exchanged in the browser that asked for it, which holds the matching secret. Opened anywhere else, the exchange fails and nobody is signed in. Sign-in links are also only for existing accounts, so a link can't create one. This follows from how the flow works; it wasn't tried end to end.

### R8. The leaderboard can be read without signing in (Info, Accept)

The `leaderboard` view shows every player's handle, wins and perfects to anyone, signed in or not, as the spec's leaderboard does. It never shows ids or emails, and a database test checks that a visitor can read the leaderboard and nothing else. Handles are public by design: the sign-up form says a handle is "shown on the leaderboard".

### R9. Every play call checks the session with the auth server (Info, Accept)

The play function asks the auth server who a token belongs to on every call, rather than checking the token's signature itself. That costs one extra request inside Supabase per throw, but a signed-out or deleted account's token stops working at once, not when it expires. A throw has the 1.26 s of pumps to come back, and the arena holds at the top of the pump if it is slow, so the cost doesn't show. The tests forge a token with `alg: none`, and it is refused.

### R10. Locked fighters are still in the page (Info, Accept)

Fighter select draws locked fighters as silhouettes, and their cards still carry the fighter's id. A player can read it, or click a locked card from the console, but the roster is public and nothing about it is secret. What matters is that the server decides: the play function refuses a start with a fighter the account hasn't unlocked, and a database test checks that.

## Earlier follow-ups

- **Milestone 2's R2 (forged match results) and milestone 3's R2 (the CPU's move readable in devtools)** are closed by the server-run matches. A signed-in player's match is played and recorded by the server, and the CPU's throw stays there until the pick arrives.
- **Milestone 6's R3 (claiming finishers never landed)** is closed: `record_match()` works out `finisher_landed` from the throws, and the browser never sends it.
- **Milestone 6's R4 (a result sent twice counted twice)** is closed: each live match is recorded once, and a database test calls `record_match()` twice for the same match.
- **Milestone 5's R3 (an unknown fighter id stops the arena)** is closed for ids from the server. The profile drops any unknown fighter id before the screens see it, and the browser checks every fighter id in the play function's answers before it starts the arena. The arena itself still throws for an unknown id, which can now only come from the code.
- Milestone 3's Q6 (leaving a match partway) and milestone 4's Q6 (bundle size) and R3 (a review of the depicted arts) remain planned for milestone 9. Leaving a ranked match partway now counts as a forfeit, as decision D2 set out.
