// Runs in Chromium under the Vite dev server (see run.mjs). Rasterizes the vector art's
// markup (sources.tsx) on a canvas and turns it into the pixel data the game draws. The
// vector art stays the source: redraw it, then rerun `npm run pixelate`.
import { ROSTER } from '../../src/fighters';
import { HAND_POSES, RIG, allowedColours } from '../../src/fighters/rig';
import { STAGE, STAGES } from '../../src/stages';
import type { ArmFrame, FighterSprites, HandIcons, PixelImage, StageFill, StageOverlay, StagePixels } from '../../src/pixel/format';
import {
  PaletteBuilder,
  bounds,
  crop,
  encodeRuns,
  majorityGrid,
  parseHex,
  quantizeOverlay,
  quantizeStage,
  removeLonePixels,
  shadeSprite,
  toHex,
  tokenWidth,
  type Grid,
  type OverlayAlpha,
  type RGB,
} from './quantize';
import { ICON, SPRITE, STAGE_PX, UNIT, fighterSources, handColourSets, handSources, sourceHash, stageSource, type HandColours } from './sources';

async function rasterize(markup: string, w: number, h: number): Promise<Uint8ClampedArray> {
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const root = doc.documentElement;
  root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  root.setAttribute('width', String(w));
  root.setAttribute('height', String(h));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    g.drawImage(img, 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function image(g: Grid, width: 1 | 2): PixelImage {
  const box = bounds(g) ?? { x: 0, y: 0, w: 1, h: 1 };
  return { x: box.x, y: box.y, w: box.w, h: box.h, cw: width, runs: encodeRuns(crop(g, box), width) };
}

/** Rasterize at 4×, vote each block down to one pixel, then outline and shade it. */
async function sprite(markup: string, w: number, h: number, base: readonly RGB[], palette: PaletteBuilder, joint?: { x: number; y: number; r: number }) {
  const s = SPRITE.supersample;
  const data = await rasterize(markup, w * s, h * s);
  return shadeSprite(removeLonePixels(majorityGrid(data, w, h, s, base)), base, palette, joint ? { joint } : {});
}

/* ---------------------------------------------------------------- fighters */

async function fighterSprites(entry: (typeof ROSTER)[number]): Promise<FighterSprites> {
  const src = fighterSources(entry);
  const base = [...allowedColours(entry.fighter.palette)].map(parseHex);
  const palette = new PaletteBuilder();
  const part = (markup: string, joint?: { x: number; y: number; r: number }) => sprite(markup, SPRITE.w, SPRITE.h, base, palette, joint);

  const body = [await part(src.body[0]), await part(src.body[1])] as const;
  // The arm hangs from the shoulder: no outline right at the joint, so it doesn't read as a separate piece.
  const joint = { x: RIG.leadShoulder.x / UNIT + 1, y: RIG.leadShoulder.y / UNIT + 1, r: 3.2 };
  const arm = {} as Record<ArmFrame, Record<(typeof HAND_POSES)[number], Grid>>;
  for (const frame of Object.keys(src.arm) as ArmFrame[]) {
    arm[frame] = {} as Record<(typeof HAND_POSES)[number], Grid>;
    for (const pose of HAND_POSES) arm[frame][pose] = await part(src.arm[frame][pose], joint);
  }

  const width = tokenWidth(palette.colours.length);
  const armImages = Object.fromEntries(
    Object.entries(arm).map(([frame, poses]) => [frame, Object.fromEntries(Object.entries(poses).map(([pose, g]) => [pose, image(g, width)]))]),
  ) as FighterSprites['arm'];
  return {
    w: SPRITE.w + 2,
    h: SPRITE.h + 2,
    ground: RIG.ground / UNIT + 1,
    palette: palette.hex(),
    body: [image(body[0], width), image(body[1], width)],
    breathDrop: 1,
    arm: armImages,
  };
}

async function handIcons(colours: HandColours): Promise<HandIcons> {
  const src = handSources(colours);
  const base = [colours.skin, colours.skinShade].map(parseHex);
  const palette = new PaletteBuilder();
  const grids = {} as Record<(typeof HAND_POSES)[number], Grid>;
  for (const pose of HAND_POSES) grids[pose] = await sprite(src[pose], ICON, ICON, base, palette);
  const width = tokenWidth(palette.colours.length);
  return { w: ICON + 2, h: ICON + 2, palette: palette.hex(), fist: image(grids.fist, width), palm: image(grids.palm, width), fingers: image(grids.fingers, width) };
}

/* ------------------------------------------------------------------ stages */

/** Animated layers are drawn with this many pixels to spare round the stage. */
const OVERLAY_MARGIN = 16;

/**
 * Elements marked data-px are animated layers: they are left out of the stage image and
 * pixelated on their own, keeping their timing (style) so CSS can move them.
 * data-px-alpha: "N" rounds alpha to N steps; "dither A" shows pixels at alpha A, fewer
 * of them where the layer is fainter. Default: each pixel fully there or fully clear.
 * data-px-clip: "x y w h" in stage units, a window the layer only shows through (a boat
 * seen through a window). The layer is drawn in full; the game clips it as it moves.
 */
async function stagePixels(stage: (typeof STAGES)[number]): Promise<StagePixels> {
  const doc = new DOMParser().parseFromString(stageSource(stage), 'image/svg+xml');
  const layerCount = doc.querySelectorAll('[data-px]').length;

  const baseDoc = doc.cloneNode(true) as Document;
  baseDoc.querySelectorAll('[data-px]').forEach((n) => n.remove());
  const data = await rasterize(new XMLSerializer().serializeToString(baseDoc), STAGE_PX.w, STAGE_PX.h);
  const { palette, fills, grid } = quantizeStage(data, STAGE_PX.w, STAGE_PX.h);
  const width = tokenWidth(fills.length);

  const overlays: StageOverlay[] = [];
  for (let i = 0; i < layerCount; i++) {
    const layerDoc = doc.cloneNode(true) as Document;
    const el = layerDoc.querySelectorAll('[data-px]')[i] as Element;
    const name = el.getAttribute('data-px') as string;
    const [kind, value] = (el.getAttribute('data-px-alpha') ?? '1').split(' ');
    const mode: OverlayAlpha = kind === 'dither' ? { kind: 'dither', alpha: Number(value) } : { kind: 'levels', levels: Number(kind) };
    const style = el.getAttribute('style');
    const opacity = el.getAttribute('opacity');
    const clip = el.getAttribute('data-px-clip');
    // Draw this layer alone, at full strength: the game applies its opacity and animation.
    layerDoc.documentElement.setAttribute('visibility', 'hidden');
    el.setAttribute('visibility', 'visible');
    // Clip shapes inherit visibility too, and a hidden one clips everything away.
    layerDoc.querySelectorAll('clipPath, mask').forEach((n) => n.setAttribute('visibility', 'visible'));
    // A layer with its own window is drawn whole, without the clips round it: the game clips it.
    if (clip) for (let a = el.parentElement; a; a = a.parentElement) a.removeAttribute('clip-path');
    for (const attr of ['class', 'style', 'opacity', 'data-px', 'data-px-alpha', 'data-px-clip']) el.removeAttribute(attr);
    // With a margin round the stage: a layer can start off screen and move in.
    const m = OVERLAY_MARGIN;
    const unit = STAGE.width / STAGE_PX.w;
    layerDoc.documentElement.setAttribute('viewBox', `${-m * unit} ${-m * unit} ${STAGE.width + 2 * m * unit} ${STAGE.height + 2 * m * unit}`);
    const [w, h] = [STAGE_PX.w + 2 * m, STAGE_PX.h + 2 * m];
    const q = quantizeOverlay(await rasterize(new XMLSerializer().serializeToString(layerDoc), w, h), w, h, mode);
    const img = image(q.grid, tokenWidth(q.colours.length));
    overlays.push({
      className: `px-${name}`,
      ...(style ? { style: Object.fromEntries(style.split(';').filter(Boolean).map((d) => d.split(':').map((s) => s.trim()) as [string, string])) } : {}),
      ...(opacity ? { opacity: Number(opacity) } : {}),
      colours: q.colours,
      image: { ...img, x: img.x - m, y: img.y - m },
      ...(clip ? { clip: clip.split(' ').map((v) => Math.round(Number(v) / unit)) as [number, number, number, number] } : {}),
    });
  }

  const toStageFill = (f: (typeof fills)[number]): StageFill => (f.level === 0 ? f.a : [f.a, f.b, f.level]);
  return {
    w: STAGE_PX.w,
    h: STAGE_PX.h,
    palette: palette.map((c) => toHex(c)),
    fills: fills.map(toStageFill),
    image: { x: 0, y: 0, w: STAGE_PX.w, h: STAGE_PX.h, cw: width, runs: encodeRuns(grid, width) },
    overlays,
  };
}

/* -------------------------------------------------------------------- run */

async function pixelate() {
  const fighters: Record<string, FighterSprites> = {};
  for (const entry of ROSTER) fighters[entry.fighter.id] = await fighterSprites(entry);
  const hands: Record<string, HandIcons> = {};
  for (const [id, colours] of Object.entries(handColourSets())) hands[id] = await handIcons(colours);
  const stages: Record<string, StagePixels> = {};
  for (const stage of STAGES) stages[stage.id] = await stagePixels(stage);
  return { fighters, hands, stages, hash: sourceHash() };
}

declare global {
  interface Window {
    pixelate: typeof pixelate;
    pixelateReady: boolean;
  }
}
window.pixelate = pixelate;
window.pixelateReady = true;
