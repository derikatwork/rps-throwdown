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
    expect(h).toMatch(/id="challenger-who"[^>]*>.*Ravi Menon.*Kalaripayattu/);
    expect(h).toContain('Unlocked 2 of 3');
  });

  it('starts at the first beat with nothing yet on but the stage, and opens finished when still', () => {
    const playing = html(false);
    expect(playing).toContain('data-phase="stage"');
    expect(playing.match(/data-on=""/g)).toHaveLength(1);
    expect(playing).toMatch(/class="challenger-stage" data-on=""/);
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
