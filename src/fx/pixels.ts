// A small pixel canvas for effects. Effects are drawn the way the sprites are: whole
// pixels in a few colours, turned into SVG paths (one per colour), never raster images.
// Pure TypeScript with no DOM, so every frame of every effect can be checked in tests.

export type Pt = Readonly<{ x: number; y: number }>;
export type Box = Readonly<{ x0: number; y0: number; x1: number; y1: number }>;

/** Effects may reach a little past their sprites, but never this far. */
const SPAN = 2048;
const OFFSET = 512;

/** A sparse grid of coloured pixels. A later pixel replaces an earlier one. */
export class PixelCanvas {
  private readonly px = new Map<number, number>();

  /** Colour the pixel that contains the point (x, y). */
  set(x: number, y: number, c: number): void {
    const ix = Math.floor(x) + OFFSET;
    const iy = Math.floor(y) + OFFSET;
    if (ix < 0 || iy < 0 || ix >= SPAN || iy >= SPAN) return;
    this.px.set(iy * SPAN + ix, c);
  }

  get size(): number {
    return this.px.size;
  }

  *pixels(): IterableIterator<readonly [x: number, y: number, c: number]> {
    for (const [key, c] of this.px) yield [(key % SPAN) - OFFSET, Math.floor(key / SPAN) - OFFSET, c];
  }

  has(x: number, y: number): boolean {
    return this.px.has((Math.floor(y) + OFFSET) * SPAN + Math.floor(x) + OFFSET);
  }

  /** Copy another canvas over this one. */
  draw(other: PixelCanvas): void {
    for (const [key, c] of other.px) this.px.set(key, c);
  }

  /** The smallest box holding every pixel, edges inclusive of the last pixel's far side. */
  box(): Box | null {
    if (this.px.size === 0) return null;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of this.pixels()) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x + 1 > x1) x1 = x + 1;
      if (y + 1 > y1) y1 = y + 1;
    }
    return { x0, y0, x1, y1 };
  }

  /** The centre of mass of the pixels. */
  centroid(): Pt | null {
    if (this.px.size === 0) return null;
    let sx = 0;
    let sy = 0;
    for (const [x, y] of this.pixels()) {
      sx += x + 0.5;
      sy += y + 0.5;
    }
    return { x: sx / this.px.size, y: sy / this.px.size };
  }

  /**
   * SVG path data per colour: each row's runs as rectangles, with a run that repeats
   * the one directly above it merged into it, as the sprite paths are.
   */
  paths(): Array<readonly [colour: number, d: string]> {
    const rows = new Map<number, Array<readonly [number, number]>>();
    for (const [x, y, c] of this.pixels()) {
      let row = rows.get(y);
      if (!row) rows.set(y, (row = []));
      row.push([x, c]);
    }
    type Rect = { x: number; y: number; w: number; h: number; c: number };
    const rects: Rect[] = [];
    let open = new Map<string, Rect>();
    let lastY = -Infinity;
    for (const y of [...rows.keys()].sort((a, b) => a - b)) {
      const row = rows.get(y)!.sort((a, b) => a[0] - b[0]);
      const next = new Map<string, Rect>();
      const above = y === lastY + 1 ? open : new Map<string, Rect>();
      for (let i = 0; i < row.length; ) {
        const [x, c] = row[i]!;
        let j = i + 1;
        while (j < row.length && row[j]![0] === x + (j - i) && row[j]![1] === c) j++;
        const w = j - i;
        const key = `${x},${w},${c}`;
        const r = above.get(key);
        if (r) {
          r.h++;
          next.set(key, r);
        } else {
          const fresh = { x, y, w, h: 1, c };
          rects.push(fresh);
          next.set(key, fresh);
        }
        i = j;
      }
      open = next;
      lastY = y;
    }
    const byColour = new Map<number, string>();
    for (const r of rects) byColour.set(r.c, `${byColour.get(r.c) ?? ''}M${r.x} ${r.y}h${r.w}v${r.h}h-${r.w}z`);
    return [...byColour.entries()].sort((a, b) => a[0] - b[0]);
  }
}

/* -------------------------------------------------------------- shapes */

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** The point at `deg` degrees round a circle. Angles run clockwise on screen, from +x. */
export function onCircle(c: Pt, r: number, deg: number): Pt {
  return { x: c.x + r * Math.cos(rad(deg)), y: c.y + r * Math.sin(rad(deg)) };
}

export function rect(cv: PixelCanvas, x: number, y: number, w: number, h: number, c: number): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cv.set(x + i, y + j, c);
}

/** Every pixel whose centre lies inside the ellipse. */
export function ellipse(cv: PixelCanvas, cx: number, cy: number, rx: number, ry: number, c: number): void {
  if (rx <= 0 || ry <= 0) return;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) cv.set(x, y, c);
    }
  }
}

export const disc = (cv: PixelCanvas, p: Pt, r: number, c: number) => ellipse(cv, p.x, p.y, r, r, c);

/** An elliptical ring `t` pixels thick, measured inward from the edge. */
export function ring(cv: PixelCanvas, cx: number, cy: number, rx: number, ry: number, t: number, c: number): void {
  const ix = rx - t;
  const iy = ry - t;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const px = x + 0.5 - cx;
      const py = y + 0.5 - cy;
      const outer = (px / rx) ** 2 + (py / ry) ** 2;
      const inner = ix > 0 && iy > 0 ? (px / ix) ** 2 + (py / iy) ** 2 : Infinity;
      if (outer <= 1 && inner > 1) cv.set(x, y, c);
    }
  }
}

/**
 * A band of a circle, `t` pixels wide and centred on radius r, from angle a0 to a1
 * (degrees, a0 < a1, either may pass 360). `every` > 1 leaves gaps: a dashed arc.
 */
export function arc(cv: PixelCanvas, centre: Pt, r: number, a0: number, a1: number, t: number, c: number, every = 1): void {
  if (a1 <= a0) return;
  const lo = r - t / 2;
  const hi = r + t / 2;
  for (let y = Math.floor(centre.y - hi); y <= Math.ceil(centre.y + hi); y++) {
    for (let x = Math.floor(centre.x - hi); x <= Math.ceil(centre.x + hi); x++) {
      const dx = x + 0.5 - centre.x;
      const dy = y + 0.5 - centre.y;
      const d = Math.hypot(dx, dy);
      if (d < lo || d > hi) continue;
      let a = (Math.atan2(dy, dx) * 180) / Math.PI;
      while (a < a0) a += 360;
      if (a > a1) continue;
      if (every > 1 && Math.floor((a - a0) / 8) % every !== 0) continue;
      cv.set(x, y, c);
    }
  }
}

/** A straight stroke with a square brush `w` pixels across. */
export function line(cv: PixelCanvas, a: Pt, b: Pt, w: number, c: number): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2));
  const half = (w - 1) / 2;
  for (let i = 0; i <= steps; i++) {
    const x = lerp(a.x, b.x, i / steps);
    const y = lerp(a.y, b.y, i / steps);
    for (let j = 0; j < w; j++) for (let k = 0; k < w; k++) cv.set(x - half + k, y - half + j, c);
  }
}

/** A stroke through a list of points. */
export function polyline(cv: PixelCanvas, pts: readonly Pt[], w: number, c: number): void {
  for (let i = 1; i < pts.length; i++) line(cv, pts[i - 1]!, pts[i]!, w, c);
  if (pts.length === 1) line(cv, pts[0]!, pts[0]!, w, c);
}

/**
 * Small pixel art written as text, one string per row; `key` maps a character to a
 * colour and any other character is clear.
 */
export function stamp(cv: PixelCanvas, x: number, y: number, art: readonly string[], key: Readonly<Record<string, number>>): void {
  art.forEach((row, j) => {
    [...row].forEach((ch, i) => {
      const c = key[ch];
      if (c !== undefined) cv.set(x + i, y + j, c);
    });
  });
}

/* ------------------------------------------------------------- colours */

function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `hex` mixed toward `toward` by t (0 keeps it, 1 gives `toward`). */
export function mix(hex: string, toward: string, t: number): string {
  const a = rgb(hex);
  const b = rgb(toward);
  return `#${a.map((v, i) => Math.round(lerp(v, b[i]!, t)).toString(16).padStart(2, '0')).join('')}`;
}

/** Relative luminance (WCAG), 0 for black to 1 for white. */
export function luminance(hex: string): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb(hex).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
