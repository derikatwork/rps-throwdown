// Milestone 4's check, measured on the pixel art the game draws: all eight silhouettes are
// distinct in black, and every fighter is legible on every stage.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ROSTER } from '../fighters';
import { STAGES } from '../stages';
import { FIGHTER_SPRITES } from './data/fighters';
import { STAGE_PIXELS } from './data/stages';
import { DITHER_CELLS, decode, type FighterSprites, type PixelImage } from './format';
import { PixelFighter, SILHOUETTE } from './PixelArt';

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

/* ---------------------------------------------------- locked, on their own stage */

const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map(linear) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio of two sRGB hex colours. */
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** Every stage pixel's colour as hex, dithered fills resolved to the colour each pixel shows. */
function stageHex(id: string): string[] {
  const st = STAGE_PIXELS[id]!;
  const grid = onGrid(st.image, st.w, st.h);
  return Array.from(grid, (fill, i) => {
    const f = st.fills[fill]!;
    if (typeof f === 'number') return st.palette[f]!;
    const [x, y] = [i % st.w, Math.floor(i / st.w)];
    const on = DITHER_CELLS[f[2]].some(([cx, cy]) => cx === x % 2 && cy === y % 2);
    return st.palette[on ? f[1] : f[0]]!;
  });
}

/**
 * What a sprite's markup draws in one breath frame, standing at rest: a colour per pixel of
 * its grid, or null. It reads the paths the game renders (body, then the arm copy for that
 * frame, rim included), so the test sees what the player sees.
 */
function drawn(html: string, s: FighterSprites, breath: 0 | 1): Array<string | null> {
  const grid = new Array<string | null>(s.w * s.h).fill(null);
  const paint = (markup: string, dy: number) => {
    for (const [, d, fill] of markup.matchAll(/<path[^>]*? d="([^"]*)" fill="([^"]+)"/g)) {
      for (const [, x, y, w, h] of d!.matchAll(/M(-?\d+) (-?\d+)h(\d+)v(\d+)h-\d+z/g)) {
        for (let j = 0; j < Number(h); j++) {
          for (let i = 0; i < Number(w); i++) {
            const [X, Y] = [Number(x) + i, Number(y) + j + dy];
            if (X >= 0 && Y >= 0 && X < s.w && Y < s.h) grid[Y * s.w + X] = fill!;
          }
        }
      }
    }
  };
  paint(new RegExp(`<g class="pfig-body" data-breath="${breath}">(.*?)</g>`).exec(html)![1]!, 0);
  const copy = html.split('<g class="pfig-arms"')[breath + 1]!;
  paint(/<g class="pfig-arm" data-frame="rest">(.*?)<\/g>/.exec(copy)![1]!, breath * s.breathDrop);
  return grid;
}

/** The regions of a drawn grid that `wall` pixels close round (not reaching its edge), 4-connected. */
function enclosed(grid: ReadonlyArray<string | null>, s: FighterSprites, wall: (v: string | null) => boolean): number[][] {
  const seen = new Uint8Array(s.w * s.h);
  const regions: number[][] = [];
  for (let start = 0; start < grid.length; start++) {
    if (wall(grid[start]!) || seen[start]) continue;
    const members = [start];
    seen[start] = 1;
    let open = false;
    for (let k = 0; k < members.length; k++) {
      const [x, y] = [members[k]! % s.w, Math.floor(members[k]! / s.w)];
      if (x === 0 || y === 0 || x === s.w - 1 || y === s.h - 1) open = true;
      for (const [X, Y] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        const j = Y * s.w + X;
        if (X >= 0 && Y >= 0 && X < s.w && Y < s.h && !wall(grid[j]!) && !seen[j]) {
          seen[j] = 1;
          members.push(j);
        }
      }
    }
    if (!open) regions.push(members);
  }
  return regions;
}

/** Where a stage box stands a fighter on their stage, in stage pixels (screens.css, .stage-box-fighter). */
const IN_STAGE_BOX = { x0: 129, y0: 68 };

/**
 * The share of a locked fighter's outline that stands out: of the black pixels' sides that
 * face something else, those where it is 3:1 against the black (WCAG 1.4.11's bar for a
 * shape meant to be read), on the fighter's own stage, where select and the account page
 * show them.
 */
function outlineContrast(entry: (typeof ROSTER)[number], breath: 0 | 1): number {
  const s = FIGHTER_SPRITES[entry.fighter.id]!;
  const stage = stageHex(entry.fighter.stageId);
  const grid = drawn(renderToStaticMarkup(createElement(PixelFighter, { entry, silhouette: true })), s, breath);
  let [sides, clear] = [0, 0];
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      if (grid[y * s.w + x] !== SILHOUETTE.fill) continue;
      for (const [X, Y] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        if (X < 0 || Y < 0 || X >= s.w || Y >= s.h || grid[Y * s.w + X] === SILHOUETTE.fill) continue;
        const next = grid[Y * s.w + X] ?? stage[(IN_STAGE_BOX.y0 + Y) * 320 + IN_STAGE_BOX.x0 + X]!;
        sides++;
        if (contrast(next, SILHOUETTE.fill) >= 3) clear++;
      }
    }
  }
  return clear / sides;
}

describe('a locked fighter', () => {
  it('is drawn in black with a rim on the 15-bit grid, 3:1 or more against the black', () => {
    for (const c of Object.values(SILHOUETTE)) {
      for (const i of [1, 3, 5]) {
        const v = parseInt(c.slice(i, i + 2), 16);
        expect(v, c).toBe(Math.round((Math.round((v / 255) * 31) * 255) / 31));
      }
    }
    expect(contrast(SILHOUETTE.rim, SILHOUETTE.fill)).toBeGreaterThanOrEqual(3);
  });

  // A seam of a pixel or two between an arm and the body is filled black, not dotted with
  // rim; a real gap, such as Mei Lin's arm against her body (14 and 8 pixels), stays open
  // and is rimmed.
  it.each(ROSTER.map((e) => [e.fighter.id, e] as const))('%s has no dots of rim inside the figure, and keeps its real gaps', (_, entry) => {
    const s = FIGHTER_SPRITES[entry.fighter.id]!;
    const locked = renderToStaticMarkup(createElement(PixelFighter, { entry, silhouette: true }));
    const colour = renderToStaticMarkup(createElement(PixelFighter, { entry }));
    for (const breath of [0, 1] as const) {
      const grid = drawn(locked, s, breath);
      for (const gap of enclosed(grid, s, (v) => v === SILHOUETTE.fill)) expect(gap.length, `breath ${breath}: a gap in the black`).toBeGreaterThan(4);
      for (const gap of enclosed(drawn(colour, s, breath), s, (v) => v !== null)) {
        if (gap.length > 4) expect(gap.filter((i) => grid[i] === SILHOUETTE.fill), `breath ${breath}: a ${gap.length}-pixel gap`).toEqual([]);
      }
    }
  });

  // Black alone left Ji-woo's outline at 1.19:1 on Neon District, and Mei Lin, Tetsuya and
  // Dmitri under 3:1 on theirs (review ART-6). With the rim, every side of the outline is
  // clear on every fighter's stage.
  it.each(ROSTER.map((e) => [e.fighter.id, e] as const))('%s reads on their own stage, in both breath frames', (_, entry) => {
    for (const breath of [0, 1] as const) expect(outlineContrast(entry, breath), `breath ${breath}`).toBeGreaterThanOrEqual(0.95);
  });
});
