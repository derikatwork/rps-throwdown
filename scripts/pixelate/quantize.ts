// Pure pixel-art steps for the generator (npm run pixelate). No DOM: the browser page
// rasterizes the vector art and hands these functions plain RGBA buffers, so every
// step here can be unit tested.
//
// Fighters: majority vote per block (crisp edges, no anti-aliasing), the fighter's own
// colours, then a dark outline, a rim light from the upper left and a shade on the
// lower right, which is how 16-bit sprites were hand-shaded.
// Stages: a small palette in 15-bit colour, and 2×2 dither patterns between close
// colours where a gradient needs them.

export type RGB = readonly [number, number, number];

/** Bump when a change here alters the output, so the data counts as stale until regenerated. */
export const GENERATOR_VERSION = 2;

/** A 64-bit string hash (two 32-bit FNV-1a lanes), the same in the browser and in Node. */
export function hashString(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

/** A pixel grid: -1 is transparent, anything else indexes a palette or fill list. */
export type Grid = { w: number; h: number; px: Int32Array };

export function grid(w: number, h: number, fill = -1): Grid {
  return { w, h, px: new Int32Array(w * h).fill(fill) };
}

export function at(g: Grid, x: number, y: number): number {
  return x < 0 || y < 0 || x >= g.w || y >= g.h ? -1 : (g.px[y * g.w + x] as number);
}

/* ---------------------------------------------------------------- colour */

export function parseHex(hex: string): RGB {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Expected #rrggbb, got ${hex}`);
  const n = parseInt(m[1] as string, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex(c: RGB, alpha?: number): string {
  const h = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${h(c[0])}${h(c[1])}${h(c[2])}${alpha === undefined || alpha >= 1 ? '' : h(alpha * 255)}`;
}

/** 5 bits a channel, the colour depth of the 16-bit consoles. */
export function to15(c: RGB): RGB {
  const q = (v: number) => Math.round((Math.round((v / 255) * 31) * 255) / 31);
  return [q(c[0]), q(c[1]), q(c[2])];
}

export function dist2(a: RGB, b: RGB): number {
  // Weighted toward green, which the eye is most sensitive to.
  return 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2;
}

export function luma(c: RGB): number {
  return (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
}

export function nearest(c: RGB, palette: readonly RGB[]): number {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const d = dist2(c, palette[i] as RGB);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

/** Collects the colours one sprite sheet uses, deduplicated after the 15-bit snap. */
export class PaletteBuilder {
  readonly colours: RGB[] = [];
  private readonly byHex = new Map<string, number>();

  index(c: RGB): number {
    const snapped = to15(c);
    const key = toHex(snapped);
    const found = this.byHex.get(key);
    if (found !== undefined) return found;
    this.colours.push(snapped);
    this.byHex.set(key, this.colours.length - 1);
    return this.colours.length - 1;
  }

  hex(): string[] {
    return this.colours.map((c) => toHex(c));
  }
}

/* --------------------------------------------------------------- fighters */

/**
 * Downsample an S× render to one pixel per S×S block by majority vote over the
 * fighter's own colours. A block is transparent when most of it is.
 */
export function majorityGrid(data: Uint8ClampedArray, w: number, h: number, s: number, base: readonly RGB[], clearShare = 0.55): Grid {
  const out = grid(w, h);
  const stride = w * s;
  const counts = new Int32Array(base.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      counts.fill(0);
      let clear = 0;
      for (let sy = 0; sy < s; sy++) {
        for (let sx = 0; sx < s; sx++) {
          const i = ((y * s + sy) * stride + (x * s + sx)) * 4;
          if ((data[i + 3] as number) < 128) {
            clear++;
            continue;
          }
          const k = nearest([data[i] as number, data[i + 1] as number, data[i + 2] as number], base);
          counts[k] = (counts[k] as number) + 1;
        }
      }
      if (clear > s * s * clearShare) continue;
      let best = 0;
      for (let k = 1; k < counts.length; k++) if ((counts[k] as number) > (counts[best] as number)) best = k;
      out.px[y * w + x] = best;
    }
  }
  return out;
}

/** A pixel whose four neighbours all agree on something else takes their value. */
export function removeLonePixels(g: Grid): Grid {
  const out = { w: g.w, h: g.h, px: g.px.slice() };
  for (let y = 1; y < g.h - 1; y++) {
    for (let x = 1; x < g.w - 1; x++) {
      const n = at(g, x, y - 1);
      if (n === at(g, x, y + 1) && n === at(g, x - 1, y) && n === at(g, x + 1, y) && n !== at(g, x, y)) out.px[y * g.w + x] = n;
    }
  }
  return out;
}

export type Tone = 'outline' | 'light' | 'shade';

/** The derived tones a sprite is shaded with. Near-black stays near-black for outlines. */
export function tone(c: RGB, kind: Tone): RGB {
  if (kind === 'outline') return luma(c) < 0.18 ? [12, 10, 16] : [c[0] * 0.28, c[1] * 0.28, c[2] * 0.28];
  if (kind === 'light') return [c[0] + (255 - c[0]) * 0.28, c[1] + (255 - c[1]) * 0.28, c[2] + (255 - c[2]) * 0.28];
  return [c[0] * 0.78, c[1] * 0.78, c[2] * 0.78];
}

export type ShadeOptions = Readonly<{
  /** Leave the outline off within this radius of a point (the shoulder an arm hangs from). */
  joint?: Readonly<{ x: number; y: number; r: number }>;
}>;

/**
 * Pad by one pixel, outline the shape in a dark version of the colour it wraps, and
 * light its upper-left edges and shade its lower-right ones. `base` are the colours the
 * grid indexes; the result indexes `palette`.
 */
export function shadeSprite(g: Grid, base: readonly RGB[], palette: PaletteBuilder, opts: ShadeOptions = {}): Grid {
  const w = g.w + 2;
  const h = g.h + 2;
  const out = grid(w, h);
  const src = (x: number, y: number) => at(g, x - 1, y - 1);
  const { joint } = opts;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = src(x, y);
      if (v === -1) {
        if (joint && (x - joint.x) ** 2 + (y - joint.y) ** 2 <= joint.r ** 2) continue;
        const n = [src(x, y - 1), src(x, y + 1), src(x - 1, y), src(x + 1, y)].find((k) => k !== -1);
        if (n !== undefined) out.px[y * w + x] = palette.index(tone(base[n] as RGB, 'outline'));
        continue;
      }
      const c = base[v] as RGB;
      let kind: Tone | null = null;
      if (luma(c) >= 0.2) {
        if (src(x, y - 1) === -1 || src(x - 1, y) === -1) kind = 'light';
        else if (src(x, y + 1) === -1 || src(x + 1, y) === -1) kind = 'shade';
      }
      out.px[y * w + x] = palette.index(kind ? tone(c, kind) : c);
    }
  }
  return out;
}

/** The smallest box holding every opaque pixel, or null for an empty grid. */
export function bounds(g: Grid): { x: number; y: number; w: number; h: number } | null {
  let x0 = g.w;
  let y0 = g.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (g.px[y * g.w + x] === -1) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export function crop(g: Grid, box: { x: number; y: number; w: number; h: number }): Grid {
  const out = grid(box.w, box.h);
  for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) out.px[y * box.w + x] = at(g, box.x + x, box.y + y);
  return out;
}

/* ----------------------------------------------------------------- stages */

/** k-means over a buffer's pixels, seeded evenly along it so the result is repeatable. */
export function kmeans(data: Uint8ClampedArray, k: number, iterations = 12): RGB[] {
  const n = data.length / 4;
  let centres: RGB[] = [];
  for (let j = 0; j < k; j++) {
    const i = Math.floor(((j + 0.5) / k) * n) * 4;
    centres.push([data[i] as number, data[i + 1] as number, data[i + 2] as number]);
  }
  for (let it = 0; it < iterations; it++) {
    const sum = centres.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < data.length; i += 4) {
      const c: RGB = [data[i] as number, data[i + 1] as number, data[i + 2] as number];
      const s = sum[nearest(c, centres)] as number[];
      s[0] = (s[0] as number) + c[0];
      s[1] = (s[1] as number) + c[1];
      s[2] = (s[2] as number) + c[2];
      s[3] = (s[3] as number) + 1;
    }
    centres = centres.map((c, j) => {
      const s = sum[j] as number[];
      return s[3] ? [(s[0] as number) / (s[3] as number), (s[1] as number) / (s[3] as number), (s[2] as number) / (s[3] as number)] : c;
    });
  }
  // Snap to 15-bit and drop the duplicates that can make.
  const seen = new Set<string>();
  return centres.map(to15).filter((c) => {
    const key = toHex(c);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * How a stage pixel is painted: colour `a`, or a 2×2 dither of `a` with `b` where
 * `level` of the 4 cells (1, 2 or 3) take `b`. Level 0 is solid `a`.
 */
export type Fill = Readonly<{ a: number; b: number; level: 0 | 1 | 2 | 3 }>;

/** Which cells of the 2×2 tile take colour `b` at each level, by (x % 2, y % 2). */
export const DITHER_CELLS: Readonly<Record<1 | 2 | 3, ReadonlyArray<readonly [number, number]>>> = Object.freeze({
  1: [[0, 0]],
  2: [[0, 0], [1, 1]],
  3: [[0, 0], [1, 1], [1, 0]],
});

export type StageOptions = Readonly<{
  colours: number;
  /** Only dither between colours closer than this (in dist2 units), so mixes never look noisy. */
  mixDistance: number;
  /** Extra cost of a dither over a solid colour (in dist2 units): solids win near-ties. */
  mixPenalty: number;
}>;

export const STAGE_DEFAULTS: StageOptions = Object.freeze({ colours: 28, mixDistance: 9000, mixPenalty: 160 });

/**
 * Quantize a stage render to a 15-bit palette and a set of fills (solid colours and
 * 2×2 dithers between close colours). Returns the fill index of every pixel.
 */
export function quantizeStage(data: Uint8ClampedArray, w: number, h: number, opts: StageOptions = STAGE_DEFAULTS) {
  const palette = kmeans(data, opts.colours);
  const candidates: { fill: Fill; colour: RGB; penalty: number }[] = palette.map((c, i) => ({ fill: { a: i, b: i, level: 0 }, colour: c, penalty: 0 }));
  for (let i = 0; i < palette.length; i++) {
    for (let j = i + 1; j < palette.length; j++) {
      const a = palette[i] as RGB;
      const b = palette[j] as RGB;
      if (dist2(a, b) > opts.mixDistance) continue;
      for (const level of [1, 2, 3] as const) {
        const t = level / 4;
        candidates.push({ fill: { a: i, b: j, level }, colour: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], penalty: opts.mixPenalty });
      }
    }
  }
  const choice = grid(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const c: RGB = [data[i] as number, data[i + 1] as number, data[i + 2] as number];
      let best = 0;
      let bd = Infinity;
      for (let k = 0; k < candidates.length; k++) {
        const cand = candidates[k] as (typeof candidates)[number];
        const d = dist2(c, cand.colour) + cand.penalty;
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
      choice.px[y * w + x] = best;
    }
  }
  const cleaned = removeLonePixels(choice);
  // Renumber to the fills actually used, solids first in palette order.
  const used = [...new Set(cleaned.px)].sort((p, q) => p - q);
  const remap = new Map(used.map((k, i) => [k, i]));
  const fills = used.map((k) => (candidates[k] as (typeof candidates)[number]).fill);
  const out = grid(w, h);
  for (let i = 0; i < cleaned.px.length; i++) out.px[i] = remap.get(cleaned.px[i] as number) as number;
  return { palette, fills, grid: out };
}

/* --------------------------------------------------------------- overlays */

/** The 4×4 ordered-dither (Bayer) thresholds, 0–15, row-major. */
export const BAYER4: readonly number[] = Object.freeze([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);

export type OverlayAlpha =
  /** Alpha rounded to this many steps (1: each pixel fully there or fully clear). */
  | { kind: 'levels'; levels: number }
  /** Every pixel shown is at alpha `alpha`; fainter areas show fewer of them, in an ordered dither. */
  | { kind: 'dither'; alpha: number };

/**
 * An animated stage layer (a floodlight cone, a petal) on its own: colours from a small
 * palette, alpha by `mode`. Returns hex colours with alpha and the index of each pixel.
 */
export function quantizeOverlay(data: Uint8ClampedArray, w: number, h: number, mode: OverlayAlpha, colours = 3) {
  // Colours from the pixels that are mostly there.
  const solid: number[] = [];
  for (let i = 0; i < data.length; i += 4) if ((data[i + 3] as number) >= 32) solid.push(data[i] as number, data[i + 1] as number, data[i + 2] as number, 255);
  const palette = solid.length ? kmeans(new Uint8ClampedArray(solid), Math.min(colours, solid.length / 4)) : [];
  const keys: string[] = [];
  const byKey = new Map<string, number>();
  const out = grid(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = (data[i + 3] as number) / 255;
      let alpha: number;
      if (mode.kind === 'levels') {
        alpha = Math.round(a * mode.levels) / mode.levels;
      } else {
        const density = Math.min(1, a / mode.alpha);
        alpha = density * 16 > (BAYER4[(y % 4) * 4 + (x % 4)] as number) + 0.5 ? mode.alpha : 0;
      }
      if (alpha === 0 || !palette.length) continue;
      const c = palette[nearest([data[i] as number, data[i + 1] as number, data[i + 2] as number], palette)] as RGB;
      const key = toHex(c, alpha);
      let k = byKey.get(key);
      if (k === undefined) {
        keys.push(key);
        k = keys.length - 1;
        byKey.set(key, k);
      }
      out.px[y * w + x] = k;
    }
  }
  return { colours: keys, grid: out };
}

/* ---------------------------------------------------------------- encoding */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** Characters per colour token for a palette this size (0 is reserved for clear). */
export function tokenWidth(colours: number): 1 | 2 {
  if (colours + 1 <= LETTERS.length) return 1;
  if (colours + 1 <= LETTERS.length ** 2) return 2;
  throw new Error(`Too many colours to encode: ${colours}`);
}

/**
 * Run-length encode a grid, row-major. Each run is a colour token (one or two letters;
 * A is clear, B is index 0, C index 1, ...) then its length in decimal, left out when 1.
 * src/pixel/format.ts decodes it.
 */
export function encodeRuns(g: Grid, width: 1 | 2): string {
  const token = (v: number) => {
    const n = v + 1;
    return width === 1 ? (LETTERS[n] as string) : `${LETTERS[Math.floor(n / LETTERS.length)]}${LETTERS[n % LETTERS.length]}`;
  };
  let out = '';
  let i = 0;
  while (i < g.px.length) {
    const v = g.px[i] as number;
    let j = i + 1;
    while (j < g.px.length && g.px[j] === v) j++;
    out += token(v) + (j - i > 1 ? String(j - i) : '');
    i = j;
  }
  return out;
}
