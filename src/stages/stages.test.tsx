// The stages' contract, checked on the server-rendered SVG.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ROSTER } from '../fighters';
import { STAGE, STAGES, findStage, stageById } from './index';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, 'stages.css'), 'utf8');

describe.each(STAGES)('$name', (stage) => {
  const svg = renderToStaticMarkup(<stage.Art />);

  it('draws on the shared 960×540 canvas and fills the frame', () => {
    expect(svg).toMatch(/^<svg[^>]* viewBox="0 0 960 540"/);
    expect(svg).toContain('preserveAspectRatio="xMidYMid slice"');
    expect([STAGE.width, STAGE.height, STAGE.ground]).toEqual([960, 540, 460]);
  });

  it('is decoration only for screen readers', () => {
    expect(svg).toMatch(/^<svg[^>]* aria-hidden="true"/);
  });

  it('is vector art with no images, fonts or outside references', () => {
    expect(svg).not.toMatch(/<image|<foreignObject|<text|<script|href=/i);
    expect(svg).not.toMatch(/https?:/);
  });

  it('refers only to gradients it defines itself', () => {
    const defined = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    const used = [...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const id of used) expect(defined).toContain(id);
  });

  it('gives each copy on a page its own ids', () => {
    const page = renderToStaticMarkup(
      <>
        <stage.Art />
        <stage.Art />
      </>,
    );
    const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('darkens the lower third behind the fighters', () => {
    expect(svg).toMatch(/class="stage-shade"/);
  });

  it("is the home stage of exactly one fighter, who points back to it", () => {
    const owners = ROSTER.filter((e) => e.fighter.stageId === stage.id);
    expect(owners.map((e) => e.fighter.id)).toEqual([stage.fighterId]);
  });
});

describe('stage lookup', () => {
  it('finds every fighter a home stage', () => {
    for (const { fighter } of ROSTER) expect(stageById(fighter.stageId).fighterId).toBe(fighter.id);
  });

  it('returns undefined for unknown ids and throws only from the code-facing lookup', () => {
    for (const bad of ['', 'nope', '__proto__', 'constructor', 'toString']) {
      expect(findStage(bad)).toBeUndefined();
      expect(() => stageById(bad)).toThrow();
    }
  });

  it('has unique ids and names', () => {
    expect(new Set(STAGES.map((s) => s.id)).size).toBe(STAGES.length);
    expect(new Set(STAGES.map((s) => s.name)).size).toBe(STAGES.length);
  });
});

describe('stage motion', () => {
  it('stops for reduced motion', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block.length).toBeGreaterThan(0);
    expect(block).toMatch(/\.petal[^{]*\{[^}]*animation: none/);
    expect(block).toMatch(/\.flood[^{]*\{[^}]*animation: none/);
  });
});
