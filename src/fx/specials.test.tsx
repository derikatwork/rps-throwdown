// Milestone 5's check, on the data: every fighter has a special, and every special fires
// from the winner's hand, lands on the loser, stays between the two of them, is over
// before the arena moves on, and never draws enough at once to count as a flash. The
// same check runs in a real browser, on both sides of the screen, in e2e/specials.spec.ts.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ROSTER } from '../fighters';
import { ARENA_TIMING } from '../screens/Arena';
import { PixelCanvas, luminance } from './pixels';
import { SPECIALS, SPECIAL_TIMING, SPRITE, SpecialFx, fxGeometry, moveKeyframes, placeFx, specialPalette, specialScript, toOverlay, type SpecialScript } from './specials';

const IDS = ROSTER.map((e) => e.fighter.id);
/** Sprite pixels between the fighters: a phone, a 16:9 screen, and the roomier rig lab. */
const GAPS = [3, 10, 30];

/** Everything showing at time t, merged. */
function at(script: SpecialScript, t: number): PixelCanvas {
  const cv = new PixelCanvas();
  for (const f of script.frames) if (f.at <= t && t < f.at + f.dur) cv.draw(f.canvas);
  return cv;
}

const end = (s: SpecialScript) => Math.max(...s.frames.map((f) => f.at + f.dur));

/** Every pairing a test runs over: each winner against two losers, at each gap. */
const CASES = IDS.flatMap((winner, i) =>
  [IDS[(i + 1) % IDS.length]!, IDS[(i + 5) % IDS.length]!].flatMap((loser) => GAPS.map((gap) => [winner, loser, gap] as const)),
);

describe('the specials', () => {
  it('gives every fighter one, and none to anyone else', () => {
    expect(Object.keys(SPECIALS).sort()).toEqual([...IDS].sort());
  });

  it("draws each in four tones of the fighter's special colour", () => {
    for (const { fighter } of ROSTER) {
      const script = specialScript(fighter.id, 'rei', 10);
      expect(script.palette).toEqual(specialPalette(fighter.special.color));
      expect(script.palette[0]).toBe('#ffffff');
      expect(script.palette[1]).toBe(fighter.special.color);
      // The two shades step down from the colour.
      expect(luminance(script.palette[2]!)).toBeLessThan(luminance(fighter.special.color));
      expect(luminance(script.palette[3]!)).toBeLessThan(luminance(script.palette[2]!));
      const used = new Set(script.frames.flatMap((f) => [...f.canvas.pixels()].map(([, , c]) => c)));
      expect([...used].every((c) => c >= 0 && c < 4)).toBe(true);
      expect(used.has(1)).toBe(true);
    }
  });

  it.each(CASES)('%s fires from the hand and lands on %s (gap %i)', (winner, loser, gap) => {
    const script = specialScript(winner, loser, gap);
    const g = fxGeometry(winner, loser, gap);
    const { contact } = SPECIAL_TIMING;

    // It starts at once, from the winner: the first frame reaches into the winner's sprite.
    expect(script.frames[0]!.at).toBe(0);
    const first = at(script, 0).box()!;
    expect(first.x0).toBeLessThan(SPRITE.w);

    // Its leading edge only moves toward the loser until the hit. (Mei Lin's six punches
    // land at six heights, where the loser's front is a pixel or two nearer or further.)
    let lead = -Infinity;
    for (let t = 0; t < contact; t += 10) {
      const box = at(script, t).box();
      if (!box) continue;
      expect(box.x1, `${winner} pulls back at ${t} ms`).toBeGreaterThanOrEqual(lead - 3);
      lead = Math.max(lead, box.x1);
    }

    // At the hit it has moved over toward the loser, its leading edge is in the loser's
    // box, and it touches their body.
    const hit = at(script, contact);
    expect(hit.centroid()!.x - at(script, 0).centroid()!.x, `${winner} hardly moves`).toBeGreaterThan(10);
    const box = hit.box()!;
    expect(box.x1, `${winner} hits short`).toBeGreaterThan(g.loserBox.x0);
    expect(box.x1, `${winner} hits long`).toBeLessThanOrEqual(g.loserBox.x1);
    const reachesBody = [...hit.pixels()].some(([x, y]) => x >= (g.surface[y] ?? Infinity));
    expect(reachesBody, `${winner} never touches ${loser}`).toBe(true);
  });

  it.each(CASES)('%s stays between the fighters (against %s, gap %i)', (winner, loser, gap) => {
    const script = specialScript(winner, loser, gap);
    const g = fxGeometry(winner, loser, gap);
    for (const f of [...script.frames, { canvas: script.still }]) {
      const box = f.canvas.box()!;
      expect(box.x0).toBeGreaterThanOrEqual(30); // no further back than the winner's middle
      expect(box.x1).toBeLessThanOrEqual(g.loserBox.x1 + 2);
      // Above the heads by no more than the arena has room for, and on the floor at most
      // a few pixels in front of the feet (Tetsuya's rings run along it).
      expect(box.y0).toBeGreaterThanOrEqual(-24);
      expect(box.y1).toBeLessThanOrEqual(g.ground + 8);
    }
  });

  it('is over before the arena moves on, and the still fits inside the same time', () => {
    for (const id of IDS) {
      const script = specialScript(id, 'nok', 10);
      for (const f of script.frames) {
        expect(f.at).toBeGreaterThanOrEqual(0);
        expect(f.dur).toBeGreaterThan(0);
      }
      expect(end(script)).toBeLessThanOrEqual(SPECIAL_TIMING.end);
      expect(script.still.size).toBeGreaterThan(0);
    }
    expect(SPECIAL_TIMING.contact + SPECIAL_TIMING.still).toBeLessThanOrEqual(SPECIAL_TIMING.end);
    expect(SPECIAL_TIMING.contact).toBeLessThan(SPECIAL_TIMING.raise);
    // The arena leaves room after the last frame, so a special always removes itself.
    expect(SPECIAL_TIMING.end).toBeLessThanOrEqual(ARENA_TIMING.impact - 200);
  });

  it('never draws enough at once to count as a flash', () => {
    // WCAG 2.3.1: a change only counts as a flash over more than a quarter of a 10° field,
    // about 2.8% of a 1024×768 screen. At 16:9 the arena is 320×180 sprite pixels, so
    // that is about 1,600 of them; the cap is well under it. On a phone the arena is
    // narrower but fills a smaller screen, and the fighters are drawn smaller too.
    const CAP = 1000;
    for (const [winner, loser, gap] of CASES) {
      const script = specialScript(winner, loser, gap);
      for (let t = 0; t < SPECIAL_TIMING.end; t += 10) expect(at(script, t).size, `${winner} at ${t} ms`).toBeLessThan(CAP);
      expect(script.still.size).toBeLessThan(CAP);
    }
  });

  it("can be seen through the loser's white hit flash", () => {
    // arena.css: the loser's sprite turns white for the first 30% of its 400 ms hit-flash,
    // from the contact. White pixels drawn over it vanish meanwhile, so a special shows
    // its colour during the flash or, if its colour is near white (Rei), keeps its white
    // for well after it.
    const FLASH = 120;
    const tones = (cv: PixelCanvas) => {
      const n = [0, 0, 0, 0];
      for (const [, , c] of cv.pixels()) n[c]! += 1;
      return { white: n[0]!, colour: n[1]! + n[2]! + n[3]! };
    };
    for (const [winner, loser, gap] of CASES) {
      const script = specialScript(winner, loser, gap);
      if (luminance(script.palette[1]!) > 0.8) {
        const after = tones(at(script, SPECIAL_TIMING.contact + FLASH + 150));
        expect(after.white, `${winner} is no longer white 150 ms after the flash`).toBeGreaterThanOrEqual(40);
      } else {
        for (const t of [40, 80]) {
          const during = tones(at(script, SPECIAL_TIMING.contact + t));
          expect(during.colour, `${winner} shows no colour ${t} ms into the flash`).toBeGreaterThanOrEqual(20);
        }
      }
    }
  });

  it('shows a still that lands on the loser, for reduced motion', () => {
    for (const [winner, loser, gap] of CASES) {
      const script = specialScript(winner, loser, gap);
      const g = fxGeometry(winner, loser, gap);
      const touches = [...script.still.pixels()].some(([x, y]) => x >= (g.surface[y] ?? Infinity) - 1);
      expect(touches, `${winner}'s still misses ${loser}`).toBe(true);
    }
  });

  it('moves the fighters only toward the hit, and puts them back', () => {
    for (const id of IDS) {
      const script = specialScript(id, 'rei', 10);
      for (const moves of [script.winnerMoves, script.loserMoves]) {
        if (moves.length === 0) continue;
        expect(moves[0]).toEqual({ at: 0, x: 0, y: 0 });
        expect(moves[moves.length - 1]).toMatchObject({ x: 0, y: 0 });
        expect(moves[moves.length - 1]!.at).toBeLessThanOrEqual(SPECIAL_TIMING.end);
        // The winner steps forward, the loser is knocked back or lifted: never the wrong way.
        expect(moves.every((m) => m.x >= 0 && m.y <= 0)).toBe(true);
        const times = moves.map((m) => m.at);
        expect(times).toEqual([...times].sort((a, b) => a - b));
      }
    }
    expect(specialScript('dmitri', 'rei', 10).loserMoves.some((m) => m.y < 0)).toBe(true); // the lift
    expect(specialScript('tetsuya', 'rei', 10).loserMoves.some((m) => m.x > 0)).toBe(true); // the shove
    expect(specialScript('ravi', 'rei', 10).winnerMoves.some((m) => m.x > 0)).toBe(true); // the lunge
  });
});

describe('placing a special', () => {
  // Two 62×90 sprites drawn 2 CSS pixels per sprite pixel, 20 CSS pixels apart, in an
  // overlay that starts at (100, 50).
  const overlay = { left: 100, right: 500, top: 50, height: 300 };
  const left = { left: 150, right: 274, top: 80, height: 180 };
  const right = { left: 294, right: 418, top: 80, height: 180 };

  it.each(['left', 'right'] as const)('fires from the %s toward the other side', (from) => {
    const [winner, loser] = from === 'left' ? [left, right] : [right, left];
    const p = placeFx(from, overlay, winner, loser)!;
    expect(p.k).toBe(2);
    expect(p.gap).toBe(10);
    const g = fxGeometry('rei', 'nok', p.gap);
    // The hand is at the winner's front, the target inside the loser's box.
    const hand = toOverlay(p, g.hand).x + overlay.left;
    const target = toOverlay(p, g.target).x + overlay.left;
    expect(hand).toBeGreaterThan(winner.left);
    expect(hand).toBeLessThan(winner.right);
    expect(target).toBeGreaterThan(loser.left);
    expect(target).toBeLessThan(loser.right);
    // The hand is the winner's front edge: nearer the loser than the winner's middle.
    expect(Math.abs(hand - (loser.left + loser.right) / 2)).toBeLessThan(Math.abs((winner.left + winner.right) / 2 - (loser.left + loser.right) / 2));
  });

  it('mirrors exactly: the same special lands at mirrored points from either side', () => {
    const fromLeft = placeFx('left', overlay, left, right)!;
    const fromRight = placeFx('right', overlay, right, left)!;
    const g = fxGeometry('ravi', 'ana', fromLeft.gap);
    const mid = (left.right + right.left) / 2 - overlay.left;
    for (const pt of [g.hand, g.target, { x: g.feet, y: g.ground }]) {
      const a = toOverlay(fromLeft, pt);
      const b = toOverlay(fromRight, pt);
      expect(a.x - mid).toBeCloseTo(mid - b.x);
      expect(a.y).toBeCloseTo(b.y);
    }
  });

  it('moves a winner on the right leftward', () => {
    const p = placeFx('right', overlay, right, left)!;
    const frames = moveKeyframes(specialScript('ravi', 'rei', p.gap).winnerMoves, p);
    expect(frames[0]).toMatchObject({ offset: 0, transform: 'translate(0px, 0px)' });
    expect(frames.some((f) => /translate\(-\d/.test(String(f.transform)))).toBe(true);
    expect(frames[frames.length - 1]).toMatchObject({ offset: 1 });
  });

  it('refuses a box with no height', () => {
    expect(placeFx('left', overlay, { ...left, height: 0 }, right)).toBeNull();
  });

  it('renders an empty overlay on the server: it draws once it can measure', () => {
    const ref = { current: null };
    const html = renderToStaticMarkup(<SpecialFx winnerId="rei" loserId="nok" from="left" winnerRef={ref} loserRef={ref} />);
    expect(html).toMatch(/^<svg class="fx-special" data-special="rei" data-from="left"[^>]*aria-hidden="true"[^>]*><\/svg>$/);
  });
});
