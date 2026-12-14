// Milestone 4's check, measured on the pixel art the game draws: all eight silhouettes are
// distinct in black, and every fighter is legible on every stage.
import { describe, expect, it } from 'vitest';
import { ROSTER } from '../fighters';
import { STAGES } from '../stages';
import { FIGHTER_SPRITES } from './data/fighters';
import { STAGE_PIXELS } from './data/stages';
import { DITHER_CELLS, decode, type FighterSprites, type PixelImage } from './format';

/** Decodes an image onto a w×h grid of colour indices, -1 where nothing is drawn. */
function onGrid(img: PixelImage, w: number, h: number): Int32Array {
  const px = decode(img);
  const out = new Int32Array(w * h).fill(-1);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const v = px[y * img.w + x]!;
      const [X, Y] = [img.x + x, img.y + y];
      if (v >= 0 && X >= 0 && Y >= 0 && X < w && Y < h) out[Y * w + X] = v;
    }
  }
  return out;
}

/** A fighter as the select screen and the arena first show it: standing, arm at rest, fist. */
function standing(s: FighterSprites): Int32Array {
  const body = onGrid(s.body[0]!, s.w, s.h);
  const arm = onGrid(s.arm.rest.fist, s.w, s.h);
  return body.map((v, i) => (arm[i]! >= 0 ? arm[i]! : v));
}

/* ---------------------------------------------------------------- silhouettes */

/** The filled shape, optionally shrunk by `scale`, a cell filled where most of it is. */
function shape(s: FighterSprites, scale: number): Uint8Array {
  const full = standing(s).map((v) => (v >= 0 ? 1 : 0));
  if (scale === 1) return Uint8Array.from(full);
  const [w, h] = [Math.ceil(s.w / scale), Math.ceil(s.h / scale)];
  const count = new Uint8Array(w * h);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) count[Math.floor(y / scale) * w + Math.floor(x / scale)]! += full[y * s.w + x]!;
  return count.map((n) => (n * 2 >= scale * scale ? 1 : 0));
}

/** Overlap over union: 1 for the same shape, 0 for shapes that never touch. */
function iou(a: Uint8Array, b: Uint8Array): number {
  let [both, either] = [0, 0];
  for (let i = 0; i < a.length; i++) {
    both += a[i]! & b[i]!;
    either += a[i]! | b[i]!;
  }
  return both / either;
}

describe('silhouettes', () => {
  const ids = ROSTER.map((e) => e.fighter.id);
  const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b] as const));

  // Rei and Nok, the pair approved in milestone 2, overlap 0.71; the closest pair now is
  // Dmitri and Tetsuya, two big grapplers, at 0.73 (0.75 at a quarter size).
  it.each([1, 4])('no two fighters share a shape in black, at 1/%i size', (scale) => {
    const shapes = Object.fromEntries(ids.map((id) => [id, shape(FIGHTER_SPRITES[id]!, scale)]));
    for (const [a, b] of pairs) expect(iou(shapes[a]!, shapes[b]!), `${a} and ${b}`).toBeLessThanOrEqual(0.8);
  });
});

/* ----------------------------------------------------------------- legibility */

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const linear = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** CIE L*a*b*, D65, from an sRGB hex colour. */
function lab(hex: string): readonly [number, number, number] {
  const [r, g, b] = rgb(hex).map(linear) as [number, number, number];
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}

/** Every stage pixel's colour in L*a*b*, dithered fills resolved to the colour each pixel shows. */
function stageColours(id: string) {
  const st = STAGE_PIXELS[id]!;
  const grid = onGrid(st.image, st.w, st.h);
  return Array.from(grid, (fill, i) => {
    const f = st.fills[fill]!;
    if (typeof f === 'number') return lab(st.palette[f]!);
    const [x, y] = [i % st.w, Math.floor(i / st.w)];
    const on = DITHER_CELLS[f[2]].some(([cx, cy]) => cx === x % 2 && cy === y % 2);
    return lab(st.palette[on ? f[1] : f[0]]!);
  });
}

type Placement = Readonly<{ where: string; x0: number; y0: number; scale: number; mirror: boolean }>;

/**
 * Where the arena stands each fighter, in stage pixels (arena.css), the player facing right
 * and the opponent mirrored. In a 16:9 frame each sprite is drawn 1:1 with its feet (row 85)
 * on the ground line, 460 / 3 = 153, and 1.5% of the width (4.8 pixels) from the middle.
 * On a portrait phone (a Pixel 7, measured in the browser) the frame crops the stage to
 * columns 99 to 221, and the fighters are drawn at 0.87 to fit its width.
 */
const PLACEMENTS: readonly Placement[] = [
  { where: 'player, 16:9', x0: 93, y0: 68, scale: 1, mirror: false },
  { where: 'opponent, 16:9', x0: 165, y0: 68, scale: 1, mirror: true },
  { where: 'player, phone', x0: 104.4, y0: 79.6, scale: 0.87, mirror: false },
  { where: 'opponent, phone', x0: 161.8, y0: 79.6, scale: 0.87, mirror: true },
];

/** The share of a fighter's pixels that stand out from the stage behind them: ΔE76 ≥ 30. */
function legibility(fighterId: string, stage: ReturnType<typeof stageColours>, { x0, y0, scale, mirror }: Placement): number {
  const s = FIGHTER_SPRITES[fighterId]!;
  const colours = s.palette.map(lab);
  const sprite = standing(s);
  let [drawn, clear] = [0, 0];
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const v = sprite[y * s.w + x]!;
      if (v < 0) continue;
      // The stage pixel under the middle of this sprite pixel.
      const X = Math.floor(x0 + ((mirror ? s.w - 1 - x : x) + 0.5) * scale);
      const Y = Math.floor(y0 + (y + 0.5) * scale);
      const [a, b] = [colours[v]!, stage[Y * 320 + X]!];
      drawn++;
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) >= 30) clear++;
    }
  }
  return clear / drawn;
}

describe('every fighter on every stage', () => {
  // The lowest today is Mei Lin, in navy-black, on the Rooftop Stadium at 0.46 (0.50 on a
  // phone); most are over 0.6. Under 0.4 a fighter starts to melt into the stage behind them.
  it.each(STAGES.map((st) => [st.id]))('%s keeps every fighter clear of the background, on both sides', (stageId) => {
    const stage = stageColours(stageId);
    for (const { fighter } of ROSTER) {
      for (const placement of PLACEMENTS) {
        expect(legibility(fighter.id, stage, placement), `${fighter.id} as ${placement.where}`).toBeGreaterThanOrEqual(0.4);
      }
    }
  });
});
