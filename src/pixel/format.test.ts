// The pixel-data decoder and the SVG paths it builds.
import { describe, expect, it } from 'vitest';
import { decode, imagePaths, type PixelImage } from './format';

const img = (w: number, h: number, runs: string, x = 0, y = 0): PixelImage => ({ x, y, w, h, cw: 1, runs });

/** Which pixels a path made of "M x y h w v h h-w z" rectangles covers. */
function covered(d: string): Set<string> {
  const out = new Set<string>();
  for (const m of d.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\d+z/g)) {
    const [x, y, w, h] = m.slice(1).map(Number) as [number, number, number, number];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.add(`${x + i},${y + j}`);
  }
  return out;
}

describe('decode', () => {
  it('reads colour tokens and run lengths, A as clear', () => {
    expect([...decode(img(3, 2, 'BA2C2D'))]).toEqual([0, -1, -1, 1, 1, 2]);
    expect([...decode(img(12, 1, 'B12'))]).toEqual(Array(12).fill(0));
  });

  it('reads two-letter tokens', () => {
    expect([...decode({ x: 0, y: 0, w: 2, h: 1, cw: 2, runs: 'AABA' })]).toEqual([-1, 51]);
  });

  it('rejects data that does not cover the image exactly', () => {
    expect(() => decode(img(2, 2, 'B3'))).toThrow(/cover/);
    expect(() => decode(img(2, 2, 'B5'))).toThrow(/overflow/);
    expect(() => decode(img(1, 1, '?'))).toThrow(/token/);
  });
});

describe('imagePaths', () => {
  it('draws every pixel of each colour exactly where it is, offset by the image position', () => {
    const image = img(3, 3, 'B3ACABCA', 10, 20);
    const px = decode(image);
    const paths = imagePaths(image);
    for (const [colour, d] of paths) {
      const want = new Set<string>();
      px.forEach((v, i) => v === colour && want.add(`${10 + (i % 3)},${20 + Math.floor(i / 3)}`));
      expect(covered(d)).toEqual(want);
    }
    expect([...paths.keys()].sort()).toEqual([0, 1]);
  });

  it('merges repeated rows into one rectangle', () => {
    const paths = imagePaths(img(4, 3, 'B12'));
    expect(paths.get(0)).toBe('M0 0h4v3h-4z');
  });

  it('memoizes per image', () => {
    const image = img(2, 1, 'BC');
    expect(imagePaths(image)).toBe(imagePaths(image));
  });
});
