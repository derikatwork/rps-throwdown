// The palette lives in tokens.css, and the screens use it by name. Checked here: no screen
// stylesheet writes a colour out (review UX-13, ART-5), and the pairs the card and the
// delete button put together meet WCAG AA for normal text (review UX-2).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const read = (path: string) => readFileSync(join(here, path), 'utf8');
const tokens = read('tokens.css');

/** A token's hex value from tokens.css. */
function token(name: string): string {
  const m = tokens.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})\\b`, 'i'));
  if (!m) throw new Error(`no hex token --${name}`);
  return m[1]!;
}

/** WCAG 2 contrast ratio of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** The value a rule gives a property, from a stylesheet. */
function declared(css: string, selector: string, property: string): string {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`no rule ${selector}`);
  const body = css.slice(at, css.indexOf('}', at));
  const m = body.match(new RegExp(`(?:^|[\\s;{])${property}:\\s*([^;]+);`));
  if (!m) throw new Error(`${selector} sets no ${property}`);
  return m[1]!.replace(/\s*\/\*.*$/, '').trim();
}
const varName = (value: string) => value.match(/^var\(--([\w-]+)\)$/)?.[1];

describe('the palette', () => {
  it.each(['../screens/screens.css', 'arcade.css'])('%s writes no colour out, only tokens', (path) => {
    const css = read(path).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/gi) ?? []).toEqual([]);
  });

  it('gives the NEW CHALLENGER banner at least 4.5:1 at every size', () => {
    const css = read('../screens/screens.css');
    const ink = varName(declared(css, '.challenger-banner', 'color'));
    const band = varName(declared(css, '.challenger-banner', 'background'));
    expect([ink, band]).toEqual(['signal-light', 'danger-shade']);
    expect(contrast(token(ink!), token(band!))).toBeGreaterThanOrEqual(4.5);
  });

  it('gives the delete button at least 4.5:1, at rest and under the pointer', () => {
    expect(contrast(token('black'), token('danger'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('black'), token('danger-hover'))).toBeGreaterThanOrEqual(4.5);
  });

  it('measures contrast as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffc93c', '#b3163a')).toBeCloseTo(4.42, 2); // the banner before (UX-2)
    expect(contrast('#ffe680', '#b3163a')).toBeCloseTo(5.46, 2);
  });
});
