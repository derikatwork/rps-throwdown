// What specials and finishers share: the sprite-pixel effect space both are drawn in,
// the two fighters' geometry measured from their sprites, reels of pixel-art frames, a
// few drawing helpers, and placing an effect over the fighters on screen.
//
// Effect space is sprite pixels with the winner's sprite at the origin, facing +x, and
// the loser's box `gap` pixels further on, facing back. A reel is drawn there for a
// winner on the left, and mirrored as a whole for a winner on the right.
import { INK, WHITE } from '../fighters/rig';
import { FIGHTER_SPRITES } from '../pixel/data/fighters';
import { decode, type PixelImage } from '../pixel/format';
import { PixelCanvas, disc, ellipse, line, lerp, mix, polyline, type Pt } from './pixels';

/** A fighter sprite's grid. */
export const SPRITE = Object.freeze({ w: 62, h: 90 });

/** Palette slots: white, the special's colour, and two shades of it. */
export const W = 0;
export const C = 1;
export const S = 2;
export const D = 3;

/** One frame of an effect: its pixels, and when it shows. */
export type FxFrame = Readonly<{ at: number; dur: number; canvas: PixelCanvas }>;

/**
 * Where a fighter's box stands at a moment: x toward the other fighter, y down, in sprite
 * pixels. `sy` squashes the fighter toward their feet (a finisher's fold), `rot` turns
 * them about their middle in quarter turns, toward the other fighter (Ana's cartwheel),
 * and `hidden` takes them off the screen (Mei Lin's shatter).
 */
export type FxMove = Readonly<{ at: number; x: number; y: number; sy?: number; rot?: 0 | 90 | 180 | 270; hidden?: boolean }>;

/* ---------------------------------------------------------------- geometry */

/**
 * Everything a reel needs to know about the two fighters, in effect space: sprite
 * pixels, the winner's sprite at the origin facing +x, the loser's box after it,
 * `gap` pixels on, facing back.
 */
export type FxGeometry = Readonly<{
  gap: number;
  /** The tip of the winner's thrown hand. */
  hand: Pt;
  /** The front of the loser's chest. */
  target: Pt;
  /** The ground line under both fighters' feet. */
  ground: number;
  /** Row by row, where the loser's body starts (Infinity on rows with none). */
  surface: readonly number[];
  /** The loser's box. */
  loserBox: Readonly<{ x0: number; x1: number }>;
  /** The middle of the loser's feet, and the top of their head. */
  feet: number;
  top: number;
}>;

type Measures = Readonly<{ hand: Pt; front: readonly number[]; top: number; feet: readonly [number, number]; ground: number }>;

const measured = new Map<string, Measures>();

function pixelsOf(img: PixelImage): Array<readonly [number, number]> {
  const px = decode(img);
  const out: Array<readonly [number, number]> = [];
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if ((px[y * img.w + x] as number) >= 0) out.push([x + img.x, y + img.y]);
  return out;
}

/** Where a fighter's thrown fist ends and where their body is, from their sprite. */
function measure(id: string): Measures {
  const cached = measured.get(id);
  if (cached) return cached;
  const s = FIGHTER_SPRITES[id];
  if (!s) throw new Error(`No pixel sprites for fighter "${id}": run npm run pixelate`);
  const arm = pixelsOf(s.arm.throw.fist);
  const tipX = Math.max(...arm.map(([x]) => x));
  const tipYs = arm.filter(([x]) => x >= tipX - 3).map(([, y]) => y);
  const body = pixelsOf(s.body[0]);
  const front = Array.from({ length: s.h }, () => -1);
  for (const [x, y] of body) if (x > (front[y] as number)) front[y] = x;
  const feetXs = body.filter(([, y]) => y === s.ground).map(([x]) => x);
  const m: Measures = {
    hand: { x: tipX + 1, y: (Math.min(...tipYs) + Math.max(...tipYs) + 1) / 2 },
    front,
    top: Math.min(...body.map(([, y]) => y)),
    feet: [Math.min(...feetXs), Math.max(...feetXs)],
    ground: s.ground + 1,
  };
  measured.set(id, m);
  return m;
}

/** The chest row every special aims at. */
const CHEST = 36;

export function fxGeometry(winnerId: string, loserId: string, gap: number): FxGeometry {
  const w = measure(winnerId);
  const l = measure(loserId);
  const far = 2 * SPRITE.w + gap;
  // The loser faces back, so their column u covers far-1-u to far-u.
  const surface = l.front.map((f) => (f < 0 ? Infinity : far - 1 - f));
  return {
    gap,
    hand: w.hand,
    target: { x: (surface[CHEST] as number) + 1, y: CHEST + 0.5 },
    ground: l.ground,
    surface,
    loserBox: { x0: SPRITE.w + gap, x1: far },
    feet: far - (l.feet[0] + l.feet[1] + 1) / 2,
    top: l.top,
  };
}

/** Just inside the front of the loser's body at row y. */
export function bodyAt(g: FxGeometry, y: number): number {
  const row = Math.round(y);
  for (let d = 0; d < SPRITE.h; d++) {
    for (const r of [row - d, row + d]) {
      const x = g.surface[r];
      if (x !== undefined && Number.isFinite(x)) return x + 1;
    }
  }
  return g.loserBox.x0 + SPRITE.w / 2;
}

/**
 * Every pixel of a fighter standing at rest, facing right, in sprite pixels: the body and
 * the lead arm down, as the loser stands during a finisher.
 */
export function restingPixels(id: string): ReadonlyArray<readonly [number, number]> {
  const s = FIGHTER_SPRITES[id];
  if (!s) throw new Error(`No pixel sprites for fighter "${id}": run npm run pixelate`);
  const seen = new Set<string>();
  const out: Array<readonly [number, number]> = [];
  for (const [x, y] of [...pixelsOf(s.body[0]), ...pixelsOf(s.arm.rest.fist)]) {
    const key = `${x},${y}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push([x, y]);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ reels */

/** Most frames last 40 ms: 25 a second, a sprite-like cadence. */
export const F = 40;

/** Frames in the order they were drawn; empty frames are dropped. */
export class Reel {
  readonly frames: FxFrame[] = [];
  frame(at: number, dur: number, draw: (cv: PixelCanvas) => void): void {
    const canvas = new PixelCanvas();
    draw(canvas);
    if (canvas.size > 0) this.frames.push({ at, dur, canvas });
  }
}

/** A frame for each step of a travel, given how far along (0 to 1, ending at 1). */
export function travelFrames(reel: Reel, draw: (cv: PixelCanvas, s: number, i: number) => void, frames: number, start = 0): void {
  for (let i = 0; i < frames; i++) reel.frame(start + i * F, F, (cv) => draw(cv, (i + 1) / frames, i));
}

export function canvasOf(draw: (cv: PixelCanvas) => void): PixelCanvas {
  const cv = new PixelCanvas();
  draw(cv);
  return cv;
}

export const between = (a: Pt, b: Pt, s: number): Pt => ({ x: lerp(a.x, b.x, s), y: lerp(a.y, b.y, s) });

/** A bright ball: a shaded rim, the colour, a white core. */
export function ball(cv: PixelCanvas, p: Pt, r: number): void {
  disc(cv, p, r + 1, S);
  disc(cv, p, r, C);
  disc(cv, p, Math.max(1, r * 0.5), W);
}

/** A small twinkle: a plus sign with a white centre. */
export function twinkle(cv: PixelCanvas, p: Pt, arm: number, c = C): void {
  line(cv, { x: p.x - arm, y: p.y }, { x: p.x + arm, y: p.y }, 1, c);
  line(cv, { x: p.x, y: p.y - arm }, { x: p.x, y: p.y + arm }, 1, c);
  cv.set(p.x, p.y, W);
}

/** The angle of b seen from a, in degrees, at or after `after`. */
export function angleFrom(a: Pt, b: Pt, after: number): number {
  let deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  while (deg < after) deg += 360;
  return deg;
}

export type Reeled = Readonly<{ frames: readonly FxFrame[]; still: PixelCanvas; winnerMoves?: readonly FxMove[]; loserMoves?: readonly FxMove[] }>;

/** A short jagged bolt of lightning ending at p. */
export function bolt(cv: PixelCanvas, p: Pt, w: number, c: number): void {
  polyline(
    cv,
    [
      { x: p.x - 2, y: p.y - 17 },
      { x: p.x + 3, y: p.y - 11 },
      { x: p.x - 1, y: p.y - 7 },
      { x: p.x + 2, y: p.y - 3 },
      p,
    ],
    w,
    c,
  );
}

/** A puff of dust, fading as `fade` goes from 0 to 2. */
export function puff(cv: PixelCanvas, x: number, y: number, r: number, fade: number): void {
  const [lit, body, dark] = fade === 0 ? [W, C, S] : fade === 1 ? [C, S, D] : [S, D, D];
  ellipse(cv, x, y, r, r * 0.8, dark);
  ellipse(cv, x, y - 0.6, r - 0.6, r * 0.8 - 0.6, body);
  if (r >= 3) ellipse(cv, x - r / 3, y - r / 3, r / 3, r / 4, lit);
}

/** A palm, face on, fingers up: 10 by 11 pixels. */
export const PALM = [
  '.s.s.s.s..',
  'scscscscs.',
  'scscscscs.',
  'scccccccs.',
  'scwwwwwcs.',
  'scwwwwwcss',
  'scwwwwwccs',
  'sccwwwcccs',
  'scccccccs.',
  '.scccccs..',
  '..sssss...',
];
export const PALM_KEY = Object.freeze({ s: S, c: C, w: W });
export const PALM_FADED = Object.freeze({ s: D, c: S, w: C });

/** The four tones of an effect: white, the fighter's special colour, and two shades of it toward ink. */
export function effectPalette(colour: string): readonly string[] {
  return Object.freeze([WHITE, colour, mix(colour, INK, 0.4), mix(colour, INK, 0.7)]);
}

/* --------------------------------------------------------------- placing */

export type Rect = Readonly<{ left: number; right: number; top: number; height: number }>;

/** Where an effect goes on screen: its origin and scale in the overlay's CSS pixels. */
export type FxPlacement = Readonly<{ x: number; y: number; k: number; dir: 1 | -1; gap: number }>;

/**
 * Place an effect from the boxes of the overlay and the two fighters' sprites, all in
 * CSS pixels. The winner's sprite is 90 sprite pixels tall, which gives the scale; a
 * winner on the right fires leftward, so x runs the other way.
 */
export function placeFx(from: 'left' | 'right', overlay: Rect, winner: Rect, loser: Rect): FxPlacement | null {
  const k = winner.height / SPRITE.h;
  if (!(k > 0) || !Number.isFinite(k)) return null;
  const dir = from === 'left' ? 1 : -1;
  const gap = (dir === 1 ? loser.left - winner.right : winner.left - loser.right) / k;
  return { k, dir, gap, x: (dir === 1 ? winner.left : winner.right) - overlay.left, y: winner.top - overlay.top };
}

/** A point in effect space, in the overlay's CSS pixels. */
export function toOverlay(p: FxPlacement, pt: Pt): Pt {
  return { x: p.x + p.dir * p.k * pt.x, y: p.y + p.k * pt.y };
}

/** Web Animations keyframes for a fighter's moves: whole-pixel steps, held between. */
export function moveKeyframes(moves: readonly FxMove[], p: FxPlacement): Keyframe[] {
  const total = moves[moves.length - 1]?.at ?? 0;
  return moves.map((m) => ({
    offset: total > 0 ? m.at / total : 0,
    transform: `translate(${p.dir * m.x * p.k}px, ${m.y * p.k}px)${m.rot ? ` rotate(${p.dir * m.rot}deg)` : ''}${m.sy !== undefined ? ` scale(1, ${m.sy})` : ''}`,
    // A squash keeps the feet on the floor: they stand on row 85 of 90. A turn is about the middle.
    transformOrigin: m.rot ? '50% 50%' : `50% ${(100 * (SPRITE.h - 5)) / SPRITE.h}%`,
    // Opacity as well as visibility: a sprite's own frames set visibility: visible,
    // which would show through a hidden box.
    visibility: m.hidden ? 'hidden' : 'visible',
    opacity: m.hidden ? 0 : 1,
    easing: 'steps(1, end)',
  }));
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}
