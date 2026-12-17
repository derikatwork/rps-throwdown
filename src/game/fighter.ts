// The typed record every fighter exports, so game code never hardcodes a fighter.
// Pure data: the drawings live in src/fighters, next to each record.
import type { PersonalityStyle } from './bots.ts';

export type SpecialKind = 'shockwave' | 'burst' | 'arc' | 'rapid' | 'slam' | 'ground' | 'lunge';

export type UnlockRule =
  /** One of the three starters. If the player starts with a different one, this unlocks after `winsIfNotChosen` wins. */
  | { kind: 'starter'; winsIfNotChosen: number }
  | { kind: 'totalWins'; n: number }
  | { kind: 'perfectWins'; n: number }
  | { kind: 'winStreak'; n: number }
  | { kind: 'finishersLanded'; n: number }
  | { kind: 'beatAll' };

export type Palette = Readonly<{
  primary: string;
  secondary: string;
  skin: string;
  accent: string;
}>;

export type Fighter = Readonly<{
  id: string;
  name: string;
  /** The name they go by, for where space is short: the HUD on a phone. Part of `name`. */
  shortName: string;
  art: string;
  stageId: string;
  palette: Palette;
  special: Readonly<{ label: string; kind: SpecialKind; color: string }>;
  finisher: Readonly<{ label: string; durationMs: number }>;
  /**
   * Shown to the player ("Win 3 matches in a row"). This browser copy is for display only:
   * unlocks are granted by the server's own copy of the rules, never from this field.
   */
  unlock: UnlockRule;
  /** How the CPU throws when it plays this fighter: a key of PERSONALITIES in bots.ts. */
  personality: PersonalityStyle;
}>;
