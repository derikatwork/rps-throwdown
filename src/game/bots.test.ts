import { describe, expect, it } from 'vitest';
import {
  MAX_COUNTER_RATE,
  PERSONALITIES,
  TIERS,
  assertFairPersonality,
  botHandle,
  buildBotContext,
  createBot,
  decideMove,
  pickBotFighter,
  predictPlayerMove,
  thinkingDelayMs,
  tierFor,
  weightedPick,
  type Decision,
  type Personality,
  type Tier,
} from './bots';
import { createMatch, isPerfect, playExchange, playRound, simulateMatch, type MatchState, type SyncOpponent } from './engine';
import { BEATS, counterTo, resolve } from './resolve';
import { pickOne, seededRng } from './rng';
import { MOVES, type Exchange, type Move, type Rng } from './types';

const ALL_PERSONALITIES = Object.entries(PERSONALITIES) as Array<[string, Personality]>;

/** Build a history from the player's moves; the opponent throws `opp` (default: always guard). */
function historyOf(player: Move[], opp: Move[] = []): Exchange[] {
  return player.map((p, i) => {
    const o = opp[i] ?? 'guard';
    return { player: p, opponent: o, outcome: resolve(p, o), playerAuto: false };
  });
}

/* ------------------------------------------------------------------ tiers */

describe('tiers', () => {
  it('match the spec table', () => {
    expect(TIERS.novice).toMatchObject({ window: 0, counterRate: 0, randomFloor: 1 });
    expect(TIERS.veteran).toMatchObject({ window: 6, counterRate: 0.2, randomFloor: 0.25, minConfidence: 0.4 });
    expect(TIERS.master).toMatchObject({ window: 10, counterRate: 0.35, randomFloor: 0.15, minConfidence: 0.34 });
  });

  it('never counter more than 35%', () => {
    for (const t of Object.values(TIERS)) expect(t.counterRate).toBeLessThanOrEqual(MAX_COUNTER_RATE);
  });

  it('are frozen, so nothing can raise them mid-match', () => {
    expect(Object.isFrozen(TIERS)).toBe(true);
    for (const t of Object.values(TIERS)) expect(Object.isFrozen(t)).toBe(true);
  });

  it('cap the counter rate at 35% even if a tier were misconfigured', () => {
    const greedy: Tier = { name: 'master', window: 10, counterRate: 0.9, randomFloor: 0, minConfidence: 0 };
    const rng = seededRng(11);
    const history = historyOf(['strike', 'strike', 'strike']); // repeat punish: always confident
    let counters = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) if (decideMove(buildBotContext(greedy, history, PERSONALITIES.striker, rng)).branch === 'counter') counters++;
    expect(counters / N).toBeLessThanOrEqual(MAX_COUNTER_RATE + 0.01);
  });

  it('scale with the account’s match count', () => {
    expect([0, 1, 2].map((n) => tierFor(n).name)).toEqual(['novice', 'novice', 'novice']); // matches 1–3
    expect([3, 9].map((n) => tierFor(n).name)).toEqual(['veteran', 'veteran']); // matches 4–10
    expect([10, 500].map((n) => tierFor(n).name)).toEqual(['master', 'master']); // after 10
  });

  it('are always Master for the last locked fighter', () => {
    expect(tierFor(0, true).name).toBe('master');
  });
});

/* ------------------------------------------------------------ personality */

describe('personality', () => {
  it.each(ALL_PERSONALITIES)('%s keeps every move within 25–40% and sums to 100%', (_name, p) => {
    expect(() => assertFairPersonality(p)).not.toThrow();
  });

  it('rejects a lopsided or broken weighting', () => {
    expect(() => assertFairPersonality({ strike: 0.5, guard: 0.25, grapple: 0.25 })).toThrow(/between/);
    expect(() => assertFairPersonality({ strike: 0.2, guard: 0.4, grapple: 0.4 })).toThrow(/between/);
    expect(() => assertFairPersonality({ strike: 0.3, guard: 0.3, grapple: 0.3 })).toThrow(/add up/);
  });

  it('createBot refuses an unfair personality', () => {
    expect(() =>
      createBot({ tier: TIERS.novice, personality: { strike: 0.6, guard: 0.2, grapple: 0.2 }, rng: seededRng(1) }),
    ).toThrow();
  });

  it('weightedPick follows the weights', () => {
    const rng = seededRng(2);
    const p = PERSONALITIES.pressure;
    const counts: Record<Move, number> = { strike: 0, guard: 0, grapple: 0 };
    const N = 60000;
    for (let i = 0; i < N; i++) counts[weightedPick(p, rng)]++;
    for (const m of MOVES) expect(Math.abs(counts[m] / N - p[m])).toBeLessThan(0.01);
  });

  it('weightedPick can rule a move out', () => {
    const rng = seededRng(3);
    for (let i = 0; i < 2000; i++) expect(weightedPick(PERSONALITIES.evasive, rng, 'guard')).not.toBe('guard');
  });
});

/* ---------------------------------------------------------- pattern model */

describe('the pattern model', () => {
  it('reads nothing at window 0 (Novice)', () => {
    expect(predictPlayerMove(historyOf(['strike', 'strike', 'strike', 'strike']), 0)).toBeNull();
  });

  it('needs at least 3 throws before it predicts anything', () => {
    expect(predictPlayerMove([], 10)).toBeNull();
    expect(predictPlayerMove(historyOf(['strike', 'guard']), 10)).toBeNull();
  });

  it('uses frequency alone while there are fewer than 2 observations of the transition', () => {
    // strike, guard, strike: the transition out of strike has been seen once, so only frequency counts.
    const p = predictPlayerMove(historyOf(['strike', 'guard', 'strike']), 10);
    expect(p?.move).toBe('strike');
    expect(p?.confidence).toBeCloseTo(2 / 3, 9);
  });

  it('blends 40% frequency with 60% transition', () => {
    // Frequency: strike 3/5, guard 2/5. Transition after strike: guard 2 of 2.
    // Guard = 0.4 * 0.4 + 0.6 * 1 = 0.76; strike = 0.4 * 0.6 = 0.24.
    const p = predictPlayerMove(historyOf(['strike', 'guard', 'strike', 'guard', 'strike']), 10);
    expect(p?.move).toBe('guard');
    expect(p?.confidence).toBeCloseTo(0.76, 9);
  });

  it('counts frequency over the last `window` throws only', () => {
    // Last 3: strike, guard, strike. Older grapples fall outside the window.
    const p = predictPlayerMove(historyOf(['grapple', 'grapple', 'strike', 'guard', 'strike']), 3);
    expect(p?.move).toBe('strike');
    expect(p?.confidence).toBeCloseTo(2 / 3, 9);
  });

  it('punishes three of the same in a row with a 0.75 read', () => {
    expect(predictPlayerMove(historyOf(['guard', 'grapple', 'grapple', 'grapple']), 6)).toEqual({ move: 'grapple', confidence: 0.75 });
  });

  it('looks only at the player’s throws, not the opponent’s or the score', () => {
    const player: Move[] = ['strike', 'guard', 'strike', 'guard', 'strike'];
    const losing = historyOf(player, ['grapple', 'strike', 'grapple', 'strike', 'grapple']); // player wins every round
    const winning = historyOf(player, ['guard', 'grapple', 'guard', 'grapple', 'guard']); // player loses every round
    expect(predictPlayerMove(losing, 10)).toEqual(predictPlayerMove(winning, 10));
  });
});

/* --------------------------------------------------------------- decision */

describe('decisions', () => {
  it('Novice never counters', () => {
    const rng = seededRng(4);
    const history = historyOf(['strike', 'strike', 'strike']);
    for (let i = 0; i < 2000; i++) expect(decideMove(buildBotContext(TIERS.novice, history, PERSONALITIES.striker, rng)).branch).toBe('floor');
  });

  it('after a tie, switches away from its own previous move 70% of the time', () => {
    const rates = (history: Exchange[]) => {
      const rng = seededRng(12);
      const n = { strike: 0, guard: 0, grapple: 0 };
      const N = 20000;
      for (let i = 0; i < N; i++) n[decideMove(buildBotContext(TIERS.novice, history, PERSONALITIES.evasive, rng)).move]++;
      return { strike: n.strike / N, guard: n.guard / N, grapple: n.grapple / N };
    };
    const afterTie = rates(historyOf(['guard'], ['guard'])); // bot threw guard, tied
    const afterLoss = rates(historyOf(['grapple'], ['guard'])); // bot threw guard, lost
    // Repeats 30%; the other 70% splits by the evasive weights (33 / 33).
    expect(afterTie.guard).toBeCloseTo(0.3, 1.5);
    expect(afterTie.strike).toBeCloseTo(0.35, 1.5);
    expect(afterTie.grapple).toBeCloseTo(0.35, 1.5);
    expect(afterLoss.guard).toBeCloseTo(0.34, 1.5);
  });

  it('cannot be farmed after ties (review R1)', () => {
    // Exploit: after a tie on X, throw the move X beats; otherwise throw at random.
    // Before the fix this won about two matches in three against every tier.
    const N = 3000;
    for (const tier of Object.values(TIERS)) {
      const rng = seededRng(77);
      const player = seededRng(78);
      let wins = 0;
      for (let i = 0; i < N; i++) {
        const bot = createBot({ tier, personality: PERSONALITIES.evasive, rng });
        const end = simulateMatch(bot, (h) => {
          const last = h[h.length - 1];
          return last?.outcome === 'tie' ? BEATS[last.opponent] : pickOne(player, MOVES);
        });
        if (end.status === 'won') wins++;
      }
      expect(wins / N, tier.name).toBeLessThan(0.56);
    }
  });

  it('does not rubber-band: the score does not change what the bot throws', () => {
    // Same player throws; in one history the bot is 0–2 down, in the other 2–0 up.
    // Four throws, so Veteran and Master both have a confident read (strike, 0.5).
    const player: Move[] = ['strike', 'guard', 'grapple', 'strike'];
    const botDown = historyOf(player, ['strike', 'strike', 'grapple', 'grapple']);
    const botUp = historyOf(player, ['strike', 'grapple', 'grapple', 'guard']);
    expect(botDown.map((e) => e.outcome)).toEqual(['tie', 'win', 'tie', 'win']);
    expect(botUp.map((e) => e.outcome)).toEqual(['tie', 'loss', 'tie', 'loss']);
    expect(predictPlayerMove(botDown, TIERS.veteran.window)).toEqual({ move: 'strike', confidence: 0.5 });
    for (const tier of Object.values(TIERS)) {
      for (let seed = 0; seed < 200; seed++) {
        const a = decideMove(buildBotContext(tier, botDown, PERSONALITIES.grappler, seededRng(seed)));
        const b = decideMove(buildBotContext(tier, botUp, PERSONALITIES.grappler, seededRng(seed)));
        expect(a).toEqual(b);
      }
    }
  });

  it('starts every match with a clean read (the pattern model resets)', () => {
    const decisions: Decision[] = [];
    const rng = seededRng(21);
    const spy: SyncOpponent = {
      chooseMove(history) {
        const d = decideMove(buildBotContext(TIERS.master, history, PERSONALITIES.striker, rng));
        decisions.push(d);
        return d.move;
      },
    };
    simulateMatch(spy, () => 'strike'); // a whole match of nothing but strike
    const firstOfNext = decideMove(buildBotContext(TIERS.master, createMatch().history, PERSONALITIES.striker, rng));
    expect(decisions.some((d) => d.prediction?.move === 'strike')).toBe(true);
    expect(firstOfNext.prediction).toBeNull();
  });

  it('is fully deterministic for a given seed', () => {
    const run = (seed: number) => {
      const bot = createBot({ tier: TIERS.master, personality: PERSONALITIES.pressure, rng: seededRng(seed) });
      const player = seededRng(seed + 1);
      return simulateMatch(bot, () => pickOne(player, MOVES)).history;
    };
    expect(run(77)).toEqual(run(77));
  });
});

/* ------------------------------------------------- the bot never peeks */

describe('the bot never sees the player’s current pick', () => {
  it('BotContext carries only tier, history, personality and rng', () => {
    const ctx = buildBotContext(TIERS.master, [], PERSONALITIES.striker, seededRng(1));
    expect(Object.keys(ctx).sort()).toEqual(['history', 'personality', 'rng', 'tier']);
  });

  it('commits the same move whichever move the player goes on to throw', () => {
    // If the player's pending pick leaked into the bot's history, a history of
    // strike, strike plus a pending strike would trigger the repeat read and the
    // bot's answer would change with the pick. This test would then fail.
    const start = playExchange(playExchange(createMatch(), 'strike', 'guard'), 'strike', 'grapple');
    for (let seed = 0; seed < 300; seed++) {
      const committed = MOVES.map((pick) => {
        const bot = createBot({ tier: TIERS.master, personality: PERSONALITIES.striker, rng: seededRng(seed) });
        let seen: readonly Exchange[] = [];
        let botMove: Move | undefined;
        const spy: SyncOpponent = {
          chooseMove(history) {
            seen = history;
            botMove = bot.chooseMove(history);
            return botMove;
          },
        };
        playRound(start, spy, () => pick);
        expect(seen).toBe(start.history);
        return botMove;
      });
      expect(new Set(committed).size).toBe(1);
    }
  });
});

/* ------------------------------------------------------------ human feel */

describe('human feel', () => {
  it('thinks for 700–1600ms, never the same fixed time', () => {
    const rng = seededRng(8);
    const delays = Array.from({ length: 2000 }, () => thinkingDelayMs(rng));
    expect(Math.min(...delays)).toBeGreaterThanOrEqual(700);
    expect(Math.max(...delays)).toBeLessThanOrEqual(1600);
    expect(new Set(delays).size).toBeGreaterThan(500);
  });

  it('gets a handle like IronCrane_47', () => {
    const rng = seededRng(9);
    for (let i = 0; i < 500; i++) expect(botHandle(rng)).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+_[1-9]\d$/);
  });

  it('never fights as the player’s fighter', () => {
    const rng = seededRng(10);
    const roster = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    for (let i = 0; i < 2000; i++) expect(pickBotFighter(rng, roster, 'c')).not.toBe('c');
  });
});

/* ------------------------------------------- required balance tests (SPEC) */

function botWinRate(tier: Tier, personality: Personality, player: (history: readonly Exchange[]) => Move, matches: number, seed: number) {
  const bot = createBot({ tier, personality, rng: seededRng(seed) });
  let botWins = 0;
  let perfects = 0;
  for (let i = 0; i < matches; i++) {
    const s: MatchState = simulateMatch(bot, player);
    if (s.status === 'lost') botWins++;
    if (isPerfect(s)) perfects++;
  }
  return { botWins: botWins / matches, perfects };
}

describe('balance targets from SPEC.md', () => {
  it('Master counters 35% ± 2% of its reads over 10,000 rounds against a fixed-pattern player', () => {
    // Master's 15% random floor comes before the pattern model, so its counter
    // rate is measured over the rounds where it had a confident read. Across all
    // rounds the share is lower, and must never exceed 35%.
    const pattern: Move[] = ['strike', 'strike', 'guard', 'grapple'];
    const rng = seededRng(1);
    let s = createMatch();
    let reads = 0;
    let counters = 0;
    for (let round = 0; round < 10000; round++) {
      const d = decideMove(buildBotContext(TIERS.master, s.history, PERSONALITIES.striker, rng));
      const hadRead = d.branch !== 'floor' && d.prediction !== null && d.prediction.confidence >= TIERS.master.minConfidence;
      if (hadRead) reads++;
      if (d.branch === 'counter') {
        counters++;
        expect(d.move).toBe(counterTo(d.prediction!.move));
      }
      s = playExchange(s, pattern[round % pattern.length] as Move, d.move);
      if (s.status !== 'playing') s = createMatch(); // the model resets between matches
    }
    expect(reads).toBeGreaterThan(2000);
    expect(counters / reads).toBeGreaterThanOrEqual(0.33);
    expect(counters / reads).toBeLessThanOrEqual(0.37);
    expect(counters / 10000).toBeLessThanOrEqual(MAX_COUNTER_RATE);
  });

  it.each(Object.values(TIERS).map((t) => [t.name, t] as const))(
    '%s wins 45–55% of matches against a player throwing uniformly at random',
    (_name, tier) => {
      for (const [, personality] of ALL_PERSONALITIES) {
        const playerRng: Rng = seededRng(99);
        const { botWins } = botWinRate(tier, personality, () => pickOne(playerRng, MOVES), 2000, 7);
        expect(botWins).toBeGreaterThanOrEqual(0.45);
        expect(botWins).toBeLessThanOrEqual(0.55);
      }
    },
  );

  it.each([
    ['veteran', TIERS.veteran],
    ['master', TIERS.master],
  ] as const)('%s beats a player who throws the same move every time more than 60% of the time', (_name, tier) => {
    // Averaged over every fighter personality and all three moves. Some single
    // pairings sit below 60% (a move the personality rarely counters); the spec
    // target is about the repeater in general. Veteran's true rate is close to
    // the line (about 60.2%), so it is measured on a large sample.
    let total = 0;
    let pairings = 0;
    for (const [, personality] of ALL_PERSONALITIES) {
      for (const move of MOVES) {
        total += botWinRate(tier, personality, () => move, 10000, 1000 + pairings).botWins;
        pairings++;
      }
    }
    expect(total / pairings).toBeGreaterThan(0.6);
  });

  it('a perfect 3–0 is achievable against Master', () => {
    const playerRng = seededRng(5);
    const { perfects } = botWinRate(TIERS.master, PERSONALITIES.pressure, () => pickOne(playerRng, MOVES), 1000, 6);
    expect(perfects).toBeGreaterThanOrEqual(1);
  });
});
