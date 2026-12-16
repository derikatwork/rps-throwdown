// Finishers: each fighter's finishing move, played on a perfect win (SPEC, Finishers).
//
// The finisher itself is drawn the way the specials are (src/fx/specials.tsx): a reel of
// pixel-art frames in effect space (sprite pixels, the winner's sprite at the origin
// facing +x, the loser's box after it), in four tones of the fighter's special colour,
// plus the steps the two fighters' boxes take and the frames the winner's arm shows.
// Everything here is pure data, so tests check every frame of all eight; finishers.tsx
// wraps a reel in the sequence around it (freeze, PERFECT, camera push, white flash,
// drop, name) and plays it with the Web Animations API.
import { entryById } from '../fighters';
import type { ArmFrame } from '../pixel/format';
import { PixelCanvas, arc, disc, lerp, line, onCircle, polyline, rect, ring, type Pt } from './pixels';
import {
  C,
  D,
  F,
  PALM,
  PALM_FADED,
  PALM_KEY,
  Reel,
  S,
  SPRITE,
  W,
  ball,
  between,
  bodyAt,
  canvasOf,
  effectPalette,
  fxGeometry,
  puff,
  restingPixels,
  travelFrames,
  twinkle,
  type FxFrame,
  type FxGeometry,
  type FxMove,
} from './reel';

/**
 * When things happen, in ms from the start of the finisher (SPEC: about 4.5 s).
 *
 * Time freezes at 0: the stage greys out by `freeze` and the vignette has closed in by
 * `vignette`. PERFECT slams on at `slam`, holds, and shrinks away from `shrink` until
 * `gone`, while the camera pushes in, done by `pushed`. The fighter's own finisher runs
 * from `attack` to the white `flash`, which fades by `flashOut`. The loser drops out of
 * frame from `drop`, the winner takes a victory pose at `pose`, and the finisher's name
 * prints from `name`, one letter every `letter` ms. The result screen follows at `end`.
 */
export const FINISHER_TIMING = Object.freeze({
  freeze: 240,
  vignette: 400,
  slam: 80,
  shrink: 700,
  gone: 1000,
  pushed: 1100,
  attack: 1100,
  flash: 2900,
  flashOut: 3200,
  drop: 2960,
  pose: 3200,
  name: 3300,
  letter: 45,
  end: 4500,
});

/**
 * The short version, for reduced motion (SPEC: under 1.5 s, no camera push, no shake):
 * PERFECT and a still picture of the finisher until `out`, then the loser is gone, the
 * winner poses and the name shows whole until `end`.
 */
export const FINISHER_SHORT = Object.freeze({ out: 700, end: 1300 });

/** How long a fighter's own finisher runs: from the attack to the white flash. */
export const ATTACK = FINISHER_TIMING.flash - FINISHER_TIMING.attack;

/** One of the winner's arm frames, from a moment on. */
export type ArmBeat = Readonly<{ at: number; arm: ArmFrame }>;
/** A step of the camera shake, in sprite pixels. */
export type ShakeStep = Readonly<{ at: number; x: number; y: number }>;

/** A fighter's finisher, in ms from the start of the attack. */
export type FinisherReel = Readonly<{
  frames: readonly FxFrame[];
  /** The one picture the short version shows, and the winner's arm in it. */
  still: PixelCanvas;
  stillArm: ArmFrame;
  arms: readonly ArmBeat[];
  winnerMoves?: readonly FxMove[];
  loserMoves?: readonly FxMove[];
  shake?: readonly ShakeStep[];
}>;

type Input = Readonly<{ g: FxGeometry; loserId: string }>;

/* --------------------------------------------------------------- helpers */

/** A fixed pseudo-random number in [0, 1) for each integer: the same drawing every time. */
const hash = (i: number) => (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296;

const round = (p: Pt): Pt => ({ x: Math.round(p.x), y: Math.round(p.y) });

/** A fist, 5 by 5, centred on (x, y): lit, fading, or a dim afterimage. */
function fist(cv: PixelCanvas, x: number, y: number, look: 'lit' | 'fading' | 'ghost'): void {
  const cx = Math.round(x);
  const cy = Math.round(y);
  rect(cv, cx - 2, cy - 2, 5, 5, look === 'lit' ? S : D);
  if (look === 'ghost') return;
  rect(cv, cx - 1, cy - 2, 3, 4, look === 'lit' ? C : S);
  if (look === 'lit') rect(cv, cx, cy - 1, 2, 2, W);
}

/** Pixel art at twice the size: each pixel a 2×2 block. */
function stamp2(cv: PixelCanvas, x: number, y: number, art: readonly string[], key: Readonly<Record<string, number>>): void {
  art.forEach((row, j) => {
    [...row].forEach((ch, i) => {
      const c = key[ch];
      if (c !== undefined) rect(cv, x + 2 * i, y + 2 * j, 2, 2, c);
    });
  });
}

/** A jagged path from p heading at `deg` for about `len` pixels: a crack. */
function crackPath(p: Pt, deg: number, len: number, seed: number): Pt[] {
  const pts: Pt[] = [p];
  let at = p;
  for (let d = 0, i = 0; d < len; i++) {
    const step = Math.min(len - d, 5 + 5 * hash(seed * 31 + i));
    at = onCircle(at, step, deg + (hash(seed * 17 + i) - 0.5) * 56);
    pts.push(at);
    d += step;
  }
  return pts;
}

/** The first `len` pixels of a path. */
function partOf(pts: readonly Pt[], len: number): Pt[] {
  const out: Pt[] = [pts[0]!];
  let left = len;
  for (let i = 1; i < pts.length && left > 0; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= left) {
      out.push(b);
      left -= d;
    } else {
      out.push(between(a, b, left / d));
      left = 0;
    }
  }
  return out;
}

/** Alternating arm frames every `every` ms: a flurry. */
function flurryArms(from: number, to: number, every: number, a: ArmFrame, b: ArmFrame): ArmBeat[] {
  const out: ArmBeat[] = [];
  for (let t = from, i = 0; t < to; t += every, i++) out.push({ at: t, arm: i % 2 === 0 ? a : b });
  return out;
}

/** The loser's sprite at rest, where it stands in effect space (facing back). */
function loserPixels(g: FxGeometry, loserId: string): Array<readonly [number, number]> {
  return restingPixels(loserId).map(([x, y]) => [g.loserBox.x1 - 1 - x, y] as const);
}

/* ----------------------------------------------------------------- reels */

/**
 * Rei, Thousand Fists: a flurry of punches too fast to see, each leaving an afterimage
 * arm, then one still frame of the last punch, held, and the opponent folds.
 */
function thousandFists({ g }: Input): FinisherReel {
  const reel = new Reel();
  const { hand, target } = g;
  const lanes = [-14, -9, -4, 0, 5, 10, 15].map((dy) => target.y + dy);
  // A fist's centre where its face meets the body.
  const front = (y: number) => bodyAt(g, y) - 3;
  const FLURRY = 160;
  const STILL = 1120;
  const FOLD = 1440;
  const punches = (STILL - FLURRY) / F;
  const laneOf = (i: number) => (i * 3) % lanes.length;
  const bands = (cv: PixelCanvas, upTo: number) => {
    for (let j = 0; j <= Math.min(upTo, lanes.length - 1); j++) {
      const y = lanes[laneOf(j)]!;
      line(cv, { x: hand.x - 2, y: lerp(hand.y, y, 0.5) }, { x: front(y) - 3, y }, 1, D);
    }
  };
  // The wind-up: a ring of force closes on the fist.
  [10, 7, 5, 3].forEach((r, i) => reel.frame(i * F, F, (cv) => ring(cv, hand.x, hand.y, r, r, 1, i < 2 ? S : C)));
  for (let i = 0; i < punches; i++) {
    reel.frame(FLURRY + i * F, F, (cv) => {
      // Every arm thrown so far leaves its afterimage: a dim band and a dim fist.
      bands(cv, i);
      for (let j = 0; j <= Math.min(i, lanes.length - 1); j++) {
        const l = laneOf(j);
        if (l !== laneOf(i) && l !== laneOf(i - 1)) fist(cv, front(lanes[l]!), lanes[l]!, 'ghost');
      }
      if (i > 0) fist(cv, front(lanes[laneOf(i - 1)]!), lanes[laneOf(i - 1)]!, 'fading');
      const y = lanes[laneOf(i)]!;
      fist(cv, front(y), y, 'lit');
      twinkle(cv, { x: front(y) + 4, y }, 2, W);
    });
  }
  // The still frame: the last punch, held, twice the size, with the flurry behind it.
  const hit = { x: bodyAt(g, target.y), y: target.y };
  const held = (cv: PixelCanvas) => {
    bands(cv, lanes.length);
    ring(cv, hit.x, hit.y, 10, 10, 2, S);
    for (let a = 0; a < 360; a += 45) line(cv, onCircle(hit, 12, a), onCircle(hit, 16, a), 1, W);
    rect(cv, hit.x - 11, hit.y - 5, 10, 10, S);
    rect(cv, hit.x - 10, hit.y - 5, 8, 8, C);
    rect(cv, hit.x - 7, hit.y - 3, 4, 4, W);
  };
  reel.frame(STILL, FOLD - STILL, held);
  // The fold: the ring spreads and greys, dust comes up at the loser's feet.
  [13, 16, 19].forEach((r, i) => reel.frame(FOLD + i * F, F, (cv) => ring(cv, hit.x, hit.y, r, r, 1, i === 0 ? S : D)));
  [0, 1, 2].forEach((fade, i) =>
    reel.frame(FOLD + 120 + i * 80, 80, (cv) => {
      for (const side of [-1, 1]) puff(cv, g.feet + side * (10 + 4 * i), g.ground - 3, 4 - i * 0.5, fade);
    }),
  );
  // Pressed back a pixel and forth with every other punch, then folded at the feet.
  const loserMoves: FxMove[] = [];
  for (let t = FLURRY; t < STILL; t += 80) loserMoves.push({ at: t, x: (t / 80) % 2 === 0 ? 1 : 2, y: 0 });
  loserMoves.push({ at: STILL, x: 3, y: 0 }, { at: FOLD, x: 2, y: 0, sy: 0.8 }, { at: FOLD + 80, x: 2, y: 0, sy: 0.62 }, { at: FOLD + 160, x: 2, y: 0, sy: 0.5 });
  return {
    frames: reel.frames,
    still: canvasOf(held),
    stillArm: 'throw',
    arms: [{ at: 0, arm: 'mid' }, ...flurryArms(FLURRY, STILL, 80, 'throw', 'mid'), { at: STILL, arm: 'throw' }],
    loserMoves,
  };
}

/**
 * Nok, Ruin of the Ram: into the clinch, five knees climbing the body, then an elbow
 * down onto the head that cracks the screen, the cracks running out from the impact.
 */
function ruinOfTheRam({ g }: Input): FinisherReel {
  const reel = new Reel();
  // Chest to chest: the winner steps in until their front meets the loser's.
  const clinch = Math.round(g.gap + 8);
  const KNEES = [300, 470, 640, 810, 980];
  const heights = [56, 50, 44, 38, 32];
  const ELBOW = 1100;
  const HIT = 1260;
  const grip = (cv: PixelCanvas) => {
    const x = bodyAt(g, 20) + 4;
    rect(cv, x, 18, 3, 2, S);
    rect(cv, x + 1, 24, 3, 2, S);
    cv.set(x + 1, 18, C);
    cv.set(x + 2, 24, C);
  };
  reel.frame(240, HIT - 240, grip);
  KNEES.forEach((t, k) => {
    const y = heights[k]!;
    const p = { x: bodyAt(g, y), y };
    // The knee swings up into the body from below.
    reel.frame(t - F, F, (cv) => {
      arc(cv, { x: p.x - 14, y: p.y }, 12, 20, 90, 3, S);
      arc(cv, { x: p.x - 14, y: p.y }, 12, 0, 40, 3, C);
    });
    reel.frame(t, F, (cv) => {
      disc(cv, p, 3, W);
      ring(cv, p.x, p.y, 5, 5, 1, C);
      for (const a of [300, 340, 20, 60]) line(cv, onCircle(p, 4, a), onCircle(p, 7, a), 1, C);
    });
    reel.frame(t + F, F, (cv) => {
      ring(cv, p.x, p.y, 7, 7, 1, S);
      for (const a of [300, 340, 20, 60]) line(cv, onCircle(p, 7, a), onCircle(p, 9, a), 1, S);
    });
    reel.frame(t + 2 * F, F, (cv) => {
      for (const a of [300, 340, 20, 60]) cv.set(onCircle(p, 10, a).x, onCircle(p, 10, a).y, D);
    });
  });
  // The elbow comes down from above onto the head.
  const e = { x: bodyAt(g, 18), y: 18 };
  const hub = { x: e.x - 14, y: e.y + 4 };
  const r = Math.hypot(e.x - hub.x, e.y - hub.y);
  const aE = 360 + (Math.atan2(e.y - hub.y, e.x - hub.x) * 180) / Math.PI;
  for (let i = 0; i < 4; i++) {
    const a = lerp(250, aE, (i + 1) / 4);
    reel.frame(ELBOW + i * F, F, (cv) => {
      arc(cv, hub, r, Math.max(250, a - 60), a, 2, S);
      arc(cv, hub, r, Math.max(250, a - 25), a, 3, C);
      ball(cv, onCircle(hub, r, a), 2);
    });
  }
  // The impact, and the cracks running out from it, which stay until the flash.
  const cracks = Array.from({ length: 9 }, (_, i) => crackPath(e, i * 40 + 10 + (hash(i) - 0.5) * 20, 50 + 90 * hash(i + 9), i));
  const cracked = (cv: PixelCanvas) => {
    for (const pts of cracks) polyline(cv, pts, 2, S);
    for (const pts of cracks) polyline(cv, pts, 1, W);
  };
  reel.frame(HIT, ATTACK - HIT, cracked);
  reel.frame(HIT, F, (cv) => {
    disc(cv, e, 6, S);
    disc(cv, e, 5, W);
  });
  [8, 11, 14].forEach((rr, i) => reel.frame(HIT + (i + 1) * F, F, (cv) => ring(cv, e.x, e.y, rr, rr, i === 0 ? 2 : 1, [C, S, D][i]!)));
  const loserMoves: FxMove[] = KNEES.flatMap((t) => [
    { at: t, x: 1, y: -2 },
    { at: t + 80, x: 0, y: 0 },
  ]);
  loserMoves.push({ at: HIT, x: 2, y: 2, sy: 0.9 }, { at: HIT + 80, x: 2, y: 3, sy: 0.85 });
  return {
    frames: reel.frames,
    still: canvasOf((cv) => {
      cracked(cv);
      disc(cv, e, 4, W);
      grip(cv);
    }),
    stillArm: 'throw',
    arms: [
      { at: 0, arm: 'rest' },
      { at: 160, arm: 'mid' },
      { at: 240, arm: 'high' },
      { at: ELBOW + 80, arm: 'throw' },
      { at: 1500, arm: 'mid' },
    ],
    winnerMoves: [
      { at: 80, x: Math.round(clinch * 0.35), y: 0 },
      { at: 160, x: Math.round(clinch * 0.7), y: 0 },
      { at: 240, x: clinch, y: 0 },
      { at: 1500, x: Math.round(clinch / 2), y: 0 },
      { at: 1580, x: 0, y: 0 },
    ],
    loserMoves,
  };
}

/**
 * Ana, Wheel of the Moon: an inverted cartwheel kick. The foot swings back, up over the
 * top and down onto the loser on a golden circle, which then closes and stays painted
 * on the air to the end.
 */
function wheelOfTheMoon({ g }: Input): FinisherReel {
  const reel = new Reel();
  const { ground, top } = g;
  // From the ground to just over the loser's head, centred between the two fighters.
  const R = (ground - (top - 6)) / 2;
  const O = { x: (SPRITE.w / 2 + g.feet) / 2, y: ground - R };
  const a0 = 120;
  // The kick lands where the circle first meets the loser's body, coming down from the top.
  let aC = 300;
  for (let a = 271; a < 450; a++) {
    const p = onCircle(O, R, a);
    if (p.x >= bodyAt(g, p.y) - 0.5) {
      aC = a;
      break;
    }
  }
  const hit = onCircle(O, R, aC);
  const SWING = 200;
  const HIT = 1000;
  const CLOSED = 1240;
  const AFTER = FINISHER_TIMING.end - FINISHER_TIMING.attack;
  const star = (cv: PixelCanvas, p: Pt, arm: number) => {
    line(cv, { x: p.x - arm, y: p.y }, { x: p.x + arm, y: p.y }, 1, C);
    line(cv, { x: p.x, y: p.y - arm }, { x: p.x, y: p.y + arm }, 1, C);
    const d = Math.max(1, arm / 2);
    line(cv, { x: p.x - d, y: p.y - d }, { x: p.x + d, y: p.y + d }, 1, S);
    line(cv, { x: p.x - d, y: p.y + d }, { x: p.x + d, y: p.y - d }, 1, S);
    rect(cv, Math.floor(p.x) - 1, Math.floor(p.y) - 1, 3, 3, W);
  };
  const painted = (cv: PixelCanvas, from: number, to: number) => {
    arc(cv, O, R + 1.5, from, to, 1, S);
    arc(cv, O, R, from, to, 2, C);
  };
  reel.frame(0, SWING, (cv) => twinkle(cv, onCircle(O, R, a0), 2));
  travelFrames(
    reel,
    (cv, s) => {
      const a = lerp(a0, aC, s);
      painted(cv, a0, a);
      ball(cv, onCircle(O, R, a), 2);
    },
    (HIT - SWING) / F,
    SWING,
  );
  reel.frame(HIT, F, (cv) => {
    painted(cv, a0, aC);
    star(cv, hit, 6);
  });
  // Momentum carries the line on round the rest of the circle.
  travelFrames(
    reel,
    (cv, s) => {
      const a = lerp(aC, a0 + 360, s);
      painted(cv, a0, a);
      star(cv, hit, s < 0.5 ? 4 : 2);
    },
    (CLOSED - HIT - F) / F,
    HIT + F,
  );
  // Closed: the whole circle glows to the end, a few sparkles turning slowly round it.
  const full = (cv: PixelCanvas) => {
    painted(cv, 0, 360);
    arc(cv, O, R - 1, 0, 360, 1, W, 3);
  };
  reel.frame(CLOSED, AFTER - CLOSED, full);
  for (let t = CLOSED, i = 0; t + 160 <= AFTER; t += 160, i++) {
    reel.frame(t, 160, (cv) => {
      for (let k = 0; k < 4; k++) twinkle(cv, onCircle(O, R + 4, 15 * i + 90 * k), 1, W);
    });
  }
  return {
    frames: reel.frames,
    still: canvasOf((cv) => {
      full(cv);
      star(cv, hit, 6);
    }),
    stillArm: 'throw',
    arms: [
      { at: 0, arm: 'rest' },
      { at: 120, arm: 'high' },
      { at: 800, arm: 'win' },
      { at: HIT, arm: 'throw' },
      { at: 1380, arm: 'rest' },
    ],
    // A quarter turn every 200 ms: over the hands and back to the feet, a step nearer.
    winnerMoves: [
      { at: SWING, x: 3, y: 8, rot: 90 },
      { at: SWING + 200, x: 7, y: 3, rot: 180 },
      { at: SWING + 400, x: 11, y: 8, rot: 270 },
      { at: SWING + 600, x: 14, y: 0 },
      { at: 1300, x: 7, y: 0 },
      { at: 1380, x: 0, y: 0 },
    ],
    loserMoves: [
      { at: HIT, x: 3, y: 0 },
      { at: HIT + 80, x: 4, y: 0 },
    ],
  };
}

/**
 * Ji-woo, Storm of Nine: nine kicks in a blur, each a blue arc across the body a little
 * wider than the last, layering up until they break into a burst of lightning.
 */
function stormOfNine({ g }: Input): FinisherReel {
  const reel = new Reel();
  const { target } = g;
  const hub = { x: bodyAt(g, target.y) - 4, y: target.y + 2 };
  const FIRST = 120;
  const EVERY = 130;
  const BURST = 1300;
  const tilt = [-40, 30, -10, 50, -60, 15, -30, 40, 0];
  const swing = (cv: PixelCanvas, k: number, w: number, c: number) => {
    const mid = 360 + tilt[k]!;
    arc(cv, hub, 9 + 3.5 * k, mid - 55, mid + 55, w, c);
  };
  tilt.forEach((_, k) => {
    const t = FIRST + k * EVERY;
    reel.frame(t, F, (cv) => {
      swing(cv, k, 3, C);
      swing(cv, k, 1, W);
    });
    reel.frame(t + F, F, (cv) => swing(cv, k, 2, C));
    reel.frame(t + 2 * F, BURST - t - 2 * F, (cv) => swing(cv, k, 1, S));
  });
  const bolts = Array.from({ length: 6 }, (_, i) => crackPath(target, 15 + 60 * i, 26 + 12 * hash(i + 40), i + 40));
  reel.frame(BURST, F, (cv) => {
    tilt.forEach((_, k) => swing(cv, k, 1, C));
    for (const pts of bolts) polyline(cv, pts, 2, C);
    for (const pts of bolts) polyline(cv, pts, 1, W);
    disc(cv, target, 4, W);
  });
  reel.frame(BURST + F, F, (cv) => {
    for (const pts of bolts) polyline(cv, pts, 1, C);
    ring(cv, target.x, target.y, 9, 9, 1, C);
  });
  reel.frame(BURST + 2 * F, F, (cv) => {
    for (const pts of bolts) polyline(cv, partOf(pts, 40).slice(1), 1, S);
    ring(cv, target.x, target.y, 13, 13, 1, S);
  });
  reel.frame(BURST + 3 * F, 80, (cv) => {
    for (const pts of bolts) {
      const tip = pts[pts.length - 1]!;
      cv.set(tip.x, tip.y, D);
    }
    ring(cv, target.x, target.y, 16, 16, 1, D);
  });
  reel.frame(BURST + F, 260, (cv) => tilt.forEach((_, k) => swing(cv, k, 1, D)));
  return {
    frames: reel.frames,
    still: canvasOf((cv) => {
      tilt.forEach((_, k) => swing(cv, k, 1, k === tilt.length - 1 ? C : S));
      for (const pts of bolts) polyline(cv, pts, 2, C);
      for (const pts of bolts) polyline(cv, pts, 1, W);
    }),
    stillArm: 'high',
    arms: [{ at: 0, arm: 'rest' }, ...tilt.map((_, k): ArmBeat => ({ at: FIRST + k * EVERY, arm: k % 2 === 0 ? 'mid' : 'high' })), { at: BURST, arm: 'throw' }],
    winnerMoves: [
      { at: FIRST, x: 3, y: 0 },
      { at: 1400, x: 1, y: 0 },
      { at: 1480, x: 0, y: 0 },
    ],
    loserMoves: [
      { at: BURST, x: 4, y: 0 },
      { at: BURST + 80, x: 5, y: 0 },
    ],
  };
}

/**
 * Mei Lin, Centerline Collapse: chain punches down the middle of the body, head to belly,
 * each leaving a jade mark; cracks spread from the marks across the whole silhouette,
 * and it breaks into jade shards that fly apart and fall.
 */
function centerlineCollapse({ g, loserId }: Input): FinisherReel {
  const reel = new Reel();
  const { hand, top, ground } = g;
  const ys = Array.from({ length: 12 }, (_, i) => Math.round(lerp(top + 8, ground - 22, i / 11)));
  const times = ys.map((_, i) => 80 + i * 70);
  const CRACK = 900;
  const SHATTER = 1300;
  const body = loserPixels(g, loserId);
  const inBody = new Set(body.map(([x, y]) => `${x},${y}`));
  ys.forEach((y, i) => {
    const t = times[i]!;
    const x = bodyAt(g, y);
    reel.frame(t - F, F, (cv) => {
      const mid = lerp(hand.x, x, 0.5);
      line(cv, { x: hand.x, y: lerp(hand.y, y, 0.5) }, { x: mid, y }, 2, S);
      fist(cv, mid, y, 'fading');
    });
    reel.frame(t, F, (cv) => {
      line(cv, { x: x - 12, y }, { x: x - 5, y }, 2, C);
      fist(cv, x - 3, y, 'lit');
      twinkle(cv, { x: x + 1, y }, 3, C);
    });
    // A jade mark stays where each punch landed.
    reel.frame(t + F, SHATTER - t - F, (cv) => rect(cv, x, y - 1, 2, 2, C));
  });
  // Cracks spread into the body from every mark, only where the body is.
  const cracks = ys.flatMap((y, i) =>
    [-1, 1].map((side) => crackPath({ x: bodyAt(g, y) + 1, y }, side * (25 + 40 * hash(i * 2 + (side > 0 ? 1 : 0))), 30, 60 + i * 2 + (side > 0 ? 1 : 0))),
  );
  const crackedTo = (cv: PixelCanvas, len: number) => {
    const raw = new PixelCanvas();
    for (const pts of cracks) polyline(raw, partOf(pts, len), 1, W);
    for (const [x, y] of raw.pixels()) if (inBody.has(`${x},${y}`)) cv.set(x, y, C);
  };
  [6, 11, 16, 22, 30].forEach((len, i) => reel.frame(CRACK + i * 80, 80, (cv) => crackedTo(cv, len)));
  // The shatter: the silhouette as shards, each pixel belonging to its nearest seed.
  const xs = body.map(([x]) => x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const seeds: Pt[] = [];
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 3; i++) {
      const n = j * 3 + i;
      seeds.push({ x: lerp(x0, x1, (i + 0.2 + 0.6 * hash(n + 80)) / 3), y: lerp(top, ground, (j + 0.2 + 0.6 * hash(n + 99)) / 6) });
    }
  }
  const shardOf = new Map<string, number>();
  for (const [x, y] of body) {
    let best = 0;
    let bestD = Infinity;
    seeds.forEach((s, n) => {
      const d = (s.x - x - 0.5) ** 2 + (s.y - y - 0.5) ** 2;
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    });
    shardOf.set(`${x},${y}`, best);
  }
  const edge = (x: number, y: number) => {
    const n = shardOf.get(`${x},${y}`);
    return [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([dx, dy]) => {
      const m = shardOf.get(`${x + dx!},${y + dy!}`);
      return m !== undefined && m !== n;
    });
  };
  const centre = { x: (x0 + x1) / 2, y: (top + ground) / 2 };
  const shards = (cv: PixelCanvas, i: number) => {
    for (const [x, y] of body) {
      const n = shardOf.get(`${x},${y}`)!;
      const s = seeds[n]!;
      const d = Math.max(1, Math.hypot(s.x - centre.x, s.y - centre.y));
      const speed = 0.8 + hash(n + 120);
      const dx = ((s.x - centre.x) / d) * speed * i + 0.6 * i;
      const dy = ((s.y - centre.y) / d) * speed * i + 0.28 * i * i;
      const lit = n % 2 === 0;
      const c = i === 0 ? (edge(x, y) ? W : lit ? C : S) : i < 5 ? (edge(x, y) ? D : lit ? C : S) : i < 8 ? (lit ? S : D) : D;
      cv.set(x + Math.round(dx), y + Math.round(dy), c);
    }
  };
  reel.frame(SHATTER, 80, (cv) => shards(cv, 0));
  for (let i = 1; i <= 10; i++) reel.frame(SHATTER + 80 + (i - 1) * F, F, (cv) => shards(cv, i));
  return {
    frames: reel.frames,
    still: canvasOf((cv) => {
      shards(cv, 0);
      crackedTo(cv, 30);
    }),
    stillArm: 'throw',
    arms: [{ at: 0, arm: 'rest' }, ...times.flatMap((t): ArmBeat[] => [{ at: t - 40, arm: 'mid' }, { at: t, arm: 'throw' }]), { at: 950, arm: 'mid' }, { at: SHATTER, arm: 'throw' }],
    winnerMoves: [
      { at: 40, x: 2, y: 0 },
      { at: 120, x: 3, y: 0 },
      { at: 950, x: 1, y: 0 },
      { at: 1030, x: 0, y: 0 },
    ],
    loserMoves: [{ at: SHATTER, x: 0, y: 0, hidden: true }],
  };
}

/**
 * Dmitri, Mountain Falls: he grips the collar, lifts the loser high overhead and slams
 * them into the ground, and rings run out along the ground across the whole stage.
 */
function mountainFalls({ g }: Input): FinisherReel {
  const reel = new Reel();
  const { hand, target, ground, feet, top } = g;
  const collar = { x: bodyAt(g, target.y - 8), y: target.y - 8 };
  // Overhead, but not out of the top of the frame once the camera has pushed in.
  const LIFT: ReadonlyArray<readonly [number, number]> = [
    [280, -3],
    [360, -8],
    [440, -14],
    [520, -19],
    [600, -23],
    [680, -26],
  ];
  const SLAM = 900;
  const HIT = 980;
  travelFrames(
    reel,
    (cv, s) => {
      const head = between(hand, collar, s);
      line(cv, hand, head, 1, C);
      line(cv, { x: hand.x, y: hand.y + 3 }, { x: head.x, y: head.y + 3 }, 1, S);
      if (s === 1) twinkle(cv, collar, 2, W);
    },
    6,
  );
  LIFT.forEach(([t, h], i) => {
    const until = LIFT[i + 1]?.[0] ?? SLAM;
    reel.frame(t, until - t, (cv) => {
      twinkle(cv, { x: collar.x, y: collar.y + h }, 2, W);
      if (i < 4) for (const dx of [-6, 0, 6]) line(cv, { x: feet + dx, y: ground + h + 1 }, { x: feet + dx, y: ground + h + 6 }, 1, dx === 0 ? C : S);
    });
  });
  // Down: speed lines over the falling loser's head.
  [
    [SLAM, -18],
    [SLAM + F, -7],
  ].forEach(([t, h]) =>
    reel.frame(t!, F, (cv) => {
      for (const dx of [-9, 0, 9]) line(cv, { x: feet + dx, y: top + h! - 22 }, { x: feet + dx, y: top + h! - 8 }, 1, dx === 0 ? C : S);
    }),
  );
  // The hit: dust both ways, a crack in the ground, and three rings running out.
  const dust = (k: number) => (cv: PixelCanvas) => {
    const spread = [8, 13, 18, 23, 27, 30][k]!;
    const size = [4, 5, 6, 6, 5, 4][k]!;
    const fade = k < 2 ? 0 : k < 4 ? 1 : 2;
    for (const side of [-1, 1]) {
      puff(cv, feet + side * spread, ground - 3, size, fade);
      if (k >= 1 && k <= 3) puff(cv, feet + side * spread * 0.55, ground - 6, size - 1, fade);
    }
  };
  [0, 40, 100, 160, 240, 320].forEach((at, k, all) => reel.frame(HIT + at, (all[k + 1] ?? 400) - at, dust(k)));
  const crack = (cv: PixelCanvas) => polyline(cv, [-16, -9, -3, 4, 10, 16].map((dx, i) => ({ x: feet + dx, y: ground + (i % 2) })), 1, D);
  reel.frame(HIT, ATTACK - HIT, crack);
  const groundRing = (cv: PixelCanvas, j: number) => {
    const rx = 8 + 22 * j;
    ring(cv, feet, ground - 0.5, rx, Math.max(1.5, rx / 7), 1, j < 2 ? W : j < 5 ? C : j < 8 ? S : D);
  };
  [0, 140, 280].forEach((start) => {
    for (let j = 0; j < 10; j++) reel.frame(HIT + start + j * F, F, (cv) => groundRing(cv, j));
  });
  return {
    frames: reel.frames,
    still: canvasOf((cv) => {
      dust(2)(cv);
      crack(cv);
      groundRing(cv, 3);
      groundRing(cv, 6);
    }),
    stillArm: 'throw',
    arms: [
      { at: 0, arm: 'throw' },
      { at: 240, arm: 'high' },
      { at: SLAM, arm: 'throw' },
      { at: 1400, arm: 'rest' },
    ],
    loserMoves: [
      ...LIFT.map(([at, y]) => ({ at, x: 0, y })),
      { at: SLAM, x: 0, y: -18 },
      { at: SLAM + F, x: 0, y: -7 },
      { at: HIT, x: 0, y: 0, sy: 0.85 },
      { at: HIT + 80, x: 0, y: 0, sy: 0.92 },
      { at: HIT + 160, x: 0, y: 0 },
    ],
  };
}

/**
 * Tetsuya, Immovable: stillness, the air drawing in to the palm, then one thrust. The
 * loser is blown clean off the screen and the stage shakes.
 */
function immovable({ g }: Input): FinisherReel {
  const reel = new Reel();
  const { hand, target, ground } = g;
  const HIT = 680;
  const gather = { x: hand.x - 8, y: hand.y };
  for (let i = 0; i < 14; i++) {
    reel.frame(i * F, F, (cv) => {
      const r = 34 - 2 * i;
      for (const a of [110, 160, 210, 260, 310]) line(cv, onCircle(gather, r, a + 3 * i), onCircle(gather, r - 5, a + 3 * i), 1, i < 7 ? S : C);
    });
  }
  // The loser's flight: how far they have gone at each step.
  const FLIGHT: ReadonlyArray<readonly [number, number]> = [
    [720, 14],
    [760, 36],
    [800, 70],
    [840, 115],
    [880, 170],
    [920, 240],
    [960, 320],
  ];
  const palmAt = { x: bodyAt(g, target.y) - 14, y: Math.round(target.y - 11) };
  const palm = (cv: PixelCanvas, key: Readonly<Record<string, number>>) => stamp2(cv, palmAt.x, palmAt.y, PALM, key);
  reel.frame(HIT, F, (cv) => {
    palm(cv, PALM_KEY);
    ring(cv, palmAt.x + 20, target.y, 4, 10, 2, W);
  });
  reel.frame(HIT + F, 1500 - HIT - F, (cv) => palm(cv, PALM_FADED));
  [
    [7, 16, C],
    [10, 22, S],
    [12, 26, D],
  ].forEach(([rx, ry, c], i) => reel.frame(HIT + (i + 1) * F, F, (cv) => ring(cv, palmAt.x + 20, target.y, rx!, ry!, 1, c!)));
  // Speed lines trailing the loser off the screen, then fading.
  const rows = [target.y - 14, target.y, target.y + 14, ground - 20];
  const trail = (cv: PixelCanvas, gone: number, c: number) => {
    rows.forEach((y, i) => line(cv, { x: g.loserBox.x0 + 4 + 6 * (i % 2), y }, { x: g.loserBox.x0 + gone - 2, y }, 1, i % 2 === 0 ? c : D));
  };
  FLIGHT.forEach(([t, gone]) => reel.frame(t, F, (cv) => trail(cv, gone, S)));
  reel.frame(1000, 160, (cv) => trail(cv, 320, D));
  [0, 1, 2].forEach((fade, i) =>
    reel.frame(HIT + F + i * 100, 100, (cv) => {
      for (const dx of [-4, 8, 20]) puff(cv, g.feet + dx + 6 * i, ground - 3, 4, fade);
    }),
  );
  const shakes: ReadonlyArray<readonly [number, number]> = [
    [3, 1],
    [-3, -1],
    [3, 0],
    [-2, 1],
    [2, -1],
    [-2, 0],
    [1, 1],
    [-1, 0],
    [1, 0],
    [0, 0],
  ];
  return {
    frames: reel.frames,
    still: canvasOf((cv) => {
      palm(cv, PALM_KEY);
      ring(cv, palmAt.x + 20, target.y, 7, 16, 1, C);
      trail(cv, 120, S);
    }),
    stillArm: 'throw',
    arms: [
      { at: 0, arm: 'rest' },
      { at: 560, arm: 'mid' },
      { at: 640, arm: 'throw' },
      { at: 1580, arm: 'rest' },
    ],
    winnerMoves: [
      { at: 560, x: -2, y: 0 },
      { at: 640, x: 4, y: 0 },
      { at: HIT, x: 6, y: 0 },
      { at: 1500, x: 3, y: 0 },
      { at: 1580, x: 0, y: 0 },
    ],
    loserMoves: [...FLIGHT.map(([at, x]) => ({ at, x, y: 0 })), { at: 1000, x: 320, y: 0, hidden: true }],
    shake: shakes.map(([x, y], i) => ({ at: HIT + i * F, x, y })),
  };
}

/**
 * Ravi, Coil of the Serpent: a low spiralling lunge. An orange ribbon slithers along the
 * ground, coils up round the loser from the feet to the chest, draws tight and snaps shut.
 */
function coilOfTheSerpent({ g }: Input): FinisherReel {
  const reel = new Reel();
  const { hand, ground, feet, target } = g;
  const LUNGE = 10;
  const COIL = 480;
  const TIGHT = 1000;
  const SNAP = 1160;
  const from = { x: hand.x + LUNGE - 6, y: ground - 12 };
  const base = { x: feet - 6, y: ground - 4 };
  const path = (s: number): Pt => ({ x: lerp(from.x, base.x, s), y: lerp(from.y, base.y, s) + 4 * Math.sin(4 * Math.PI * s) * (1 - s) });
  travelFrames(
    reel,
    (cv, s) => {
      const pts = Array.from({ length: 17 }, (_, i) => path(lerp(Math.max(0, s - 0.5), s, i / 16)));
      polyline(cv, pts.map((p) => ({ x: p.x, y: p.y + 1 })), 3, D);
      polyline(cv, pts, 3, C);
      const head = round(path(s));
      rect(cv, head.x - 1, head.y - 1, 3, 3, C);
      cv.set(head.x + 2, head.y, W);
    },
    COIL / F,
  );
  // The coil: a helix round the loser's middle, seen side on. Its near side is bright
  // and thick, its far side, behind the body, thin and dark.
  const chest = target.y - 6;
  const axis = feet;
  const coil = (cv: PixelCanvas, upTo: number, squeeze: number, near: number, far: number) => {
    const n = Math.ceil(120 * upTo);
    let prev: Pt | null = null;
    for (let i = 0; i <= n; i++) {
      const u = i / 120;
      const y = lerp(ground - 3, chest, u);
      const half = Math.min(20, Math.max(6, axis - bodyAt(g, y) + 2)) * squeeze;
      const theta = u * 2 * Math.PI * 4.5;
      const p = { x: axis - half * Math.cos(theta), y: y + 2 * Math.sin(theta) };
      if (prev) {
        if (Math.sin(theta) >= 0) line(cv, prev, p, 2, near);
        else line(cv, prev, p, 1, far);
      }
      prev = p;
    }
  };
  for (let i = 0; i < 13; i++) reel.frame(COIL + i * F, F, (cv) => coil(cv, (i + 1) / 13, 1, C, D));
  reel.frame(TIGHT, 80, (cv) => coil(cv, 1, 0.8, C, S));
  reel.frame(TIGHT + 80, 80, (cv) => coil(cv, 1, 0.62, W, S));
  // The snap: the coil closes into one band round the chest, and the fangs bite.
  const band = { x: bodyAt(g, chest), y: chest };
  const fangs = (cv: PixelCanvas, w: number, c: number) => {
    for (const dy of [-4, 0]) line(cv, { x: band.x - 3, y: band.y + dy - 1 }, { x: band.x + 3, y: band.y + dy + 5 }, w, c);
  };
  reel.frame(SNAP, F, (cv) => {
    ring(cv, axis, chest, axis - band.x + 2, 3, 2, W);
    fangs(cv, 2, C);
    for (const a of [200, 240, 120, 160]) line(cv, onCircle(band, 6, a), onCircle(band, 11, a), 1, C);
  });
  reel.frame(SNAP + F, F, (cv) => {
    ring(cv, axis, chest, axis - band.x + 2, 3, 2, C);
    fangs(cv, 2, C);
  });
  reel.frame(SNAP + 2 * F, 80, (cv) => {
    ring(cv, axis, chest, axis - band.x + 2, 3, 1, S);
    fangs(cv, 1, S);
  });
  reel.frame(SNAP + 2 * F + 80, 240, (cv) => coil(cv, 1, 0.62, S, D));
  reel.frame(SNAP + 2 * F + 320, 200, (cv) => coil(cv, 1, 0.62, D, D));
  return {
    frames: reel.frames,
    still: canvasOf((cv) => {
      coil(cv, 1, 0.7, C, D);
      fangs(cv, 2, C);
    }),
    stillArm: 'throw',
    arms: [
      { at: 0, arm: 'mid' },
      { at: 80, arm: 'throw' },
      { at: SNAP, arm: 'high' },
      { at: 1300, arm: 'mid' },
      { at: 1460, arm: 'rest' },
    ],
    winnerMoves: [
      { at: 80, x: 3, y: 0, sy: 0.94 },
      { at: 160, x: 7, y: 0, sy: 0.9 },
      { at: 240, x: LUNGE, y: 0, sy: 0.9 },
      { at: 1240, x: LUNGE, y: 0 },
      { at: 1320, x: 5, y: 0 },
      { at: 1400, x: 0, y: 0 },
    ],
    loserMoves: [
      { at: SNAP, x: 0, y: -2, sy: 0.94 },
      { at: SNAP + 80, x: 0, y: -1, sy: 0.97 },
      { at: SNAP + 160, x: 0, y: 0 },
    ],
  };
}

/** Each fighter's finisher, by fighter id. */
export const FINISHER_REELS: Readonly<Record<string, (input: Input) => FinisherReel>> = Object.freeze({
  rei: thousandFists,
  nok: ruinOfTheRam,
  ana: wheelOfTheMoon,
  jiwoo: stormOfNine,
  meilin: centerlineCollapse,
  dmitri: mountainFalls,
  tetsuya: immovable,
  ravi: coilOfTheSerpent,
});

/* -------------------------------------------------------------- sequence */

/** A finisher laid into the whole sequence, in ms from its start. */
export type FinisherScript = Readonly<{
  palette: readonly string[];
  frames: readonly FxFrame[];
  /** Steps the two fighters' boxes take, from 0 to `end`. */
  winnerMoves: readonly FxMove[];
  loserMoves: readonly FxMove[];
  /** The winner's arm, from 0 on, ending in the victory pose. */
  arms: readonly ArmBeat[];
  /** The stage shake, if the finisher has one. */
  shake: readonly ShakeStep[];
  /** When it is over: FINISHER_TIMING.end, or FINISHER_SHORT.end under reduced motion. */
  end: number;
}>;

export type FinisherOptions = Readonly<{
  /** The short version, for reduced motion. */
  reduced?: boolean;
  /** How far the loser must drop, in sprite pixels, to be out of frame. */
  dropBy?: number;
}>;

const REST: FxMove = Object.freeze({ at: 0, x: 0, y: 0 });

/** The winner's finisher against the loser, `gap` sprite pixels apart, as the whole sequence. */
export function finisherScript(winnerId: string, loserId: string, gap: number, options: FinisherOptions = {}): FinisherScript {
  const draw = FINISHER_REELS[winnerId];
  if (!draw) throw new Error(`No finisher for fighter "${winnerId}"`);
  const reel = draw({ g: fxGeometry(winnerId, loserId, gap), loserId });
  const palette = effectPalette(entryById(winnerId).fighter.special.color);
  if (options.reduced) {
    const { out, end } = FINISHER_SHORT;
    return Object.freeze({
      palette,
      end,
      frames: Object.freeze([{ at: 0, dur: out, canvas: reel.still }]),
      winnerMoves: [],
      loserMoves: [REST, { at: out, x: 0, y: 0, hidden: true }, { at: end, x: 0, y: 0, hidden: true }],
      arms: [
        { at: 0, arm: reel.stillArm },
        { at: out, arm: 'win' as const },
      ],
      shake: [],
    });
  }
  const T = FINISHER_TIMING;
  const shift = <X extends { at: number }>(xs: readonly X[] | undefined): X[] => (xs ?? []).map((x) => ({ ...x, at: x.at + T.attack }));
  const winner: FxMove[] = [REST, ...shift(reel.winnerMoves)];
  winner.push({ ...winner[winner.length - 1]!, at: T.end });
  const loser: FxMove[] = [REST, ...shift(reel.loserMoves)];
  const last = loser[loser.length - 1]!;
  if (!last.hidden) {
    // Down and out of the frame, gathering speed.
    const by = Math.max(SPRITE.h, Math.round(options.dropBy ?? 2 * SPRITE.h));
    [0.04, 0.12, 0.25, 0.45, 0.7, 1].forEach((f, i) => loser.push({ ...last, at: T.drop + i * 60, y: last.y + Math.round(f * by) }));
    loser.push({ ...last, at: T.drop + 360, y: last.y + by, hidden: true });
  }
  loser.push({ ...loser[loser.length - 1]!, at: T.end });
  return Object.freeze({
    palette,
    end: T.end,
    frames: Object.freeze(shift(reel.frames).sort((a, b) => a.at - b.at)),
    winnerMoves: winner,
    loserMoves: loser,
    arms: [{ at: 0, arm: 'rest' as const }, ...shift(reel.arms), { at: T.pose, arm: 'win' as const }],
    shake: shift(reel.shake),
  });
}
