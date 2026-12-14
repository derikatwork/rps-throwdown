// The pixel-art data format, and its decoder. The data in src/pixel/data is generated
// from the vector art by `npm run pixelate` (scripts/pixelate); the game draws it as SVG
// paths, one per colour, so there are still no raster images anywhere.

/**
 * One pixel image: a box placed at (x, y) on its sprite's grid, run-length encoded
 * row by row. Each run is a colour token (`cw` letters: A is clear, B is colour 0, C is
 * colour 1, ...) followed by its length in decimal, left out when it is 1.
 */
export type PixelImage = Readonly<{ x: number; y: number; w: number; h: number; cw: 1 | 2; runs: string }>;

/** A fighter, drawn as the rig draws it: a body, and a lead arm laid over it. */
export type FighterSprites = Readonly<{
  /** The whole sprite's grid, in pixels. */
  w: number;
  h: number;
  /** The row the feet stand on (the rig's ground line, y=210). */
  ground: number;
  palette: readonly string[];
  /** Two body frames for the idle breath: at rest, and with the shoulders a pixel lower. */
  body: readonly [PixelImage, PixelImage];
  /** How far the arm drops on the second breath frame, in pixels. */
  breathDrop: number;
  /** The lead arm at each angle, with each hand pose. */
  arm: Readonly<Record<ArmFrame, Readonly<Record<'fist' | 'palm' | 'fingers', PixelImage>>>>;
}>;

/**
 * Lead-arm frames. rest, throw and win match the rig's arm states; mid and high are the
 * in-betweens the pump cycles through (rest → mid → high → mid → rest).
 */
export type ArmFrame = 'rest' | 'mid' | 'high' | 'throw' | 'win';
export const ARM_FRAMES: readonly ArmFrame[] = Object.freeze(['rest', 'mid', 'high', 'throw', 'win'] as const);

/**
 * How a stage colour slot is painted: a palette colour, or a 2×2 dither of colour `a`
 * with colour `b` where `level` of the 4 cells take `b` (see DITHER_CELLS).
 */
export type StageFill = number | readonly [a: number, b: number, level: 1 | 2 | 3];

/**
 * An animated layer over a stage, carrying the class and timing its CSS animation reads.
 * Its image may sit partly off the stage (negative x or y): some layers move in from outside.
 */
export type StageOverlay = Readonly<{
  className: string;
  style?: Readonly<Record<string, string>>;
  opacity?: number;
  colours: readonly string[];
  image: PixelImage;
  /** A window the layer only shows through, in stage pixels: x, y, w, h. It stays put while the layer moves. */
  clip?: readonly [number, number, number, number];
}>;

export type StagePixels = Readonly<{
  w: number;
  h: number;
  palette: readonly string[];
  fills: readonly StageFill[];
  image: PixelImage;
  overlays: readonly StageOverlay[];
}>;

/** A hand icon for the throw buttons: the shared hand in one fighter's skin. */
export type HandIcons = Readonly<{ w: number; h: number; palette: readonly string[]; fist: PixelImage; palm: PixelImage; fingers: PixelImage }>;

/** Which cells of a 2×2 dither tile take colour b, by (x % 2, y % 2). Matches the generator. */
export const DITHER_CELLS: Readonly<Record<1 | 2 | 3, ReadonlyArray<readonly [number, number]>>> = Object.freeze({
  1: [[0, 0]],
  2: [[0, 0], [1, 1]],
  3: [[0, 0], [1, 1], [1, 0]],
});

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const LETTER_VALUE: Readonly<Record<string, number>> = Object.freeze(Object.fromEntries([...LETTERS].map((c, i) => [c, i])));

/** Every pixel's colour index (-1 for clear), row-major. Throws on malformed data. */
export function decode(img: PixelImage): Int32Array {
  const out = new Int32Array(img.w * img.h);
  const { runs, cw } = img;
  let i = 0;
  let p = 0;
  while (p < runs.length) {
    let n = 0;
    for (let k = 0; k < cw; k++) {
      const v = LETTER_VALUE[runs[p++] as string];
      if (v === undefined) throw new Error(`Bad colour token at ${p - 1}`);
      n = n * LETTERS.length + v;
    }
    let len = 0;
    while (p < runs.length && (runs.charCodeAt(p) ^ 48) < 10) len = len * 10 + (runs.charCodeAt(p++) - 48);
    len ||= 1;
    if (i + len > out.length) throw new Error('Runs overflow the image');
    out.fill(n - 1, i, i + len);
    i += len;
  }
  if (i !== out.length) throw new Error(`Runs cover ${i} of ${out.length} pixels`);
  return out;
}

const pathCache = new WeakMap<PixelImage, ReadonlyMap<number, string>>();

/**
 * SVG path data for each colour in an image, in its sprite's coordinates. Rows that
 * repeat the run above them are merged into one rectangle, so flat areas stay small.
 * Memoized per image: the data is static.
 */
export function imagePaths(img: PixelImage): ReadonlyMap<number, string> {
  const cached = pathCache.get(img);
  if (cached) return cached;
  const px = decode(img);
  type Rect = { x: number; y: number; w: number; h: number; c: number };
  const rects: Rect[] = [];
  let open = new Map<string, Rect>();
  for (let y = 0; y < img.h; y++) {
    const next = new Map<string, Rect>();
    let x = 0;
    while (x < img.w) {
      const c = px[y * img.w + x] as number;
      let end = x + 1;
      while (end < img.w && px[y * img.w + end] === c) end++;
      if (c >= 0) {
        const key = `${x},${end - x},${c}`;
        const above = open.get(key);
        if (above) {
          above.h++;
          next.set(key, above);
        } else {
          const r = { x, y, w: end - x, h: 1, c };
          rects.push(r);
          next.set(key, r);
        }
      }
      x = end;
    }
    open = next;
  }
  const paths = new Map<number, string>();
  for (const r of rects) {
    paths.set(r.c, `${paths.get(r.c) ?? ''}M${r.x + img.x} ${r.y + img.y}h${r.w}v${r.h}h-${r.w}z`);
  }
  pathCache.set(img, paths);
  return paths;
}
