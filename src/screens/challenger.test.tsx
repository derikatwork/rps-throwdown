// The NEW CHALLENGER card's timeline and markup. Its timing, keys and focus are checked
// in a real browser in e2e/progression.spec.ts.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ROSTER, entryById } from '../fighters';
import { CHALLENGER_PHASES, NewChallenger, PRINT_MS, challengerTimeline } from './NewChallenger';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'screens.css'), 'utf8');

describe('challengerTimeline', () => {
  it('runs every beat once, in order, for every fighter', () => {
    for (const e of ROSTER) {
      const t = challengerTimeline(e);
      expect(t.map((b) => b.phase)).toEqual([...CHALLENGER_PHASES]);
      expect(t[0]!.at).toBe(0);
      for (let i = 1; i < t.length; i++) expect(t[i]!.at).toBeGreaterThan(t[i - 1]!.at);
    }
  });

  it('prints the name a letter at a time before the art, and the art before the banner', () => {
    const e = entryById('tetsuya');
    const at = Object.fromEntries(challengerTimeline(e).map((b) => [b.phase, b.at]));
    expect(at.art! - at.name!).toBeGreaterThanOrEqual(e.fighter.name.length * PRINT_MS.name);
    expect(at.banner! - at.art!).toBeGreaterThanOrEqual(e.fighter.art.length * PRINT_MS.art);
  });

  it('is over in under five seconds for the longest name', () => {
    const longest = Math.max(...ROSTER.map((e) => challengerTimeline(e).at(-1)!.at));
    expect(longest).toBeLessThan(5000);
  });
});

describe('NewChallenger', () => {
  const html = (still: boolean) =>
    renderToStaticMarkup(<NewChallenger entry={entryById('ravi')} count={{ at: 2, of: 3 }} onContinue={() => {}} still={still} />);

  it('is a modal dialog named by the banner and described by the name and art', () => {
    const h = html(false);
    expect(h).toMatch(/role="dialog"/);
    expect(h).toMatch(/aria-modal="true"/);
    expect(h).toMatch(/aria-labelledby="challenger-title"/);
    expect(h).toMatch(/<h2 id="challenger-title"[^>]*><span>New challenger<\/span><\/h2>/);
    // The name and art print a letter per box, but read as one run of text.
    const who = h.slice(h.indexOf('id="challenger-who"')).replace(/<[^>]+>/g, '');
    expect(who).toMatch(/^[^<]*Ravi MenonKalaripayattu/);
    expect(h).toContain('Unlocked 2 of 3');
  });

  it('prints whole letters: one box per letter, in order, shown at its turn', () => {
    const h = html(false);
    const name = h.match(/<b class="challenger-name"[^>]*>(.*?)<\/b>/)![1]!;
    const boxes = [...name.matchAll(/<span style="--i:(\d+)">(.)<\/span>/g)];
    expect(boxes.map((m) => m[2]).join('')).toBe('Ravi Menon');
    expect(boxes.map((m) => Number(m[1]))).toEqual([...'Ravi Menon'].map((_, i) => i));
    // A letter is transparent until its turn, never clipped part way (review ART-3).
    expect(css).toMatch(/\.challenger-name\[data-on\] > span,\s*\.challenger-art\[data-on\] > span \{ opacity: 1; animation: challenger-letter calc\(\(var\(--i\) \+ 1\) \* 70ms\) steps\(1, end\); \}/);
    expect(css).toMatch(/\.challenger-art\[data-on\] > span \{ animation-duration: calc\(\(var\(--i\) \+ 1\) \* 35ms\); \}/);
    expect(PRINT_MS).toEqual({ name: 70, art: 35 });
    expect(css).not.toMatch(/challenger-print|clip-path: inset/);
  });

  it('fits the longest name on one line at the size its column allows', () => {
    // The CSS divides the column by 17, the longest name's length: a longer name would run off.
    const longest = Math.max(...ROSTER.map((e) => e.fighter.name.length));
    expect(css).toMatch(new RegExp(`\\.challenger-name \\{[^}]*round\\(down, 100cqi / ${longest}, 8px\\)`));
  });

  it('starts at the first beat with nothing yet on but the stage, and opens finished when still', () => {
    const playing = html(false);
    expect(playing).toContain('data-phase="stage"');
    expect(playing.match(/data-on=""/g)).toHaveLength(1);
    expect(playing).toMatch(/class="stage-box stage-box--framed challenger-stage" data-on=""/);
    const still = html(true);
    expect(still).toContain('data-phase="done"');
    expect(still).toContain('data-still=""');
    expect(still.match(/data-on=""/g)).toHaveLength(6);
  });

  it('hides parts not yet on without taking them from screen readers', () => {
    // Clipped or transparent, never display: none or visibility: hidden.
    const rules = css.slice(css.indexOf('/* ---------------------------------------------------------- new challenger */'));
    const block = rules.slice(0, rules.indexOf('/* ---------------------------------------------------------------- account */'));
    expect(block).not.toMatch(/display:\s*none|visibility:\s*hidden/);
  });

  it('stops its own animations when skipped and for reduced motion', () => {
    expect(css).toMatch(/\.challenger\[data-still\] :is\([^)]*\.challenger-stage[^)]*\) \{ animation: none; \}/);
    const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.challenger :is\([^)]*\.challenger-banner[^)]*\) \{ animation: none; \}/);
  });
});
