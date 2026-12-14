// The shared fighter rig. Every fighter is drawn on this canvas, facing right,
// so poses, specials and finishers work on all of them without special cases.
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import type { Fighter, Palette } from '../game/fighter';
import type { Move } from '../game/types';
import './rig.css';

/* ---------------------------------------------------------------- anchors */

export const RIG = Object.freeze({
  width: 150,
  height: 220,
  ground: 210,
  hips: 120,
  shoulders: 82,
  headCentre: 46,
  /** The lead arm rotates around this point. */
  leadShoulder: Object.freeze({ x: 78, y: 82 }),
  /** Where the lead hand attaches when the arm is fully extended (0°). */
  wrist: Object.freeze({ x: 120, y: 83 }),
  /** Lead-arm rotation for each state, in degrees. Pumping swings between rest and pumpHigh. */
  armAngles: Object.freeze({ rest: 48, pumpHigh: 12, throw: 0, win: -46 }),
  /** One pump down-up-down, and how many pumps the 'pump' state plays before settling at rest. */
  pump: Object.freeze({ ms: 420, count: 3 }),
});

/** How long the 'pump' state animates, so callers can time the throw that follows. */
export const PUMP_TOTAL_MS = RIG.pump.ms * RIG.pump.count;

export type ArmState = 'rest' | 'pump' | 'throw' | 'win';
export const ARM_STATES: readonly ArmState[] = Object.freeze(['rest', 'pump', 'throw', 'win'] as const);

/* ------------------------------------------------------------------ tones */

/** Near-black and white are free on every fighter, on top of the four palette colours. */
export const INK = '#14101f';
export const WHITE = '#ffffff';

/** Darken a #rrggbb colour: the one shadow tone allowed per fill. */
export function shade(hex: string, amount = 0.2): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Expected a #rrggbb colour, got ${hex}`);
  const n = parseInt(m[1] as string, 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 0xff) * (1 - amount));
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
}

export type Tones = Readonly<{
  primary: string;
  primaryShade: string;
  secondary: string;
  secondaryShade: string;
  skin: string;
  skinShade: string;
  accent: string;
  accentShade: string;
  white: string;
  ink: string;
}>;

export function tonesFor(p: Palette): Tones {
  return Object.freeze({
    primary: p.primary,
    primaryShade: shade(p.primary),
    secondary: p.secondary,
    secondaryShade: shade(p.secondary),
    skin: p.skin,
    skinShade: shade(p.skin),
    accent: p.accent,
    accentShade: shade(p.accent),
    white: WHITE,
    ink: INK,
  });
}

/** Every colour a fighter may use: its palette, one shadow tone of each, white and near-black. */
export function allowedColours(p: Palette): Set<string> {
  const t = tonesFor(p);
  return new Set(Object.values(t).map((c) => c.toLowerCase()));
}

/* ------------------------------------------------------------------ hands */

export type HandPose = 'fist' | 'palm' | 'fingers';
export const HAND_POSES: readonly HandPose[] = Object.freeze(['fist', 'palm', 'fingers'] as const);

const POSE_FOR_MOVE: Readonly<Record<Move, HandPose>> = Object.freeze({
  strike: 'fist',
  guard: 'palm',
  grapple: 'fingers',
});

export function poseForMove(move: Move): HandPose {
  return POSE_FOR_MOVE[move];
}

type HandColours = Readonly<{ skin: string; skinShade: string }>;

/**
 * The one hand every fighter uses, drawn side-on with the wrist at the origin
 * and the fingers pointing along +x. Only the skin colour changes per fighter.
 */
export function hand(pose: HandPose, c: HandColours): ReactElement {
  const finger = (x1: number, y1: number, x2: number, y2: number, colour: string) => (
    <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke={colour} strokeWidth={5.5} strokeLinecap="round" fill="none" />
  );
  if (pose === 'palm') {
    // Open hand: four fingers fanned a little, thumb up. Alternating tones keep the fingers apart.
    return (
      <g data-pose="palm">
        {finger(10, 6, 22, 11.5, c.skinShade)}
        {finger(12, 2, 26, 4.5, c.skin)}
        {finger(12, -2, 27, -3, c.skinShade)}
        {finger(10, -6, 24, -11, c.skin)}
        {finger(3, -6, 8, -18, c.skinShade)}
        <rect x={-3} y={-9} width={17} height={18} rx={6} fill={c.skin} />
      </g>
    );
  }
  if (pose === 'fingers') {
    return (
      <g data-pose="fingers">
        {finger(10, 1, 26, 7, c.skinShade)}
        {finger(10, -3, 26, -10, c.skin)}
        <rect x={-3} y={-8} width={17} height={16} rx={6} fill={c.skin} />
        <path d="M3 -3 h8" stroke={c.skinShade} strokeWidth={2.5} strokeLinecap="round" />
        <path d="M4 3 h8" stroke={c.skinShade} strokeWidth={2.5} strokeLinecap="round" />
      </g>
    );
  }
  return (
    <g data-pose="fist">
      <rect x={-3} y={-9} width={22} height={18} rx={7.5} fill={c.skin} />
      <path d="M11 -3 h6 M11 3 h6" stroke={c.skinShade} strokeWidth={2.5} strokeLinecap="round" />
      <rect x={1} y={-11} width={13} height={6.5} rx={3.25} fill={c.skinShade} />
    </g>
  );
}

/**
 * A fighter's rear (guard) hand. It is always a fist, drawn by the same hand()
 * as the lead hand, so no fighter file ever draws a hand of its own.
 * (x, y) is the wrist; angle turns the knuckles away from +x, in degrees.
 */
export function offHand(t: Tones, x: number, y: number, angle: number): ReactElement {
  return (
    <g className="off-hand" transform={`translate(${x} ${y}) rotate(${angle})`}>
      {hand('fist', t)}
    </g>
  );
}

/* -------------------------------------------------------------------- rig */

/** A fighter's drawing, split around the lead arm, which the rig owns and rotates. */
export type FighterArt = Readonly<{
  /** Everything except the lead arm, on the 150×220 canvas, facing right. */
  body: (t: Tones) => ReactNode;
  /** The lead arm drawn fully extended (0°) from RIG.leadShoulder to RIG.wrist, without the hand. */
  leadArm: (t: Tones) => ReactNode;
}>;

export type RosterEntry = Readonly<{ fighter: Fighter; art: FighterArt }>;

/** What a silhouetted (locked) fighter is called for assistive tech, instead of its name. */
export const LOCKED_LABEL = 'Locked fighter';

export type FighterRigProps = Readonly<{
  entry: RosterEntry;
  pose?: HandPose;
  state?: ArmState;
  /** Which side of the screen. The right-hand fighter is mirrored to face left. */
  side?: 'left' | 'right';
  /** Draw in solid black, as for locked fighters. A silhouette never announces its name. */
  silhouette?: boolean;
  /** Accessible name. Omit when the fighter is decorative or named nearby. */
  label?: string;
  className?: string;
}>;

/** Renders a fighter. It fills the height of its container and keeps its proportions. */
export function FighterRig({
  entry,
  pose = 'fist',
  state = 'rest',
  side = 'left',
  silhouette = false,
  label,
  className,
}: FighterRigProps) {
  const t = tonesFor(entry.fighter.palette);
  const { wrist } = RIG;
  const classes = ['fig', silhouette ? 'fig--silhouette' : '', className ?? ''].filter(Boolean).join(' ');
  // Locked fighters keep their name hidden from screen readers too (review Q1).
  const name = label && silhouette ? LOCKED_LABEL : label;
  const timing = { '--pump-ms': `${RIG.pump.ms}ms`, '--pump-count': RIG.pump.count } as CSSProperties;
  return (
    <div
      className={classes}
      style={timing}
      data-fighter={entry.fighter.id}
      data-state={state}
      data-side={side}
      data-pose={pose}
    >
      <svg
        className="fig-svg"
        viewBox={`0 0 ${RIG.width} ${RIG.height}`}
        xmlns="http://www.w3.org/2000/svg"
        {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true, focusable: false })}
      >
        <g className="fig-body">
          {entry.art.body(t)}
          <g className="arm">
            {entry.art.leadArm(t)}
            <g className="hand" transform={`translate(${wrist.x} ${wrist.y})`}>
              {hand(pose, t)}
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
