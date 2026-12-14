// The generator's pure steps, on small hand-made buffers.
import { describe, expect, it } from 'vitest';
import { decode } from '../../src/pixel/format';
import {
  BAYER4,
  DITHER_CELLS,
  PaletteBuilder,
  at,
  bounds,
  crop,
  encodeRuns,
  grid,
  hashString,
  majorityGrid,
  parseHex,
  quantizeOverlay,
  quantizeStage,
  removeLonePixels,
  shadeSprite,
  to15,
  toHex,
  tokenWidth,
  type Grid,
  type RGB,
} from './quantize';
import { DITHER_CELLS as RUNTIME_DITHER_CELLS } from '../../src/pixel/format';

/** An RGBA buffer from a function of (x, y). */
function rgba(w: number, h: number, f: (x: number, y: number) => readonly [number, number, number, number]): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(f(x, y), (y * w + x) * 4);
  return d;
}

function fromRows(rows: string[]): Grid {
  const g = grid(rows[0]!.length, rows.length);
  rows.forEach((r, y) => [...r].forEach((c, x) => (g.px[y * g.w + x] = c === '.' ? -1 : Number(c))));
  return g;
}

describe('colour', () => {
  it('snaps to 15-bit colour: 32 levels a channel', () => {
    const levels = new Set<number>();
    for (let v = 0; v < 256; v++) levels.add(to15([v, v, v])[0]);
    expect(levels.size).toBe(32);
    expect(to15([0, 0, 0])).toEqual([0, 0, 0]);
    expect(to15([255, 255, 255])).toEqual([255, 255, 255]);
  });

  it('round-trips hex, with alpha when it is below 1', () => {
    expect(toHex(parseHex('#a1b2c3'))).toBe('#a1b2c3');
    expect(toHex([255, 0, 0], 0.6)).toBe('#ff000099');
    expect(() => parseHex('red')).toThrow();
  });

  it('deduplicates palette colours after the snap', () => {
    const p = new PaletteBuilder();
    expect(p.index([100, 100, 100])).toBe(0);
    expect(p.index([101, 101, 101])).toBe(0);
    expect(p.index([200, 10, 10])).toBe(1);
    expect(p.hex()).toHaveLength(2);
  });

  it('hashes strings the same way every time, and differently for different text', () => {
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
    expect(hashString('')).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('fighter sprites', () => {
  const red: RGB = [200, 40, 40];
  const blue: RGB = [40, 40, 200];

  it('votes each block to its majority colour, with no blending at the edges', () => {
    // A 2×1 sprite at 4×: the left block is 10 red and 6 blue pixels, the right all blue.
    const data = rgba(8, 4, (x, y) => (x < 4 && y * 4 + x < 10 ? [200, 40, 40, 255] : [40, 40, 200, 255]));
    const g = majorityGrid(data, 2, 1, 4, [red, blue]);
    expect([...g.px]).toEqual([0, 1]);
  });

  it('leaves a block clear when most of it is transparent', () => {
    const data = rgba(4, 4, (x) => (x === 0 ? [200, 40, 40, 255] : [0, 0, 0, 0]));
    expect([...majorityGrid(data, 1, 1, 4, [red]).px]).toEqual([-1]);
  });

  it('removes a lone pixel whose four neighbours agree', () => {
    const g = removeLonePixels(fromRows(['000', '010', '000']));
    expect(at(g, 1, 1)).toBe(0);
  });

  it('outlines in a dark tone, lights the upper left and shades the lower right', () => {
    const light: RGB = [200, 180, 160];
    const palette = new PaletteBuilder();
    const g = shadeSprite(fromRows(['000', '000', '000']), [light], palette);
    expect([g.w, g.h]).toEqual([5, 5]);
    const colour = (x: number, y: number) => palette.colours[at(g, x, y)]!;
    const lum = (c: RGB) => c[0] + c[1] + c[2];
    expect(at(g, 0, 0)).toBe(-1); // corners stay clear
    expect(lum(colour(2, 0))).toBeLessThan(lum(light) / 2); // outline
    expect(lum(colour(1, 1))).toBeGreaterThan(lum(light)); // rim light
    expect(lum(colour(3, 3))).toBeLessThan(lum(light)); // shade
    expect(colour(2, 2)).toEqual(to15(light)); // the middle keeps its colour
  });

  it('leaves the outline off around a joint', () => {
    const palette = new PaletteBuilder();
    const g = shadeSprite(fromRows(['0']), [[200, 180, 160]], palette, { joint: { x: 0, y: 1, r: 1 } });
    expect(at(g, 0, 1)).toBe(-1);
    expect(at(g, 2, 1)).not.toBe(-1);
  });

  it('crops to the opaque pixels', () => {
    const g = fromRows(['....', '.01.', '....']);
    const box = bounds(g)!;
    expect(box).toEqual({ x: 1, y: 1, w: 2, h: 1 });
    expect([...crop(g, box).px]).toEqual([0, 1]);
    expect(bounds(fromRows(['..']))).toBeNull();
  });
});

describe('stages', () => {
  it('keeps flat colours solid and dithers only between close colours', () => {
    // Left half a smooth dark-to-mid blue ramp, right half flat orange.
    const w = 32;
    const h = 8;
    const data = rgba(w, h, (x) => (x < 16 ? [20, 30, 60 + x * 6, 255] : [240, 140, 40, 255]));
    const { palette, fills, grid: g } = quantizeStage(data, w, h, { colours: 4, mixDistance: 9000, mixPenalty: 160 });
    for (let x = 16; x < w; x++) for (let y = 0; y < h; y++) expect(fills[at(g, x, y)]!.level).toBe(0);
    for (const f of fills) {
      expect(f.a).toBeLessThan(palette.length);
      expect(f.b).toBeLessThan(palette.length);
      if (f.level === 0) continue;
      const [a, b] = [palette[f.a]!, palette[f.b]!];
      expect(2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2).toBeLessThanOrEqual(9000);
    }
  });

  it('shares its dither cells with the game', () => {
    expect(DITHER_CELLS).toEqual(RUNTIME_DITHER_CELLS);
    expect(BAYER4.slice().sort((p, q) => p - q)).toEqual([...Array(16).keys()]);
  });
});

describe('overlays', () => {
  it('rounds alpha to the given number of steps', () => {
    const data = rgba(4, 1, (x) => [255, 240, 210, [0, 60, 130, 255][x]!]);
    const { colours, grid: g } = quantizeOverlay(data, 4, 1, { kind: 'levels', levels: 2 });
    expect(at(g, 0, 0)).toBe(-1);
    expect(at(g, 1, 0)).toBe(-1); // 24% rounds down to clear
    expect(colours[at(g, 2, 0)]).toMatch(/^#[0-9a-f]{6}80$/);
    expect(colours[at(g, 3, 0)]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('dithers faint areas: fewer pixels, all at one alpha', () => {
    const faint = quantizeOverlay(rgba(8, 8, () => [255, 255, 255, 40]), 8, 8, { kind: 'dither', alpha: 0.6 });
    const strong = quantizeOverlay(rgba(8, 8, () => [255, 255, 255, 140]), 8, 8, { kind: 'dither', alpha: 0.6 });
    const count = (g: Grid) => [...g.px].filter((v) => v >= 0).length;
    expect(count(faint.grid)).toBeGreaterThan(0);
    expect(count(strong.grid)).toBeGreaterThan(count(faint.grid));
    expect(count(strong.grid)).toBeLessThan(64);
    expect(new Set([...faint.colours, ...strong.colours])).toEqual(new Set(['#ffffff99']));
  });
});

describe('run-length encoding', () => {
  it('round-trips through the game decoder, with one- and two-letter colour tokens', () => {
    const g = fromRows(['..000111..', '0000000000', '.........9']);
    for (const width of [1, 2] as const) {
      const runs = encodeRuns(g, width);
      expect([...decode({ x: 0, y: 0, w: g.w, h: g.h, cw: width, runs })]).toEqual([...g.px]);
    }
    expect(encodeRuns(fromRows(['0000']), 1)).toBe('B4');
  });

  it('picks the token width from the palette size', () => {
    expect(tokenWidth(51)).toBe(1);
    expect(tokenWidth(52)).toBe(2);
    expect(() => tokenWidth(52 * 52)).toThrow();
  });

  it('encodes large palettes with two-letter tokens', () => {
    const g = grid(1, 1, 300);
    expect([...decode({ x: 0, y: 0, w: 1, h: 1, cw: 2, runs: encodeRuns(g, 2) })]).toEqual([300]);
  });
});
