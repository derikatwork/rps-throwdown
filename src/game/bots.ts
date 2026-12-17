// CPU opponent: a randomness floor, a pattern model and a per-fighter personality
// bias, all in one pure function. No React, no DOM; deterministic for a given seed.
import type { SyncOpponent } from './engine.ts';
import { counterTo } from './resolve.ts';
import { pickOne, randomInt } from './rng.ts';
import { MOVES, type Exchange, type Move, type Rng } from './types.ts';

/* ------------------------------------------------------------------ tiers */

export type TierName = 'novice' | 'veteran' | 'master';

export type Tier = Readonly<{
  name: TierName;
  /** How many of the player's recent throws the frequency signal looks at. */
  window: number;
  /** Chance of countering a confident prediction. */
  counterRate: number;
  /** Chance of skipping the pattern model and throwing on personality alone. */
  randomFloor: number;
  /** Predictions below this confidence are ignored. */
  minConfidence: number;
}>;

/** Hard fairness limit: no tier may counter more often than this, under any condition. */
export const MAX_COUNTER_RATE = 0.35;

export const TIERS: Readonly<Record<TierName, Tier>> = Object.freeze({
  // Novice never reaches the pattern model (100% random floor), so its confidence bar is moot.
  novice: Object.freeze({ name: 'novice', window: 0, counterRate: 0, randomFloor: 1, minConfidence: Infinity }),
  veteran: Object.freeze({ name: 'veteran', window: 6, counterRate: 0.2, randomFloor: 0.25, minConfidence: 0.4 }),
  master: Object.freeze({ name: 'master', window: 10, counterRate: 0.35, randomFloor: 0.15, minConfidence: 0.34 }),
});

/**
 * Novice for an account's first 3 matches, Veteran for matches 4–10, Master
 * after that. Always Master when the opponent is the last fighter the player
 * has left to unlock. Depends only on the account's history, never on the score.
 */
export function tierFor(completedMatches: number, opponentIsLastLocked = false): Tier {
  if (opponentIsLastLocked) return TIERS.master;
  if (completedMatches < 3) return TIERS.novice;
  if (completedMatches < 10) return TIERS.veteran;
  return TIERS.master;
}

/* ------------------------------------------------------------ personality */

/** How likely a bot is to throw each move when it isn't countering. */
export type Personality = Readonly<Record<Move, number>>;

export const PERSONALITY_MIN = 0.25;
export const PERSONALITY_MAX = 0.4;

/** Move weightings by fighting style, from the personality table in SPEC.md. */
export const PERSONALITIES = Object.freeze({
  striker: Object.freeze({ strike: 0.4, guard: 0.3, grapple: 0.3 }),
  structure: Object.freeze({ strike: 0.3, guard: 0.4, grapple: 0.3 }),
  grappler: Object.freeze({ strike: 0.3, guard: 0.3, grapple: 0.4 }),
  evasive: Object.freeze({ strike: 0.33, guard: 0.34, grapple: 0.33 }),
  pressure: Object.freeze({ strike: 0.4, guard: 0.25, grapple: 0.35 }),
} satisfies Record<string, Personality>);

/** A fighting style's name, as a fighter record stores it. */
export type PersonalityStyle = keyof typeof PERSONALITIES;

/** Throws unless every weight is 25–40% and they add up to 100%. */
export function assertFairPersonality(p: Personality): void {
  let total = 0;
  for (const m of MOVES) {
    const w = p[m];
    if (!(w >= PERSONALITY_MIN - 1e-9 && w <= PERSONALITY_MAX + 1e-9)) {
      throw new Error(`Personality weight for ${m} is ${w}; it must be between ${PERSONALITY_MIN} and ${PERSONALITY_MAX}`);
    }
    total += w;
  }
  if (Math.abs(total - 1) > 1e-6) throw new Error(`Personality weights add up to ${total}, not 1`);
}

/** Pick a move by personality weight, optionally ruling one move out. */
export function weightedPick(personality: Personality, rng: Rng, avoid?: Move): Move {
  const options = MOVES.filter((m) => m !== avoid);
  const total = options.reduce((sum, m) => sum + personality[m], 0);
  let r = rng() * total;
  for (const m of options) {
    r -= personality[m];
    if (r < 0) return m;
  }
  return options[options.length - 1] as Move;
}

/* ---------------------------------------------------------- pattern model */

export type Prediction = Readonly<{ move: Move; confidence: number }>;

export const FREQUENCY_MIN_SAMPLES = 3;
export const TRANSITION_MIN_OBSERVATIONS = 2;
export const FREQUENCY_WEIGHT = 0.4;
export const TRANSITION_WEIGHT = 0.6;
export const REPEAT_RUN = 3;
export const REPEAT_CONFIDENCE = 0.75;

type Distribution = Record<Move, number>;

/** Share of each move among the player's last `window` throws, once there are at least 3. */
function frequencySignal(moves: readonly Move[], window: number): Distribution | null {
  const recent = moves.slice(-window);
  if (recent.length < FREQUENCY_MIN_SAMPLES) return null;
  const dist: Distribution = { strike: 0, guard: 0, grapple: 0 };
  for (const m of recent) dist[m] += 1 / recent.length;
  return dist;
}

/** Order-1 Markov: what the player threw after their current last throw, earlier this match. */
function transitionSignal(moves: readonly Move[]): Distribution | null {
  const last = moves[moves.length - 1];
  if (last === undefined) return null;
  const counts: Distribution = { strike: 0, guard: 0, grapple: 0 };
  let seen = 0;
  for (let i = 0; i < moves.length - 1; i++) {
    if (moves[i] === last) {
      counts[moves[i + 1] as Move] += 1;
      seen += 1;
    }
  }
  if (seen < TRANSITION_MIN_OBSERVATIONS) return null;
  for (const m of MOVES) counts[m] /= seen;
  return counts;
}

/**
 * What is the player most likely to throw next? Looks only at the player's
 * throws in the current match. Returns null when there isn't enough to go on.
 */
export function predictPlayerMove(history: readonly Exchange[], window: number): Prediction | null {
  if (window <= 0) return null;
  const moves = history.map((e) => e.player);
  const last = moves[moves.length - 1];

  // Repeat punish: three of the same in a row overrides both signals.
  if (last !== undefined && moves.length >= REPEAT_RUN && moves.slice(-REPEAT_RUN).every((m) => m === last)) {
    return Object.freeze({ move: last, confidence: REPEAT_CONFIDENCE });
  }

  const freq = frequencySignal(moves, window);
  const trans = transitionSignal(moves);
  let blend: Distribution | null;
  if (freq && trans) {
    blend = { strike: 0, guard: 0, grapple: 0 };
    for (const m of MOVES) blend[m] = FREQUENCY_WEIGHT * freq[m] + TRANSITION_WEIGHT * trans[m];
  } else {
    blend = freq ?? trans; // with only one signal available, use it alone
  }
  if (!blend) return null;

  // Highest probability wins; a tie goes to whichever of the tied moves the player threw most recently.
  const top = Math.max(...MOVES.map((m) => blend[m]));
  const tied = MOVES.filter((m) => Math.abs(blend[m] - top) < 1e-9);
  const move = [...moves].reverse().find((m) => tied.includes(m)) ?? (tied[0] as Move);
  return Object.freeze({ move, confidence: top });
}

/* --------------------------------------------------------------- decision */

/**
 * Everything the bot is allowed to see. Deliberately excludes the player's
 * current pick and the score: the bot reads only completed throws.
 */
export type BotContext = Readonly<{
  tier: Tier;
  history: readonly Exchange[];
  personality: Personality;
  rng: Rng;
}>;

export function buildBotContext(tier: Tier, history: readonly Exchange[], personality: Personality, rng: Rng): BotContext {
  return Object.freeze({ tier, history, personality, rng });
}

export type Decision = Readonly<{
  move: Move;
  /** Which layer chose the move: the random floor, a counter, or a personality pick. */
  branch: 'floor' | 'counter' | 'personality';
  prediction: Prediction | null;
}>;

/**
 * After a tie, how often the bot switches away from its own previous move. The rest of the
 * time it throws the same move again, so it repeats 30% of the time after a tie, which is
 * what SPEC.md's "avoids repeating its own previous move 70% of the time" says.
 *
 * Switching any more often makes ties easy to exploit: when the bot repeated only 10% of the
 * time, "after a tie on X, throw the move X beats" won two matches in three against every
 * tier (docs/reviews/milestone-2.md, R1).
 */
export const TIE_SWITCH_RATE = 0.7;

/**
 * The bot's own pick when it isn't countering: weighted by personality, except straight
 * after a tie, when it switches (by personality, between the other two moves) or repeats.
 */
function ownPick(personality: Personality, rng: Rng, afterTie: { on: Move; switches: boolean } | null): Move {
  if (!afterTie) return weightedPick(personality, rng);
  return afterTie.switches ? weightedPick(personality, rng, afterTie.on) : afterTie.on;
}

/** The full decision, including which layer made it. `chooseMove` returns just the move. */
export function decideMove(ctx: BotContext): Decision {
  const { tier, history, personality, rng } = ctx;

  // Human feel: after a tie, people usually switch. This applies to the bot's own
  // picks; a deliberate counter is left alone.
  const last = history[history.length - 1];
  const afterTie = last && last.outcome === 'tie' ? { on: last.opponent, switches: rng() < TIE_SWITCH_RATE } : null;

  // 1. Randomness floor: always some chance of an unreadable throw.
  if (rng() < tier.randomFloor) {
    return Object.freeze({ move: ownPick(personality, rng, afterTie), branch: 'floor', prediction: null });
  }

  // 2. Pattern model.
  const prediction = predictPlayerMove(history, tier.window);

  // 3. Counter only some of the time, and never more than the fairness cap.
  const counterRate = Math.min(tier.counterRate, MAX_COUNTER_RATE);
  if (prediction && prediction.confidence >= tier.minConfidence && rng() < counterRate) {
    return Object.freeze({ move: counterTo(prediction.move), branch: 'counter', prediction });
  }

  return Object.freeze({ move: ownPick(personality, rng, afterTie), branch: 'personality', prediction });
}

export function chooseMove(ctx: BotContext): Move {
  return decideMove(ctx).move;
}

/* ------------------------------------------------------------- bot player */

export const THINKING_MIN_MS = 700;
export const THINKING_MAX_MS = 1600;

/** How long the bot "thinks" each round: random 700–1600ms, never instant, never fixed. */
export function thinkingDelayMs(rng: Rng): number {
  return randomInt(rng, THINKING_MIN_MS, THINKING_MAX_MS);
}

export type BotOpponent = SyncOpponent &
  Readonly<{
    tier: Tier;
    personality: Personality;
    thinkingDelayMs(): number;
  }>;

/**
 * A CPU opponent. It keeps no memory of its own: each decision is made from the
 * history it is handed, so the pattern model starts fresh with every match.
 */
export function createBot(options: { tier: Tier; personality: Personality; rng: Rng }): BotOpponent {
  const { tier, personality, rng } = options;
  assertFairPersonality(personality);
  return Object.freeze({
    tier,
    personality,
    chooseMove: (history: readonly Exchange[]) => chooseMove(buildBotContext(tier, history, personality, rng)),
    thinkingDelayMs: () => thinkingDelayMs(rng),
  });
}

/* ------------------------------------------------------- handle & fighter */

const ADJECTIVES = Object.freeze([
  'Swift', 'Iron', 'Neon', 'Ghost', 'Turbo', 'Crimson', 'Lucky', 'Grim',
  'Astro', 'Wild', 'Chrome', 'Silent', 'Feral', 'Cosmic', 'Rusty', 'Vivid',
]);
const NOUNS = Object.freeze([
  'Fox', 'Panda', 'Comet', 'Hydra', 'Falcon', 'Moth', 'Tiger', 'Rocket',
  'Wolf', 'Squid', 'Raven', 'Yeti', 'Otter', 'Viper', 'Crane', 'Bison',
]);

/** A bot handle in the form AdjectiveNoun_NN, e.g. IronCrane_47. */
export function botHandle(rng: Rng): string {
  return `${pickOne(rng, ADJECTIVES)}${pickOne(rng, NOUNS)}_${randomInt(rng, 10, 99)}`;
}

/** A fighter for the bot that is never the one the player picked. */
export function pickBotFighter(rng: Rng, rosterIds: readonly string[], playerFighterId: string): string {
  const pool = rosterIds.filter((id) => id !== playerFighterId);
  return pickOne(rng, pool);
}
