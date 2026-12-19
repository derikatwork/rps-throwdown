// The generated pixel art: complete for every fighter and stage, made from the vector art
// as it is now, and drawn as plain SVG with no raster images.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { sourceHash } from '../../scripts/pixelate/sources';
import { ROSTER } from '../fighters';
import { ARM_STATES, HAND_POSES } from '../fighters/rig';
import { STAGES } from '../stages';
import { FIGHTER_SPRITES } from './data/fighters';
import { HAND_ICONS } from './data/hands';
import { PIXEL_SOURCE_HASH } from './data/source';
import { STAGE_PIXELS } from './data/stages';
import { ARM_FRAMES, decode, type PixelImage } from './format';
import { HandIcon, PixelFighter, PixelStage, SILHOUETTE, StageLayer } from './PixelArt';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'pixel.css'), 'utf8');
const COLOUR = /^#[0-9a-f]{6}$/;
const COLOUR_ALPHA = /^#[0-9a-f]{6}([0-9a-f]{2})?$/;
/** On the 32-level-a-channel grid of 15-bit colour, as the generator snaps it. */
const is15Bit = (hex: string) =>
  [1, 3, 5].every((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16);
    return v === Math.round((Math.round((v / 255) * 31) * 255) / 31);
  });

/**
 * Decodes the image and checks it fits its grid (give or take `margin` pixels all round),
 * draws something, and uses only colours that exist.
 */
function expectValid(img: PixelImage, w: number, h: number, colours: number, margin = 0) {
  expect(img.x).toBeGreaterThanOrEqual(-margin);
  expect(img.y).toBeGreaterThanOrEqual(-margin);
  expect(img.x + img.w).toBeLessThanOrEqual(w + margin);
  expect(img.y + img.h).toBeLessThanOrEqual(h + margin);
  const px = decode(img);
  expect(Math.max(...px)).toBeLessThan(colours);
  expect(px.some((v) => v >= 0)).toBe(true);
}

describe('generated pixel art', () => {
  it('was generated from the vector art as it is now (run npm run pixelate if not)', () => {
    expect(PIXEL_SOURCE_HASH).toBe(sourceHash());
  });

  it.each(ROSTER.map((e) => [e.fighter.id]))('%s has every body, arm and hand frame', (id) => {
    const s = FIGHTER_SPRITES[id]!;
    expect(s).toBeDefined();
    // The arena and stage CSS assume this grid: 62×90 with the feet on row 85.
    expect([s.w, s.h, s.ground]).toEqual([62, 90, 85]);
    for (const c of s.palette) {
      expect(c).toMatch(COLOUR);
      expect(is15Bit(c), c).toBe(true);
    }
    for (const body of s.body) expectValid(body, s.w, s.h, s.palette.length);
    expect(Object.keys(s.arm).sort()).toEqual([...ARM_FRAMES].sort());
    for (const frame of ARM_FRAMES) {
      for (const pose of HAND_POSES) expectValid(s.arm[frame][pose], s.w, s.h, s.palette.length);
      // The three hands differ in every frame.
      const drawn = HAND_POSES.map((p) => s.arm[frame][p].runs);
      expect(new Set(drawn).size).toBe(3);
    }
  });

  it.each(STAGES.map((st) => [st.id]))('%s has a 320×180 image, fills and its animated layers', (id) => {
    const s = STAGE_PIXELS[id]!;
    expect(s).toBeDefined();
    expect([s.w, s.h]).toEqual([320, 180]);
    for (const c of s.palette) expect(is15Bit(c), c).toBe(true);
    for (const f of s.fills) {
      const refs = typeof f === 'number' ? [f] : [f[0], f[1]];
      for (const r of refs) expect(r).toBeLessThan(s.palette.length);
    }
    expect([s.image.x, s.image.y, s.image.w, s.image.h]).toEqual([0, 0, 320, 180]);
    expect(decode(s.image).every((v) => v >= 0)).toBe(true); // no holes
    for (const o of s.overlays) {
      expect(o.className).toMatch(/^px-[a-z-]+$/);
      for (const c of o.colours) expect(c).toMatch(COLOUR_ALPHA);
      expectValid(o.image, s.w, s.h, o.colours.length, 16);
      if (o.clip) {
        const [x, y, w, h] = o.clip;
        expect(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= s.w && y + h <= s.h, `${o.className} clip`).toBe(true);
      }
    }
  });

  it('keeps every stage animated, and every moving layer still when paused or for reduced motion', () => {
    const paused = css.match(/\.stage--paused :is\(([^)]*)\)/)?.[1]?.split(', ') ?? [];
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const st of STAGES) {
      const layers = new Set(STAGE_PIXELS[st.id]!.overlays.map((o) => o.className));
      expect(layers.size, st.id).toBeGreaterThan(0);
      for (const name of layers) {
        expect(css, name).toMatch(new RegExp(`^\\.${name} \\{ animation: `, 'm'));
        expect(paused, name).toContain(`.${name}`);
        expect(reduced, name).toMatch(new RegExp(`\\.${name}[,\\s][^{]*\\{ animation: none`));
      }
    }
    expect(STAGE_PIXELS['hall-of-the-shrine']!.overlays.filter((o) => o.className === 'px-petal').length).toBeGreaterThan(5);
    expect(STAGE_PIXELS['rooftop-stadium']!.overlays.filter((o) => o.className === 'px-flood')).toHaveLength(4);
  });

  it('keeps the harbour boat inside the window it sails past', () => {
    const boat = STAGE_PIXELS['harbour-loft']!.overlays.find((o) => o.className === 'px-boat')!;
    // The window is drawn at 300,92 360×236 in stage units, a third of that in pixels.
    expect(boat.clip).toEqual([100, 31, 120, 79]);
  });

  it('has hand icons in every fighter skin and a neutral one', () => {
    for (const id of [...ROSTER.map((e) => e.fighter.id), 'neutral']) {
      const icons = HAND_ICONS[id]!;
      for (const pose of HAND_POSES) expectValid(icons[pose], icons.w, icons.h, icons.palette.length);
    }
  });
});

describe('drawing it', () => {
  const rei = ROSTER[0]!;

  it('draws a fighter as crisp SVG paths, with no raster images', () => {
    const html = renderToStaticMarkup(<PixelFighter entry={rei} label="Rei" />);
    expect(html).toMatch(/shape-rendering="crispEdges"/);
    expect(html).not.toMatch(/<image|<foreignObject|<canvas|<img|href=/i);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Rei"');
  });

  it('only carries the current hand, so the DOM never shows a pick early', () => {
    for (const pose of HAND_POSES) {
      const html = renderToStaticMarkup(<PixelFighter entry={rei} pose={pose} />);
      const others = HAND_POSES.filter((p) => p !== pose);
      expect(html).toContain(`data-pose="${pose}"`);
      for (const p of others) expect(html).not.toContain(`data-pose="${p}"`);
    }
  });

  it('draws the same markup in every arm state apart from the state itself', () => {
    const strip = (html: string) => html.replace(/ data-state="[a-z]+"/, '');
    const all = ARM_STATES.map((state) => strip(renderToStaticMarkup(<PixelFighter entry={rei} state={state} />)));
    expect(new Set(all).size).toBe(1);
  });

  it('breathes by swapping whole frames: two bodies and two arms, the second a pixel lower', () => {
    const html = renderToStaticMarkup(<PixelFighter entry={rei} />);
    const drop = FIGHTER_SPRITES[rei.fighter.id]!.breathDrop;
    expect(Number.isInteger(drop) && drop > 0).toBe(true);
    const groups = [...html.matchAll(/<g class="(pfig-body|pfig-arms)"([^>]*)>/g)].map((m) => `${m[1]}${m[2]}`);
    expect(groups).toEqual([
      'pfig-body data-breath="0"',
      'pfig-body data-breath="1"',
      'pfig-arms data-breath="0"',
      `pfig-arms data-breath="1" transform="translate(0 ${drop})"`,
    ]);
    // Each arm copy carries every frame, in order.
    const arms = html.split('<g class="pfig-arms"').slice(1);
    for (const g of arms) expect([...g.matchAll(/class="pfig-arm" data-frame="([a-z]+)"/g)].map((m) => m[1])).toEqual([...ARM_FRAMES]);
    // Nothing on the sprite moves by a CSS transform, which the browser draws between pixels.
    const fighterRules = css.split(/\/\* -+ hand icons \*\//)[0]!;
    expect(fighterRules).toContain('.pfig-arms');
    expect(fighterRules).not.toMatch(/transform\s*:/);
    expect(html).not.toContain('--breath-drop');
  });

  it('draws a locked fighter in black with a rim, and none of their own colours', () => {
    const html = renderToStaticMarkup(<PixelFighter entry={rei} silhouette />);
    expect(new Set([...html.matchAll(/fill="([^"]+)"/g)].map((m) => m[1]))).toEqual(new Set([SILHOUETTE.fill, SILHOUETTE.rim]));
    // A rim in every arm frame of both breath copies, so it follows whichever frame shows.
    expect(html.match(/class="pfig-rim"/g)).toHaveLength(2 * ARM_FRAMES.length);
    // Drawn as pixels, not by the rig's brightness filter, which would blacken the rim too.
    expect(css).toMatch(/\.pfig\.fig--silhouette \.fig-svg \{ filter: none; \}/);
  });

  it('hides a locked fighter’s name', () => {
    const html = renderToStaticMarkup(<PixelFighter entry={rei} silhouette label="Rei Tamura" />);
    expect(html).toContain('fig--silhouette');
    expect(html).not.toContain('Rei Tamura');
  });

  it.each(['hall-of-the-shrine', 'harbour-loft'])('gives each %s instance its own pattern and clip ids', (stageId) => {
    const html = renderToStaticMarkup(
      <svg>
        <StageLayer stageId={stageId} />
        <StageLayer stageId={stageId} />
      </svg>,
    );
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of html.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(m[1]);
  });

  it('draws stages and hand icons as plain SVG', () => {
    for (const st of STAGES) {
      const html = renderToStaticMarkup(<PixelStage stageId={st.id} />);
      expect(html).toContain('preserveAspectRatio="xMidYMid slice"');
      expect(html).not.toMatch(/<image|<foreignObject|<canvas|<img|<text|<script|href=/i);
    }
    const icon = renderToStaticMarkup(<HandIcon pose="palm" fighterId="nok" />);
    expect(icon).toContain('aria-hidden="true"');
    expect(icon).not.toMatch(/<image|href=/);
  });

  it('throws for a fighter or stage with no pixel art', () => {
    const ghost = { ...rei, fighter: { ...rei.fighter, id: 'ghost' } };
    expect(() => renderToStaticMarkup(<PixelFighter entry={ghost} />)).toThrow(/pixelate/);
    expect(() => renderToStaticMarkup(<PixelStage stageId="nowhere" />)).toThrow(/pixelate/);
  });
});
