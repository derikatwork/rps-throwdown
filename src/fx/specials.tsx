// Specials: the round winner's signature move, fired at the loser (SPEC round step 6).
//
// Each special is a short reel of pixel-art frames drawn in sprite pixels, like the
// fighters, in four tones of the fighter's special colour. A reel is drawn for the
// winner standing on the left facing right, and mirrored as a whole when the winner
// stands on the right: the arena places the two fighters symmetrically, so the same
// reel fires the right way from either side. The reels are pure data, so tests check
// every one of them; <SpecialFx> only places a reel over the two fighters and plays it
// with the Web Animations API, then removes itself when the last frame is done.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { entryById } from '../fighters';
import { INK, WHITE } from '../fighters/rig';
import { FIGHTER_SPRITES } from '../pixel/data/fighters';
import { decode, type PixelImage } from '../pixel/format';
import { PixelCanvas, arc, disc, ellipse, lerp, line, mix, onCircle, polyline, rect, ring, stamp, type Pt } from './pixels';
import './fx.css';

/**
 * When things happen, in ms from the start of the impact phase. The special leaves the
 * winner's hand at 0 and lands at `contact`, when the loser flashes and loses a health
 * segment; the winner raises an arm at `raise`. Every reel is over by `end`, before the
 * arena moves on. With reduced motion, one still picture shows from `contact` for `still`.
 */
export const SPECIAL_TIMING = Object.freeze({ contact: 320, raise: 640, end: 900, still: 560 });

/** A fighter sprite's grid. */
export const SPRITE = Object.freeze({ w: 62, h: 90 });

/** Palette slots: white, the special's colour, and two shades of it. */
const W = 0;
const C = 1;
const S = 2;
const D = 3;

/** One frame of an effect: its pixels, and when it shows. */
export type FxFrame = Readonly<{ at: number; dur: number; canvas: PixelCanvas }>;

/** Where a fighter's box stands at a moment: x toward the other fighter, y down, in sprite pixels. */
export type FxMove = Readonly<{ at: number; x: number; y: number }>;

export type SpecialScript = Readonly<{
  palette: readonly string[];
  frames: readonly FxFrame[];
  /** The picture shown instead of the frames under reduced motion. */
  still: PixelCanvas;
  /** Steps the fighters' boxes take (Dmitri lifts the loser, for one). Start and end at rest. */
  winnerMoves: readonly FxMove[];
  loserMoves: readonly FxMove[];
}>;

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
function bodyAt(g: FxGeometry, y: number): number {
  const row = Math.round(y);
  for (let d = 0; d < SPRITE.h; d++) {
    for (const r of [row - d, row + d]) {
      const x = g.surface[r];
      if (x !== undefined && Number.isFinite(x)) return x + 1;
    }
  }
  return g.loserBox.x0 + SPRITE.w / 2;
}

/* ------------------------------------------------------------------ reels */

/** Most frames last 40 ms: 25 a second, a sprite-like cadence. */
const F = 40;
const CONTACT = SPECIAL_TIMING.contact;
/** Frames from the hand to the hit. */
const TRAVEL = CONTACT / F;

class Reel {
  readonly frames: FxFrame[] = [];
  frame(at: number, dur: number, draw: (cv: PixelCanvas) => void): void {
    const canvas = new PixelCanvas();
    draw(canvas);
    if (canvas.size > 0) this.frames.push({ at, dur, canvas });
  }
}

/** A frame for each step of the travel, given how far along (0 to 1, ending at 1). */
function travel(reel: Reel, draw: (cv: PixelCanvas, s: number, i: number) => void, frames = TRAVEL, start = 0): void {
  for (let i = 0; i < frames; i++) reel.frame(start + i * F, F, (cv) => draw(cv, (i + 1) / frames, i));
}

function canvasOf(draw: (cv: PixelCanvas) => void): PixelCanvas {
  const cv = new PixelCanvas();
  draw(cv);
  return cv;
}

const between = (a: Pt, b: Pt, s: number): Pt => ({ x: lerp(a.x, b.x, s), y: lerp(a.y, b.y, s) });

/** A bright ball: a shaded rim, the colour, a white core. */
function ball(cv: PixelCanvas, p: Pt, r: number): void {
  disc(cv, p, r + 1, S);
  disc(cv, p, r, C);
  disc(cv, p, Math.max(1, r * 0.5), W);
}

/** A small twinkle: a plus sign with a white centre. */
function twinkle(cv: PixelCanvas, p: Pt, arm: number, c = C): void {
  line(cv, { x: p.x - arm, y: p.y }, { x: p.x + arm, y: p.y }, 1, c);
  line(cv, { x: p.x, y: p.y - arm }, { x: p.x, y: p.y + arm }, 1, c);
  cv.set(p.x, p.y, W);
}

/** The angle of b seen from a, in degrees, at or after `after`. */
function angleFrom(a: Pt, b: Pt, after: number): number {
  let deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  while (deg < after) deg += 360;
  return deg;
}

type Reeled = Readonly<{ frames: readonly FxFrame[]; still: PixelCanvas; winnerMoves?: readonly FxMove[]; loserMoves?: readonly FxMove[] }>;

/**
 * Rei, Rising Sun: a straight reverse punch. The punch's force shoots out of the fist
 * along three speed lines, and on the hit a white shockwave ring stands up round the
 * chest and spreads.
 */
function risingSun(g: FxGeometry): Reeled {
  const reel = new Reel();
  const { hand, target } = g;
  const streak = (cv: PixelCanvas, s: number) => {
    const head = between(hand, target, s);
    const tail = between(hand, target, Math.max(0, s - 0.6));
    for (const dy of [-4, 4]) line(cv, { x: tail.x + 3, y: tail.y + dy }, { x: head.x - 5, y: head.y + dy }, 1, S);
    line(cv, tail, head, 2, C);
    ball(cv, head, 3);
  };
  // The wave front stands upright: tall and narrow, seen side on.
  const shock = (cv: PixelCanvas, ry: number, t: number, c: number) => ring(cv, target.x, target.y, Math.max(2.5, ry * 0.5), ry, t, c);
  const rays = (cv: PixelCanvas, r0: number, r1: number) => {
    for (let a = 0; a < 360; a += 45) line(cv, onCircle(target, r0, a), onCircle(target, r1, a), 1, W);
  };
  travel(reel, (cv, s) => streak(cv, s));
  reel.frame(CONTACT, F, (cv) => {
    disc(cv, target, 6, S);
    disc(cv, target, 5, W);
    rays(cv, 7, 10);
  });
  for (let k = 1; k <= 9; k++) {
    reel.frame(CONTACT + k * F, F, (cv) => {
      if (k <= 2) rays(cv, 8 + 3 * k, 11 + 3 * k);
      // White for longer than the loser's white hit flash (contact to +120 ms), which
      // would otherwise hide it, then greying out.
      shock(cv, 5 + 3.2 * k, k <= 3 ? 2 : 1, k <= 6 ? W : k <= 8 ? S : D);
      if (k >= 3) shock(cv, 5 + 3.2 * (k - 2.5), 1, k <= 7 ? S : D);
    });
  }
  const still = canvasOf((cv) => {
    shock(cv, 15, 2, W);
    shock(cv, 8, 1, S);
    disc(cv, target, 3, W);
  });
  return { frames: reel.frames, still };
}

/**
 * Nok, Eight Limbs: a flying knee. A red streak hops up and over into the chest, and
 * bursts into eight spikes, one for each of the eight limbs.
 */
function eightLimbs(g: FxGeometry): Reeled {
  const reel = new Reel();
  const { hand, target } = g;
  const hop = (s: number): Pt => ({ x: lerp(hand.x, target.x, s), y: lerp(hand.y, target.y, s) - 10 * Math.sin(Math.PI * s) });
  const spikes = (cv: PixelCanvas, r0: number, r1: number, c: number, tip?: number) => {
    for (let a = 0; a < 360; a += 45) {
      line(cv, onCircle(target, r0, a), onCircle(target, r1, a), 2, c);
      if (tip !== undefined) line(cv, onCircle(target, r1 - 2, a), onCircle(target, r1, a), 2, tip);
    }
  };
  travel(reel, (cv, s) => {
    disc(cv, hop(Math.max(0, s - 0.24)), 1.5, D);
    disc(cv, hop(Math.max(0, s - 0.12)), 2, S);
    ball(cv, hop(s), 3);
  });
  reel.frame(CONTACT, F, (cv) => {
    disc(cv, target, 7, S);
    disc(cv, target, 6, C);
    disc(cv, target, 3.5, W);
  });
  reel.frame(CONTACT + F, F, (cv) => {
    spikes(cv, 3, 11, C);
    spikes(cv, 3, 6, W);
    disc(cv, target, 3, C);
    disc(cv, target, 1.5, W);
  });
  reel.frame(CONTACT + 2 * F, F, (cv) => spikes(cv, 7, 15, C, S));
  reel.frame(CONTACT + 3 * F, F, (cv) => spikes(cv, 12, 17, S));
  reel.frame(CONTACT + 4 * F, 60, (cv) => {
    for (let a = 0; a < 360; a += 45) disc(cv, onCircle(target, 18, a), 1, D);
  });
  const still = canvasOf((cv) => {
    spikes(cv, 3, 11, C);
    spikes(cv, 3, 6, W);
    disc(cv, target, 3, C);
  });
  return { frames: reel.frames, still };
}

/** A zigzag bolt striking down onto a point. */
function bolt(cv: PixelCanvas, p: Pt, w: number, c: number): void {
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

/**
 * Ji-woo, Thunder Axe: a spinning hook kick. A blue crescent whips from behind, up over
 * the top and down onto the target, and a bolt of lightning cracks where it lands.
 */
function thunderAxe(g: FxGeometry): Reeled {
  const reel = new Reel();
  const { hand, target } = g;
  const centre = { x: hand.x + (target.x - hand.x) * 0.45, y: target.y + 10 };
  const r = Math.hypot(target.x - centre.x, target.y - centre.y);
  const a0 = 170;
  const aT = angleFrom(centre, target, a0);
  const crescent = (cv: PixelCanvas, a: number) => {
    const from = (back: number) => Math.max(a0, a - back);
    arc(cv, centre, r, from(80), from(45), 2, S);
    arc(cv, centre, r, from(45), from(14), 3, C);
    arc(cv, centre, r, from(14), a, 4, C);
    arc(cv, centre, r, from(14), a, 2, W);
  };
  travel(reel, (cv, s) => crescent(cv, lerp(a0, aT, s)));
  reel.frame(CONTACT, F, (cv) => {
    arc(cv, centre, r, aT - 14, aT, 4, C);
    bolt(cv, target, 3, C);
    bolt(cv, target, 1, W);
    ring(cv, target.x, target.y, 4, 4, 1, C);
  });
  reel.frame(CONTACT + F, F, (cv) => {
    arc(cv, centre, r, a0, aT, 2, S);
    bolt(cv, target, 2, C);
    ring(cv, target.x, target.y, 7, 7, 1, C);
  });
  reel.frame(CONTACT + 2 * F, F, (cv) => {
    arc(cv, centre, r, a0 + 40, aT, 1, D, 2);
    ring(cv, target.x, target.y, 10, 10, 1, S);
  });
  reel.frame(CONTACT + 3 * F, 60, (cv) => {
    for (let a = 30; a < 390; a += 60) cv.set(onCircle(target, 12, a).x, onCircle(target, 12, a).y, S);
  });
  const still = canvasOf((cv) => {
    arc(cv, centre, r, a0, aT, 3, C);
    arc(cv, centre, r, aT - 14, aT, 1, W);
    bolt(cv, target, 3, C);
    bolt(cv, target, 1, W);
  });
  return { frames: reel.frames, still };
}

/**
 * Ana, Ginga Reversal: an inverted kick. The foot swings up from the ground on a wide
 * golden arc that stays painted on the air, over the top and down into the target.
 */
function gingaReversal(g: FxGeometry): Reeled {
  const reel = new Reel();
  const { hand, target, ground } = g;
  const centre = { x: hand.x + (target.x - hand.x) * 0.4, y: ground - 24 };
  const r = Math.hypot(target.x - centre.x, target.y - centre.y);
  const a0 = 150;
  const aT = angleFrom(centre, target, a0 + 90);
  const star = (cv: PixelCanvas, arm: number) => {
    line(cv, { x: target.x - arm, y: target.y }, { x: target.x + arm, y: target.y }, 1, C);
    line(cv, { x: target.x, y: target.y - arm }, { x: target.x, y: target.y + arm }, 1, C);
    const d = Math.max(1, arm / 2);
    line(cv, { x: target.x - d, y: target.y - d }, { x: target.x + d, y: target.y + d }, 1, S);
    line(cv, { x: target.x - d, y: target.y + d }, { x: target.x + d, y: target.y - d }, 1, S);
    rect(cv, Math.floor(target.x) - 1, Math.floor(target.y) - 1, 3, 3, W);
  };
  travel(reel, (cv, s) => {
    const a = lerp(a0, aT, s);
    arc(cv, centre, r, a0, a, 1, S);
    arc(cv, centre, r, Math.max(a0, a - 50), a, 2, C);
    ball(cv, onCircle(centre, r, a), 2);
  });
  reel.frame(CONTACT, F, (cv) => {
    arc(cv, centre, r, a0, aT, 2, C);
    star(cv, 6);
  });
  reel.frame(CONTACT + F, 60, (cv) => {
    arc(cv, centre, r, a0, aT, 2, C);
    arc(cv, centre, r, aT - 30, aT, 1, W);
    star(cv, 4);
    twinkle(cv, onCircle(centre, r, a0 + 40), 1);
  });
  reel.frame(CONTACT + F + 60, 60, (cv) => {
    arc(cv, centre, r, a0, aT, 1, C);
    twinkle(cv, onCircle(centre, r, a0 + 95), 1);
  });
  reel.frame(CONTACT + F + 120, 80, (cv) => arc(cv, centre, r, a0, aT, 1, S));
  reel.frame(CONTACT + F + 200, 80, (cv) => arc(cv, centre, r, a0, aT, 1, S, 2));
  reel.frame(CONTACT + F + 280, 80, (cv) => arc(cv, centre, r, a0 + 30, aT, 1, D, 2));
  const still = canvasOf((cv) => {
    arc(cv, centre, r, a0, aT, 2, C);
    star(cv, 6);
  });
  return { frames: reel.frames, still };
}

/**
 * Mei Lin, Chain Punch: six straight punches down the centreline in quick succession,
 * each a jade streak with a fist at its head, the sixth landing at the contact.
 */
function chainPunch(g: FxGeometry): Reeled {
  const reel = new Reel();
  const { hand, target } = g;
  const fist = (cv: PixelCanvas, x: number, y: number) => {
    rect(cv, x - 2, y - 2, 5, 5, S);
    rect(cv, x - 1, y - 2, 3, 4, C);
    rect(cv, x, y - 1, 2, 2, W);
  };
  const spark = (cv: PixelCanvas, p: Pt, arm: number) => {
    twinkle(cv, p, arm, C);
    for (const a of [45, 135, 225, 315]) {
      const q = onCircle(p, arm - 1, a);
      cv.set(q.x, q.y, S);
    }
  };
  const offsets = [-3, 2, -1, 3, -2, 0];
  // All six land on one vertical line, the centreline, as far in as the chest goes.
  const x = Math.max(...offsets.map((dy) => bodyAt(g, target.y + dy)));
  offsets.forEach((dy, i) => {
    const y = target.y + dy;
    const land = CONTACT - (offsets.length - 1 - i) * 56;
    const from = { x: hand.x, y: hand.y + dy / 2 };
    reel.frame(land - F, F, (cv) => {
      const mid = lerp(from.x, x, 0.55);
      line(cv, from, { x: mid, y }, 2, S);
      fist(cv, Math.round(mid), Math.round(y));
    });
    reel.frame(land, F, (cv) => {
      line(cv, { x: x - 14, y }, { x: x - 3, y }, 2, C);
      fist(cv, Math.round(x - 3), Math.round(y));
      spark(cv, { x, y }, i === offsets.length - 1 ? 5 : 4);
    });
    reel.frame(land + F, F, (cv) => {
      for (const a of [45, 135, 225, 315]) {
        const q = onCircle({ x, y }, 4, a);
        cv.set(q.x, q.y, S);
      }
    });
  });
  // The last punch drives through: the centreline lights up, top to bottom.
  reel.frame(CONTACT + F, 80, (cv) => {
    for (let y = target.y - 11; y <= target.y + 11; y += 2) cv.set(x + 1, y, C);
    ring(cv, x, target.y, 6, 6, 1, S);
  });
  const still = canvasOf((cv) => {
    offsets.forEach((dy) => line(cv, { x: x - 10, y: target.y + dy }, { x: x - 3, y: target.y + dy }, 1, C));
    spark(cv, { x, y: target.y }, 4);
  });
  return { frames: reel.frames, still };
}

/** A puff of dust: a ball of the colour, lit from above, shaded below. */
function puff(cv: PixelCanvas, x: number, y: number, r: number, fade: number): void {
  const [lit, body, dark] = fade === 0 ? [W, C, S] : fade === 1 ? [C, S, D] : [S, D, D];
  ellipse(cv, x, y, r, r * 0.8, dark);
  ellipse(cv, x, y - 0.6, r - 0.6, r * 0.8 - 0.6, body);
  if (r >= 3) ellipse(cv, x - r / 3, y - r / 3, r / 3, r / 4, lit);
}

/**
 * Dmitri, Tenchi Throw: he reaches out, grips the collar, lifts the loser off their feet
 * and slams them down into a burst of dust.
 */
function tenchiThrow(g: FxGeometry): Reeled {
  const reel = new Reel();
  const { hand, target, ground, feet, top } = g;
  const collar = { x: bodyAt(g, target.y - 8), y: target.y - 8 };
  // The reach: two grip lines shoot out to the collar.
  travel(
    reel,
    (cv, s) => {
      const head = between(hand, collar, s);
      line(cv, hand, head, 1, C);
      line(cv, { x: hand.x, y: hand.y + 3 }, { x: head.x, y: head.y + 3 }, 1, S);
      if (s === 1) twinkle(cv, collar, 2, W);
    },
    3,
  );
  // The lift: the loser rises (loserMoves), with motion lines under their feet.
  const lift = [3, 7, 11, 14];
  lift.forEach((h, i) => {
    reel.frame(120 + i * F, F, (cv) => {
      for (const dx of [-6, 0, 6]) line(cv, { x: feet + dx, y: ground - h + 1 }, { x: feet + dx, y: ground - 1 }, 1, dx === 0 ? C : S);
    });
  });
  // The slam: speed lines come down on the loser's head.
  reel.frame(280, F, (cv) => {
    for (const dx of [-8, 0, 8]) line(cv, { x: feet + dx, y: top - 27 }, { x: feet + dx, y: top - 17 }, 1, dx === 0 ? C : S);
  });
  // The hit: dust bursts out both ways along the ground.
  const dust = (k: number) => (cv: PixelCanvas) => {
    const spread = [8, 13, 18, 23, 27, 30][k] as number;
    const size = [4, 5, 6, 6, 5, 4][k] as number;
    const fade = k < 2 ? 0 : k < 4 ? 1 : 2;
    for (const side of [-1, 1]) {
      puff(cv, feet + side * spread, ground - 3, size, fade);
      if (k >= 1 && k <= 3) puff(cv, feet + side * spread * 0.55, ground - 6, size - 1, fade);
      if (k >= 1 && k <= 3) cv.set(feet + side * (3 + 3 * k), ground - 12 - 3 * k + (k === 3 ? 6 : 0), k === 3 ? D : S);
    }
    if (k === 0) line(cv, { x: feet - 10, y: ground - 1 }, { x: feet + 10, y: ground - 1 }, 1, W);
  };
  [
    [0, F],
    [F, 60],
    [100, 60],
    [160, 80],
    [240, 80],
    [320, 80],
  ].forEach(([at, dur], k) => reel.frame(CONTACT + (at as number), dur as number, dust(k)));
  const still = canvasOf(dust(2));
  return {
    frames: reel.frames,
    still,
    loserMoves: [
      { at: 0, x: 0, y: 0 },
      { at: 120, x: 0, y: -3 },
      { at: 160, x: 0, y: -7 },
      { at: 200, x: 0, y: -11 },
      { at: 240, x: 0, y: -14 },
      { at: 280, x: 0, y: -15 },
      { at: CONTACT, x: 0, y: 0 },
    ],
  };
}

/** A palm, face on, fingers up: 10 by 11 pixels. */
const PALM = [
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
const PALM_KEY = Object.freeze({ s: S, c: C, w: W });
const PALM_FADED = Object.freeze({ s: D, c: S, w: C });

/**
 * Ozeki Tetsuya, Tsuppari Wall: a double palm thrust. Two palms drive into the chest
 * and belly like a wall, shove the loser back, and shock rings run out along the ground.
 */
function tsuppariWall(g: FxGeometry): Reeled {
  const reel = new Reel();
  const { hand, target, ground, feet } = g;
  const rows = [target.y - 12, target.y + 1];
  const palms = (cv: PixelCanvas, s: number, key: Readonly<Record<string, number>>, lines: boolean) => {
    rows.forEach((y) => {
      const stop = bodyAt(g, y + 5) - 6;
      const x = Math.round(lerp(hand.x - 4, stop, s));
      if (lines) for (const dy of [2, 5, 8]) line(cv, { x: Math.max(hand.x - 4, x - 6 - (dy === 5 ? 6 : 0)), y: y + dy }, { x: x - 1, y: y + dy }, 1, dy === 5 ? S : D);
      stamp(cv, x, Math.round(y), PALM, key);
    });
  };
  const shock = (cv: PixelCanvas, j: number, wave: number) => {
    const rx = 5 + 4.5 * j;
    const c = [j < 2 ? W : j < 4 ? C : S, j < 3 ? C : S, j < 3 ? S : D][wave] as number;
    ring(cv, feet, ground - 0.5, rx, Math.max(1.5, rx / 5), j < 3 && wave === 0 ? 2 : 1, c);
  };
  travel(reel, (cv, s) => palms(cv, s, PALM_KEY, true));
  reel.frame(CONTACT, F, (cv) => {
    palms(cv, 1, PALM_KEY, false);
    const x = Math.min(...rows.map((y) => bodyAt(g, y + 5))) - 8;
    line(cv, { x, y: rows[0]! - 2 }, { x, y: rows[1]! + 12 }, 1, W);
  });
  reel.frame(CONTACT + F, F, (cv) => palms(cv, 1, PALM_FADED, false));
  [0, 120, 240].forEach((start, wave) => {
    for (let j = 0; j < 6; j++) reel.frame(CONTACT + start + j * F, F, (cv) => shock(cv, j, wave));
  });
  const still = canvasOf((cv) => {
    palms(cv, 1, PALM_KEY, false);
    shock(cv, 2, 0);
  });
  return {
    frames: reel.frames,
    still,
    loserMoves: [
      { at: 0, x: 0, y: 0 },
      { at: CONTACT, x: 3, y: 0 },
      { at: CONTACT + 40, x: 5, y: 0 },
      { at: CONTACT + 80, x: 6, y: 0 },
      { at: 640, x: 4, y: 0 },
      { at: 720, x: 2, y: 0 },
      { at: 800, x: 0, y: 0 },
    ],
  };
}

/**
 * Ravi, Serpent Strike: a low whipping lunge. Ravi lunges forward and an orange ribbon
 * snakes along the ground and strikes up into the loser's belly like a serpent's bite.
 */
function serpentStrike(g: FxGeometry): Reeled {
  const reel = new Reel();
  const { hand, ground } = g;
  const endY = g.target.y + 16;
  const end = { x: bodyAt(g, endY), y: endY };
  const start = { x: hand.x - 8, y: ground - 16 };
  const at = (s: number): Pt => ({
    x: lerp(start.x, end.x, s),
    y: lerp(start.y, end.y, s * s) + 3 * Math.sin(3 * Math.PI * s) * (1 - s),
  });
  const ribbon = (cv: PixelCanvas, s0: number, s1: number, w: number, c: number, dy = 0) => {
    const pts = Array.from({ length: 25 }, (_, i) => {
      const p = at(lerp(s0, s1, i / 24));
      return { x: p.x, y: p.y + dy };
    });
    polyline(cv, pts, w, c);
  };
  const fangs = (cv: PixelCanvas, w: number, c: number, core?: number) => {
    for (const dy of [-4, 0]) {
      const a = { x: end.x - 3, y: end.y + dy - 1 };
      const b = { x: end.x + 3, y: end.y + dy + 5 };
      line(cv, a, b, w, c);
      if (core !== undefined) line(cv, a, b, 1, core);
    }
  };
  travel(reel, (cv, s) => {
    const s0 = Math.max(0, s - 0.6);
    ribbon(cv, s0, s, 3, D, 1);
    ribbon(cv, s0, s, 3, C);
    const head = at(s);
    rect(cv, Math.round(head.x) - 1, Math.round(head.y) - 1, 3, 3, C);
    cv.set(head.x, head.y, W);
    cv.set(head.x + 2, head.y, W);
    cv.set(head.x + 3, head.y - 1, W);
    cv.set(head.x + 3, head.y + 1, W);
  });
  reel.frame(CONTACT, F, (cv) => {
    fangs(cv, 2, C, W);
    ring(cv, end.x, end.y, 5, 5, 1, C);
  });
  reel.frame(CONTACT + F, F, (cv) => {
    ribbon(cv, 0, 1, 1, S);
    fangs(cv, 2, C);
    ring(cv, end.x, end.y, 8, 8, 1, S);
  });
  reel.frame(CONTACT + 2 * F, 60, (cv) => {
    fangs(cv, 1, S);
    ring(cv, end.x, end.y, 10, 10, 1, D);
  });
  reel.frame(CONTACT + 2 * F + 60, 60, (cv) => fangs(cv, 1, D));
  const still = canvasOf((cv) => {
    ribbon(cv, 0, 1, 3, C);
    fangs(cv, 2, C, W);
  });
  return {
    frames: reel.frames,
    still,
    winnerMoves: [
      { at: 0, x: 0, y: 0 },
      { at: 80, x: 2, y: 0 },
      { at: 160, x: 4, y: 0 },
      { at: 240, x: 5, y: 0 },
      { at: 480, x: 3, y: 0 },
      { at: 560, x: 1, y: 0 },
      { at: 640, x: 0, y: 0 },
    ],
  };
}

/** Each fighter's special, by fighter id. */
export const SPECIALS: Readonly<Record<string, (g: FxGeometry) => Reeled>> = Object.freeze({
  rei: risingSun,
  nok: eightLimbs,
  jiwoo: thunderAxe,
  ana: gingaReversal,
  meilin: chainPunch,
  dmitri: tenchiThrow,
  tetsuya: tsuppariWall,
  ravi: serpentStrike,
});

/** The four tones of a special: white, its colour, and two shades of the colour toward ink. */
export function specialPalette(colour: string): readonly string[] {
  return Object.freeze([WHITE, colour, mix(colour, INK, 0.4), mix(colour, INK, 0.7)]);
}

/** The winner's special, drawn for the two fighters `gap` sprite pixels apart. */
export function specialScript(winnerId: string, loserId: string, gap: number): SpecialScript {
  const draw = SPECIALS[winnerId];
  if (!draw) throw new Error(`No special for fighter "${winnerId}"`);
  const reeled = draw(fxGeometry(winnerId, loserId, gap));
  return Object.freeze({
    palette: specialPalette(entryById(winnerId).fighter.special.color),
    frames: Object.freeze([...reeled.frames].sort((a, b) => a.at - b.at)),
    still: reeled.still,
    winnerMoves: reeled.winnerMoves ?? [],
    loserMoves: reeled.loserMoves ?? [],
  });
}

/* --------------------------------------------------------------- placing */

type Rect = Readonly<{ left: number; right: number; top: number; height: number }>;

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
    transform: `translate(${p.dir * m.x * p.k}px, ${m.y * p.k}px)`,
    easing: 'steps(1, end)',
  }));
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/* ------------------------------------------------------------- component */

export type SpecialFxProps = Readonly<{
  winnerId: string;
  loserId: string;
  /** The side of the screen the winner stands on. */
  from: 'left' | 'right';
  /** The two fighters' sprite boxes: each exactly one 62×90 sprite, side by side. */
  winnerRef: RefObject<HTMLElement | null>;
  loserRef: RefObject<HTMLElement | null>;
  /** Called once the last frame is over, so the caller can take the effect away. */
  onDone?: () => void;
}>;

type Placed = FxPlacement & Readonly<{ reduced: boolean }>;

/**
 * Plays the winner's special over the two fighters. Put it inside a positioned box
 * holding both fighters: it covers that box, measures where the fighters stand, and
 * draws in their sprite pixels. It plays once, from mount, and calls onDone when every
 * frame is over; unmounting it at any point cancels it and puts the fighters back.
 */
export function SpecialFx({ winnerId, loserId, from, winnerRef, loserRef, onDone }: SpecialFxProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  });

  useLayoutEffect(() => {
    const svg = svgRef.current;
    const winner = winnerRef.current;
    const loser = loserRef.current;
    if (!svg || !winner || !loser) return;
    const p = placeFx(from, svg.getBoundingClientRect(), winner.getBoundingClientRect(), loser.getBoundingClientRect());
    if (p) setPlaced({ ...p, reduced: prefersReducedMotion() });
  }, [from, winnerRef, loserRef]);

  const script = useMemo(() => (placed ? specialScript(winnerId, loserId, placed.gap) : null), [placed, winnerId, loserId]);
  const frames = useMemo<readonly FxFrame[]>(() => {
    if (!script) return [];
    if (placed?.reduced) return [{ at: SPECIAL_TIMING.contact, dur: SPECIAL_TIMING.still, canvas: script.still }];
    return script.frames;
  }, [script, placed]);
  const drawn = useMemo(() => frames.map((f) => f.canvas.paths()), [frames]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !placed || !script) return;
    if (typeof svg.animate !== 'function') {
      done.current?.();
      return;
    }
    const animations: Animation[] = [];
    svg.querySelectorAll<SVGGElement>('.fx-frame').forEach((g, i) => {
      const f = frames[i];
      if (f) animations.push(g.animate([{ visibility: 'visible' }, { visibility: 'visible' }], { delay: f.at, duration: f.dur }));
    });
    if (!placed.reduced) {
      const move = (el: HTMLElement | null, moves: readonly FxMove[]) => {
        if (el && moves.length > 1) animations.push(el.animate(moveKeyframes(moves, placed), { duration: moves[moves.length - 1]!.at }));
      };
      move(winnerRef.current, script.winnerMoves);
      move(loserRef.current, script.loserMoves);
    }
    let live = true;
    // A cancelled animation rejects `finished`: that is an unmount, not an error.
    Promise.all(animations.map((a) => a.finished)).then(
      () => {
        if (live) done.current?.();
      },
      () => {},
    );
    return () => {
      live = false;
      animations.forEach((a) => a.cancel());
    };
  }, [placed, script, frames, winnerRef, loserRef]);

  return (
    <svg
      ref={svgRef}
      className="fx-special"
      data-special={winnerId}
      data-from={from}
      {...(placed?.reduced ? { 'data-still': 'true' } : {})}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      {placed && script ? (
        <g transform={`translate(${placed.x} ${placed.y}) scale(${placed.dir * placed.k} ${placed.k})`}>
          {drawn.map((paths, i) => (
            <g key={i} className="fx-frame" data-at={frames[i]!.at} data-dur={frames[i]!.dur}>
              {paths.map(([c, d]) => (
                <path key={c} d={d} fill={script.palette[c]} />
              ))}
            </g>
          ))}
        </g>
      ) : null}
    </svg>
  );
}
