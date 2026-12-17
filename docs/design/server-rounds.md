# Plan: the server runs the rounds

**Status:** built in milestone 7 (Dec 17, 2026). Accepted for milestone 7 on Dec 14, 2026, with all five decisions at the end settled as recommended.
**Fixes:** milestone 2 review [R2](../reviews/milestone-2.md) (forged match results) and milestone 3 review [R2](../reviews/milestone-3.md) (the bot's move readable in devtools).

## As built

The plan below is what was built, with these differences. The [milestone 7 review](../reviews/milestone-7.md) has the red-team pass on the finished flow.

- **`apply_throw` is `play_throw`.** The play function also calls `play_start`, `play_live` and `play_context`. All four take the user id from the function, which checks the session first, and none can be called from the browser.
- **The match starts before the arena opens**, not during the round-one intro. The intro shows the opponent and their handle, which only the server knows, so a "Starting" screen waits for the answer. It is usually too short to notice.
- **`stats` is a table in the private schema**, not the spec's materialized view. A refresh recomputed every player and made every other match wait: 0.9 s per match with 200,000 matches stored. `record_match()` now rewrites one player's row, in 5 to 9 ms.
- **Starts are rate-limited too.** A start within 1.5 s of the last one is refused when it would forfeit a live match, because each forfeit is a recorded loss. A throw can also be refused after 100 throws, far more than a best-of-five with ties needs.
- **A refused throw ends the match on screen.** If the server refuses a throw for good, or its answer doesn't match the seal it sent, the arena says the match can't go on and offers **Leave match**, rather than retrying forever.
- **Default privileges.** Tables, views and functions that later migrations add start with no access for the browser, so a new function can't be called by accident before its grants are written.
- **Tests.** The database tests are in `db/` (`npm run test:db`), the function's logic in `src/server/play.test.ts`, the browser's side in `src/lib/play.test.ts`, and the end-to-end account tests in `e2e/accounts.spec.ts`. CI starts a local Supabase stack for the database and end-to-end tests.

## The idea in one paragraph

Today the whole match runs in the browser: the bot, its random numbers, the history and the result. Anything in the browser can be read or rewritten, so a player can see the bot's next move in devtools or report a 3–0 they never played. Under this plan, a signed-in player's match runs on the server instead. The browser sends one pick per throw. The server already holds the bot's move for that throw, works out the result and sends back the bot's move, the outcome and both health bars. When the match ends, the server writes the `matches` row from its own history and checks unlocks in the same step. The browser never holds the bot's move before the throw, and it never reports a result. Both holes close.

The animations, timings and arena stay exactly as they are. The bot's 0.7–1.6 s thinking delay and the 1.26 s of pumps already give each request well over a second to come back.

## How a match runs

```mermaid
sequenceDiagram
  participant B as Browser
  participant F as Edge Function "play"
  participant D as Postgres
  B->>F: start(fighter)
  F->>D: forfeit any unfinished match, create a live match
  Note over D: picks the opponent, tier and handle, and decides the bot's first move
  F-->>B: match id, opponent, handle, a sealed commitment to throw 1
  loop every throw, ties included
    B->>F: throw(match id, throw number, pick)
    F->>D: apply_throw: check the number, store the exchange, decide the next bot move
    D-->>F: the result, plus the match record and any unlocks when it ends
    F-->>B: bot move and its seal, outcome, health, commitment to the next throw
  end
```

1. **Start.** The player picks a fighter. The browser calls `start` during the round-one intro, so its latency is hidden. The server:
   - records any unfinished match as a forfeit (decision D2);
   - picks the opponent fighter, the tier from the account's match count (Master for the last locked fighter) and the handle;
   - decides the bot's first move;
   - returns the match id, the opponent, the handle and a **commitment** for throw 1.
2. **Each throw.** As soon as the player picks, or the timer picks for them, the browser sends the throw number and the pick. It sends at the pick, not at the end of the pumps, which gives the request the whole pump time to come back. The server:
   - checks the throw number;
   - resolves the throw against the move it decided earlier;
   - updates health;
   - decides the bot's move for the next throw, from completed throws only, as now;
   - returns the bot's move, the outcome, both health values and the next commitment.
3. **The end.** On the deciding throw, the same database transaction also:
   - writes the `matches` row, with `perfect` worked out by the server;
   - recomputes `stats`;
   - evaluates the unlock rules;
   - returns any newly unlocked fighters, ready for the NEW CHALLENGER card in milestone 8.

**Commitments.** The server decides each bot move before it sees the player's pick. So that the player doesn't have to take that on trust, the server sends a sealed version of the move ahead of the pick: `SHA-256(match id, throw number, move, random nonce)`. It reveals the move and the nonce with the result. The browser recomputes the hash, which proves the bot didn't change its move after seeing the pick. The check is cheap, and it turns the spec's rule that "the bot sees only the player's move history" into something a player can verify (D4).

## What the server stores

| Table | Holds | Who can read it |
|---|---|---|
| `live_matches` (new) | user, both fighters, handle, tier, personality, the history so far, both health values, the throw count, the pending bot move and its nonce, status, created and last-throw times | **No one through the API.** RLS is on with no policies. Only the Edge Function reaches it, with the service-role key, which lives in the function's environment and never in the browser. |
| `matches` | as in the spec, plus `live_match_id` (unique, so a match can only be recorded once) and the full throw history for audits | Its owner, read-only |
| `unlocks`, `stats` | as in the spec | Their owner, read-only |

`record_match()` stays a `security definer` function, but only the server can call it now: execute is revoked from `anon` and `authenticated`. No client policy allows an insert or update on `matches`, `unlocks` or `stats`.

## Where the code runs

**Chosen: a Supabase Edge Function that reuses `src/game` (D1).** Edge Functions run TypeScript on Deno. The bot, the engine and `resolve` are already pure TypeScript with no React, so the server can import the same files the browser does. There is one implementation of the bot, and the existing tests cover it wherever it runs. Deno needs explicit file extensions, so `src/game`'s imports gain `.ts`, which TypeScript allows with `allowImportingTsExtensions`.

The function computes the throw, then calls one Postgres function, `apply_throw`, that does every write in a single transaction:
- It checks that the throw number is the next one.
- It re-checks the outcome against the 3×3 rule in SQL, as a second line of defence.
- It stores the exchange and the next pending move.
- When the match ends, it also writes the match row, stats and unlocks.

A crash between two writes can't leave a half-recorded match.

**On the server, every random draw comes from `crypto.getRandomValues`**, not the seeded mulberry32. Its 32-bit seed could in principle be worked out from a few observed moves, and the server never needs to replay a match from a seed: it stores the history.

**Alternative: everything in Postgres.** Port the bot to PL/pgSQL. It avoids the Edge runtime, but it means two copies of the bot to keep in step, and the balance tests would have to be rewritten in pgTAP. Not chosen.

## Client changes

- **A seam between the arena and whoever runs the rounds.** A `RoundAuthority` interface in `src/game` has `start()` and `throw(n, pick)`, both returning promises. It has two implementations:
  - `LocalAuthority` wraps today's engine and bot. It serves guests (D3) and the tests.
  - `ServerAuthority` calls the Edge Function.
  - The spec's `Opponent` interface stays for a future networked player.
- **One new state in `round.ts`: awaiting.** If the pumps finish before the server answers, the fighters hold at the top of the pump and the callout shows "…". If the answer never comes, the arena falls back to a reconnecting state (see failures below). Health and the score always come from the server's answer.
- **The Content-Security-Policy** gains the project's `https://<ref>.supabase.co` in `connect-src`, and nothing else.
- **A build test** fails if the bundle contains anything but the public anon key. It checks the older JWT-style keys for a `service_role` claim and also looks for the newer secret-key format.

## Attacks and how each one is closed

| Attack | Today | With server rounds |
|---|---|---|
| Report a 3–0 that was never played | Possible: the browser reports results | Closed. The server records only what it played, and `record_match` can't be called from the browser. |
| Read the bot's move in devtools | Possible: it sits in a React ref | Closed. The move exists only on the server until the pick arrives. |
| Work out the bot's seed and predict it | Possible: the seed is in memory | Closed. There is no seed: the server draws from a cryptographic RNG. |
| Send a throw for someone else's match | n/a | Closed. The function checks the signed-in user against the match's owner, and the match id is a random UUID. |
| Retry a throw to get a better result | n/a | Closed. Throw *n* is accepted once. A retry with the same pick gets the same answer back, so a dropped response is safe. A retry with a different pick is refused. |
| Quit when losing to protect a streak | Possible, though nothing is recorded yet | Closed (D2): an unfinished match counts as a forfeit. |
| Script thousands of matches to grind unlocks | Unlimited | Limited (D5). One live match per account, plus a minimum gap between throws that the real client never hits, holds a script to roughly human pace. It still only wins about half its matches. |
| Pick an easy opponent or tier | The browser chooses | Closed. The server chooses both. |
| Play perfectly by knowing the algorithm (milestone 2 R7) | 59–67% wins against Veteran and Master | Unchanged and still accepted. This is reading the bot, not cheating. |

## Failures and slow connections

- **Slow answer.** The fighters hold at the top of the pump, as above. Typical Edge Function latency is well under the 1.26 s of pumps. A cold start can take longer, and the hold covers it.
- **Dropped answer.** The browser retries the same throw, up to three times over about 5 seconds. The same pick gets the same answer, so a retry is safe.
- **Lost connection or a reloaded tab.** A `resume` call returns the live match's state, and the arena picks up at the next throw. The match stays resumable for 15 minutes after the last throw.
- **Server unreachable at the start.** The player is offered an unranked match on the local engine, clearly labelled "Unranked: not saved" (D3).

## Testing

- **Unit (Vitest).** The existing tests already cover the shared game code. New tests cover:
  - the throw-number checks, the same-pick replay and the different-pick refusal;
  - commitments that verify, and one that fails if a move is swapped;
  - the forfeit rule;
  - the awaiting state in `round.ts`.
- **Database.** These run against a local Supabase stack (`supabase start`) in CI. Each one proves that a signed-in user can't:
  - read `live_matches`;
  - insert or update `matches`, `unlocks` or `stats`;
  - call `record_match` or `apply_throw`;
  - send a throw for another account's match.

  This is milestone 7's own check: "unlock state cannot be altered from the browser console".
- **End to end (Playwright).** The current tests run again against the local stack. A new test fails the network mid-match and expects the arena to resume. Another scans every response before a throw and fails if any of them carries the bot's move, its nonce or a seed.

## Order of work in milestone 7

1. Migrations: the spec's tables, `live_matches`, RLS with no client write policies, `record_match`, `apply_throw`, and the unlock rules seeded from the fighter records, with a test that the two agree.
2. Auth, sign-up and the starter pick, as the spec describes.
3. `src/game` imports gain `.ts`. Add the `RoundAuthority` seam, with `LocalAuthority` behind the arena. No change in behaviour, and the existing tests prove it.
4. The `play` Edge Function: `start`, `throw` and `resume`, with commitments and the rate limits.
5. `ServerAuthority`, the awaiting state, retries and resume in the arena.
6. The CSP and bundle-key checks, the database tests and the end-to-end tests in CI.
7. A red-team pass on the finished flow, written up as the milestone 7 review.

Nothing in milestones 4 to 6 needs to change for this. Specials and finishers react to round results, whichever side produced them.

## Spec changes this implies

- **`record_match()`** is called by the server at the end of a match, not by the browser. It still validates the result and works out `perfect` itself, as the spec says.
- **`finisher_landed`** is derived on the server as "won 3–0 with full health", because the finisher always fires on a perfect win. Skipping the animation doesn't change it.
- **The pick timer** stays in the browser. Running out the clock can't help a cheater, because the bot's move is still hidden.

## Decisions

All five recommendations were accepted on Dec 14, 2026.

| # | Question | Decision |
|---|---|---|
| D1 | Where does the server logic run? | **An Edge Function that reuses `src/game`**, with one Postgres function for the writes. The alternative is porting the bot to PL/pgSQL. |
| D2 | What happens to a match the player leaves unfinished? | **It counts as a loss** when they start another match, or after 15 minutes idle. Resume covers genuine disconnects. Without this, quitting when behind protects a win streak. |
| D3 | What do guests play? | **The local engine, with nothing saved and no results carried over on sign-up**, as the spec says. The same local engine runs the "Unranked" fallback when the server is down. The alternative is anonymous Supabase accounts whose matches carry over, which then need sign-up abuse limits. |
| D4 | Send commitments so players can verify the bot didn't cheat? | **Yes.** About twenty lines on each side, and it makes the fairness rule checkable. |
| D5 | Rate limits? | **One live match per account and at least 1.5 s between throws.** The real client can't throw faster than about once every 4 s. Together these hold a script to human pace, so a per-hour cap would add little. |
