import { describe, expect, it } from 'vitest';
import { SEAM, seamColumns, seamPaths } from './seam';

/** Even-odd fill test for a path of H/V segments, at a pixel centre. */
function inside(d: string, px: number, py: number): boolean {
  const pts: Array<[number, number]> = [];
  let x = 0;
  let y = 0;
  for (const m of d.matchAll(/([MHVZ])\s*(-?\d*\.?\d*)\s*(-?\d*\.?\d*)/g)) {
    const [, cmd, a, b] = m;
    if (cmd === 'M') [x, y] = [Number(a), Number(b)];
    else if (cmd === 'H') x = Number(a);
    else if (cmd === 'V') y = Number(a);
    else continue;
    pts.push([x, y]);
  }
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

describe('the arena seam', () => {
  const [w, h] = [320, 180];
  const cols = seamColumns(w, h);

  it('runs from 56% across the top to 44% across the bottom, one pixel at a time', () => {
    expect(cols[0]).toBe(Math.round(w * SEAM.top));
    expect(cols[h - 1]).toBe(Math.round(w * SEAM.bottom));
    for (let y = 1; y < h; y++) expect(cols[y - 1]! - cols[y]!).toBeGreaterThanOrEqual(0);
    for (let y = 1; y < h; y++) expect(cols[y - 1]! - cols[y]!).toBeLessThanOrEqual(1);
  });

  it('splits every pixel to exactly one side, at the seam column', () => {
    const { left, right } = seamPaths(w, h);
    for (let y = 0; y < h; y += 7) {
      for (let x = 0; x < w; x += 3) {
        const l = inside(left, x + 0.5, y + 0.5);
        expect(l !== inside(right, x + 0.5, y + 0.5), `${x},${y}`).toBe(true);
        expect(l, `${x},${y}`).toBe(x < cols[y]!);
      }
    }
  });

  it('draws the line on the seam column and the flash a pixel either side', () => {
    const { line, flash } = seamPaths(w, h);
    expect(line.startsWith(`M${cols[0]} 0h1v`)).toBe(true);
    expect(flash.startsWith(`M${cols[0]! - 1} 0h3v`)).toBe(true);
  });
});
