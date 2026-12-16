// Milestone 6's check, on the data: every fighter has a finisher, each one lands on the
// loser, keeps to the sequence's beats, ends with the loser gone and the winner in the
// victory pose, and never flickers enough to count as a flash. The short version for
// reduced motion is under 1.5 s with no shake. The camera push keeps both fighters in
// frame. The same sequence runs in a real browser in e2e/finishers.spec.ts.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ROSTER, entryById } from '../fighters';
import type { ArmFrame } from '../pixel/format';
import {
  ATTACK,
  FINISHERS,
  FINISHER_REELS,
  FINISHER_SHORT,
  FINISHER_TIMING,
  Finisher,
  NO_PUSH,
  PUSH,
  cameraPush,
  dropDistance,
  finisherScript,
  paintedRect,
  type CameraPush,
  type FinisherScript,
} from './finishers';
import { PixelCanvas, luminance } from './pixels';
import { SPRITE, effectPalette, fxGeometry, moveKeyframes, placeFx, type FxMove, type Rect } from './reel';

const IDS = ROSTER.map((e) => e.fighter.id);
/** Sprite pixels between the fighters: a phone, a 16:9 screen, and the roomier rig lab. */
const GAPS = [3, 10, 30];
const T = FINISHER_TIMING;
const ARMS: readonly ArmFrame[] = ['rest', 'mid', 'high', 'throw', 'win'];

/** Every pairing a test runs over: each winner against two losers, at each gap. */
const CASES = IDS.flatMap((winner, i) =>
  [IDS[(i + 1) % IDS.length]!, IDS[(i + 5) % IDS.length]!].flatMap((loser) => GAPS.map((gap) => [winner, loser, gap] as const)),
);

/**
 * When each finisher's main blow lands, in ms from the start of the attack: the same
 * moments e2e/finishers.spec.ts checks in the browser.
 */
const CONTACT: Readonly<Record<string, number>> = { rei: 1120, nok: 1260, jiwoo: 1300, ana: 1000, meilin: 1300, dmitri: 980, tetsuya: 680, ravi: 1160 };

/** Everything the reel shows at time t, merged, later frames on top. */
function at(script: FinisherScript, t: number): PixelCanvas {
  const cv = new PixelCanvas();
  for (const f of script.frames) if (f.at <= t && t < f.at + f.dur) cv.draw(f.canvas);
  return cv;
}

/** The move in effect at time t. */
const moveAt = (moves: readonly FxMove[], t: number): FxMove => [...moves].reverse().find((m) => m.at <= t) ?? moves[0]!;

const sorted = (xs: readonly { at: number }[]) => xs.every((x, i) => i === 0 || xs[i - 1]!.at <= x.at);

/**
 * How many pixels flicker: change colour (or appear, or go) seven or more times in any
 * one second. Three flashes a second is the WCAG 2.3.1 limit, and a flash is a change
 * and a change back, so seven changes is more than three flashes.
 */
function flickering(script: FinisherScript): number {
  const times = [...new Set(script.frames.flatMap((f) => [f.at, f.at + f.dur]))].sort((a, b) => a - b);
  const changes = new Map<string, number[]>();
  let before = new Map<string, number>();
  for (const t of times) {
    const now = new Map<string, number>();
    for (const [x, y, c] of at(script, t).pixels()) now.set(`${x},${y}`, c);
    for (const key of new Set([...before.keys(), ...now.keys()])) {
      if (before.get(key) !== now.get(key)) changes.set(key, [...(changes.get(key) ?? []), t]);
    }
    before = now;
  }
  let n = 0;
  for (const list of changes.values()) {
    for (let i = 0, j = 0; j < list.length; j++) {
      while (list[j]! - list[i]! >= 1000) i++;
      if (j - i + 1 >= 7) {
        n++;
        break;
      }
    }
  }
  return n;
}

describe('the finishers', () => {
  it('gives every fighter one, as a reel and a component, and none to anyone else', () => {
    expect(Object.keys(FINISHER_REELS).sort()).toEqual([...IDS].sort());
    expect(Object.keys(FINISHERS).sort()).toEqual([...IDS].sort());
    expect(() => finisherScript('nobody', 'rei', 10)).toThrow(/No finisher/);
  });

  it("draws each in four tones of the fighter's special colour", () => {
    for (const { fighter } of ROSTER) {
      const script = finisherScript(fighter.id, 'rei', 10);
      expect(script.palette).toEqual(effectPalette(fighter.special.color));
      expect(luminance(script.palette[3]!)).toBeLessThan(luminance(script.palette[2]!));
      const used = new Set(script.frames.flatMap((f) => [...f.canvas.pixels()].map(([, , c]) => c)));
      expect([...used].every((c) => c >= 0 && c < 4)).toBe(true);
      expect(used.has(1)).toBe(true);
    }
  });

  it('keeps to the beats of the sequence, about 4.5 s in all', () => {
    // Freeze, PERFECT, push, the finisher, the flash, the drop, the pose, the name.
    expect(T.freeze).toBeLessThanOrEqual(T.vignette);
    expect(T.slam).toBeLessThan(T.shrink);
    expect(T.shrink).toBeLessThan(T.gone);
    expect(T.gone).toBeLessThanOrEqual(T.pushed);
    expect(T.pushed).toBeLessThanOrEqual(T.attack);
    expect(T.attack + ATTACK).toBe(T.flash);
    expect(T.flash).toBeLessThan(T.drop);
    expect(T.drop).toBeLessThan(T.flashOut);
    expect(T.flashOut).toBeLessThanOrEqual(T.pose);
    expect(T.pose).toBeLessThanOrEqual(T.name);
    expect(T.end).toBe(4500);
    for (const { fighter } of ROSTER) {
      expect(fighter.finisher.durationMs).toBe(T.end);
      // The whole name is printed with time to read it.
      expect(T.name + T.letter * fighter.finisher.label.length).toBeLessThanOrEqual(T.end - 300);
    }
  });

  it.each(CASES)("%s's finisher lands on %s (gap %i)", (winner, loser, gap) => {
    const script = finisherScript(winner, loser, gap);
    const g = fxGeometry(winner, loser, gap);
    expect(script.end).toBe(T.end);

    // It starts once the camera has pushed in, and (but for Ana's moon, which glows on
    // behind the pose) is over by the white flash.
    expect(sorted(script.frames)).toBe(true);
    expect(script.frames[0]!.at).toBeGreaterThanOrEqual(T.attack);
    for (const f of script.frames) {
      expect(f.dur).toBeGreaterThan(0);
      expect(f.at + f.dur).toBeLessThanOrEqual(winner === 'ana' ? T.end : T.flash);
    }

    // The main blow reaches well into the loser's box, past the winner's middle, and
    // something in the reel touches the loser's body.
    const hit = at(script, T.attack + CONTACT[winner]!);
    const box = hit.box()!;
    expect(box.x1, `${winner} hits short`).toBeGreaterThan(g.loserBox.x0 + 0.25 * SPRITE.w);
    expect(hit.centroid()!.x, `${winner} hits behind itself`).toBeGreaterThan(SPRITE.w / 2);
    const touches = script.frames.some((f) => [...f.canvas.pixels()].some(([x, y]) => x >= (g.surface[y] ?? Infinity)));
    expect(touches, `${winner} never touches ${loser}`).toBe(true);
  });

  it.each(CASES)('%s ends with %s gone and the winner posing (gap %i)', (winner, loser, gap) => {
    const script = finisherScript(winner, loser, gap);

    // The winner is back where they stood by the pose.
    const w = script.winnerMoves;
    expect(w[0]).toEqual({ at: 0, x: 0, y: 0 });
    expect(sorted(w)).toBe(true);
    expect(w[w.length - 1]!.at).toBe(T.end);
    const posed = moveAt(w, T.pose);
    expect(posed).toMatchObject({ x: 0, y: 0 });
    expect(posed.rot ?? 0).toBe(0);
    expect(posed.sy ?? 1).toBe(1);
    expect(w.some((m) => m.hidden)).toBe(false);

    // The loser is gone by the time the flash has faded and the name starts, and stays gone.
    const l = script.loserMoves;
    expect(l[0]).toEqual({ at: 0, x: 0, y: 0 });
    expect(sorted(l)).toBe(true);
    expect(l[l.length - 1]).toMatchObject({ at: T.end, hidden: true });
    expect(moveAt(l, T.drop + 360).hidden).toBe(true);
    const gone = l.findIndex((m) => m.hidden);
    expect(l.slice(gone).every((m) => m.hidden)).toBe(true);

    // The winner's arm starts at rest and ends in the victory pose.
    expect(script.arms[0]).toEqual({ at: 0, arm: 'rest' });
    expect(script.arms[script.arms.length - 1]).toEqual({ at: T.pose, arm: 'win' });
    expect(sorted(script.arms)).toBe(true);
    expect(script.arms.every((b) => ARMS.includes(b.arm))).toBe(true);

    // Only Tetsuya shakes the stage, during the attack, by a pixel or two.
    if (winner === 'tetsuya') expect(script.shake.length).toBeGreaterThan(0);
    else expect(script.shake).toEqual([]);
    for (const s of script.shake) {
      expect(s.at).toBeGreaterThanOrEqual(T.attack);
      expect(s.at).toBeLessThanOrEqual(T.flash);
      expect(Math.max(Math.abs(s.x), Math.abs(s.y))).toBeLessThanOrEqual(3);
    }
  });

  it('drops a loser still standing far enough to leave the frame', () => {
    const script = finisherScript('rei', 'nok', 10, { dropBy: 250 });
    const shown = script.loserMoves.filter((m) => !m.hidden);
    const last = script.loserMoves.find((m) => m.hidden)!;
    expect(last.at).toBeGreaterThanOrEqual(T.drop);
    expect(last.y - shown[shown.length - 1]!.y).toBeLessThanOrEqual(250);
    expect(last.y - moveAt(script.loserMoves, T.drop - 1).y).toBe(250);
    // Never less than a whole sprite, however close the frame's edge.
    const near = finisherScript('rei', 'nok', 10, { dropBy: 5 });
    expect(near.loserMoves.find((m) => m.hidden)!.y - moveAt(near.loserMoves, T.drop - 1).y).toBe(SPRITE.h);
  });

  it('never flickers enough to count as a flash', () => {
    // WCAG 2.3.1 on the pixels that change: under 800 sprite pixels may change more than
    // three times a second, well under a quarter of a 10° field (about 1,600 of the
    // arena's 320×180) even pushed in to 1.35. The white flash after the finisher is a
    // single flash, once.
    const CAP = 800;
    let worst = 0;
    for (const [winner, loser, gap] of CASES) {
      const n = flickering(finisherScript(winner, loser, gap));
      expect(n, `${winner} on ${loser} at gap ${gap}`).toBeLessThan(CAP);
      worst = Math.max(worst, n);
    }
    // The count is live: the fastest finishers do flicker, a little.
    expect(worst).toBeGreaterThan(50);
  });

  it.each(CASES)('%s has a short version under 1.5 s against %s, with no push or shake (gap %i)', (winner, loser, gap) => {
    const script = finisherScript(winner, loser, gap, { reduced: true });
    const g = fxGeometry(winner, loser, gap);
    const { out, end } = FINISHER_SHORT;
    expect(script.end).toBe(end);
    expect(end).toBeLessThan(1500);
    expect(script.frames).toHaveLength(1);
    expect(script.frames[0]).toMatchObject({ at: 0, dur: out });
    expect(script.shake).toEqual([]);
    expect(script.winnerMoves).toEqual([]);
    expect(moveAt(script.loserMoves, out).hidden).toBe(true);
    expect(script.loserMoves.every((m) => m.x === 0 && m.y === 0)).toBe(true);
    expect(script.arms[script.arms.length - 1]).toEqual({ at: out, arm: 'win' });
    // The one picture lands on the loser.
    const still = script.frames[0]!.canvas;
    const touches = [...still.pixels()].some(([x, y]) => x >= (g.surface[y] ?? Infinity) - 1);
    expect(touches, `${winner}'s still misses ${loser}`).toBe(true);
  });
});

describe('the camera push', () => {
  // A 1000×560 frame, the camera filling it, and two fighters' painted figures in the middle.
  const frame: Rect = { left: 0, right: 1000, top: 0, height: 560 };
  const left: Rect = { left: 330, right: 440, top: 220, height: 250 };
  const right: Rect = { left: 520, right: 640, top: 216, height: 254 };

  /** Where a point in the camera ends up once it is pushed. */
  const pushed = (p: CameraPush, x: number, y: number) => ({
    x: p.origin.x + p.scale * (x - p.origin.x) + p.shift,
    y: p.origin.y + p.scale * (y - p.origin.y),
  });

  it('pushes in to 1.35 when there is room, keeping the floor and the frame covered', () => {
    const p = cameraPush(frame, frame, left, right);
    expect(p.scale).toBe(PUSH);
    expect(PUSH).toBe(1.35);
    // Just above the feet: they grow upward, and the floor barely moves.
    expect(p.origin.y).toBeGreaterThan(220 + 0.5 * 250);
    expect(p.origin.y).toBeLessThan(470);
    // The camera still covers the whole frame: no edge shows.
    expect(pushed(p, 0, 0).x).toBeLessThanOrEqual(0);
    expect(pushed(p, 1000, 0).x).toBeGreaterThanOrEqual(1000);
    expect(pushed(p, 0, 0).y).toBeLessThanOrEqual(0);
    expect(pushed(p, 0, 560).y).toBeGreaterThanOrEqual(560);
    // Both fighters stay in the frame, nearer the middle than before.
    expect(pushed(p, left.left, 0).x).toBeGreaterThan(0);
    expect(pushed(p, right.right, 0).x).toBeLessThan(1000);
    const mid = (pushed(p, left.left, 0).x + pushed(p, right.right, 0).x) / 2;
    expect(Math.abs(mid - 500)).toBeLessThanOrEqual(Math.abs((left.left + right.right) / 2 - 500));
  });

  it('pushes in less on a narrow frame, and not at all when the fighters fill it', () => {
    const narrow: Rect = { left: 0, right: 412, top: 0, height: 560 };
    const a: Rect = { left: 40, right: 180, top: 200, height: 270 };
    const b: Rect = { left: 230, right: 370, top: 200, height: 270 };
    const p = cameraPush(narrow, narrow, a, b);
    expect(p.scale).toBeGreaterThan(1);
    expect(p.scale).toBeLessThan(PUSH);
    expect(pushed(p, a.left, 0).x).toBeGreaterThanOrEqual(0);
    expect(pushed(p, b.right, 0).x).toBeLessThanOrEqual(412);

    const full = cameraPush(narrow, narrow, { ...a, left: 4 }, { ...b, right: 408 });
    expect(full.scale).toBe(1);
    expect(Math.abs(full.shift)).toBe(0);
  });

  it('never pushes past the limit it is given', () => {
    expect(cameraPush(frame, frame, left, right, 1.1).scale).toBe(1.1);
    expect(cameraPush(frame, frame, left, right, 1).scale).toBe(1);
  });

  it('measures in the camera, wherever the camera sits', () => {
    const camera: Rect = { left: 100, right: 1100, top: 40, height: 560 };
    const shifted = (r: Rect): Rect => ({ ...r, left: r.left + 100, right: r.right + 100, top: r.top + 40 });
    const p = cameraPush(shifted(frame), camera, shifted(left), shifted(right));
    const q = cameraPush(frame, frame, left, right);
    expect(p.scale).toBeCloseTo(q.scale);
    expect(p.origin.x).toBeCloseTo(q.origin.x);
    expect(p.origin.y).toBeCloseTo(q.origin.y);
    expect(p.shift).toBeCloseTo(q.shift);
  });

  it('drops the loser just past the bottom of the frame, pushed in or not', () => {
    const loserBox: Rect = { left: 500, right: 686, top: 200, height: 270 };
    const k = loserBox.height / SPRITE.h;
    for (const push of [NO_PUSH, cameraPush(frame, frame, left, right)]) {
      const d = dropDistance(frame, frame, loserBox, k, push);
      // The top of the loser's box, moved down d sprite pixels, is below the frame...
      expect(pushed(push, 0, loserBox.top + d * k).y).toBeGreaterThanOrEqual(560);
      // ...and not by much more than it needs.
      expect(pushed(push, 0, loserBox.top + (d - 5) * k).y).toBeLessThan(560);
    }
    expect(dropDistance(frame, frame, loserBox, k, NO_PUSH)).toBe(Math.ceil((560 - 200) / k) + 4);
  });
});

describe('measuring what a fighter paints', () => {
  const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const box = (own: ReturnType<typeof rect>, parts: ReturnType<typeof rect>[]) =>
    ({
      getBoundingClientRect: () => own,
      querySelectorAll: () => parts.map((r) => ({ getBoundingClientRect: () => r })),
    }) as unknown as Element;

  it('takes the union of the body and arm frames, not the empty box round them', () => {
    const r = paintedRect(box(rect(0, 0, 200, 300), [rect(40, 30, 100, 260), rect(120, 60, 50, 40), rect(0, 0, 0, 0)]));
    expect(r).toEqual({ left: 40, right: 170, top: 30, height: 260 });
  });

  it('falls back to the box when it has no figure', () => {
    const own = rect(10, 20, 30, 40);
    expect(paintedRect(box(own, []))).toBe(own);
  });
});

describe('a finisher from either side', () => {
  // Two 62×90 sprites drawn 2 CSS pixels per sprite pixel, 20 CSS pixels apart.
  const overlay = { left: 100, right: 500, top: 50, height: 300 };
  const left = { left: 150, right: 274, top: 80, height: 180 };
  const right = { left: 294, right: 418, top: 80, height: 180 };

  it('throws the loser away from the winner, from either side', () => {
    const script = finisherScript('tetsuya', 'rei', 10);
    const away = (from: 'left' | 'right') => {
      const p = from === 'left' ? placeFx('left', overlay, left, right)! : placeFx('right', overlay, right, left)!;
      return moveKeyframes(script.loserMoves, p).map((f) => Number(/translate\((-?[\d.]+)px/.exec(String(f.transform))![1]));
    };
    expect(Math.max(...away('left'))).toBeGreaterThan(100);
    expect(away('right')).toEqual(away('left').map((x) => (x === 0 ? x : -x)));
  });

  it('turns a turning move the other way from the right', () => {
    const script = IDS.map((id) => finisherScript(id, 'rei', 10)).find((s) => [...s.winnerMoves, ...s.loserMoves].some((m) => m.rot));
    expect(script, 'no finisher turns a fighter').toBeDefined();
    const moves = [...script!.winnerMoves, ...script!.loserMoves].filter((m) => m.rot);
    const fromRight = moveKeyframes(moves, placeFx('right', overlay, right, left)!);
    const fromLeft = moveKeyframes(moves, placeFx('left', overlay, left, right)!);
    fromLeft.forEach((f, i) => {
      const deg = Number(/rotate\((-?\d+)deg\)/.exec(String(f.transform))![1]);
      expect(String(fromRight[i]!.transform)).toContain(`rotate(${-deg}deg)`);
    });
  });
});

describe('the finisher component', () => {
  const none = { current: null };

  it("renders the winner's finisher, waiting to measure before it draws", () => {
    for (const { fighter } of ROSTER) {
      const html = renderToStaticMarkup(<Finisher winner={{ id: fighter.id, box: none }} loser={{ id: 'rei', box: none }} onComplete={() => {}} />);
      expect(html).toContain(`data-finisher="${fighter.id}"`);
      expect(html).not.toContain('data-from');
      expect(html).not.toContain('<svg');
      // PERFECT, the name a letter at a time, and a Skip button with a full name.
      expect(html).toContain('>Perfect</p>');
      const label = entryById(fighter.id).fighter.finisher.label;
      expect(html.match(/class="fx-finisher-letter"/g)).toHaveLength(label.length);
      expect(html).toMatch(/<button type="button" class="fx-finisher-skip">Skip<span class="sr-only"> the finisher<\/span><\/button>/);
    }
  });

  it('refuses a fighter with no finisher', () => {
    expect(() => renderToStaticMarkup(<Finisher winner={{ id: 'nobody', box: none }} loser={{ id: 'rei', box: none }} onComplete={() => {}} />)).toThrow(
      /No finisher/,
    );
  });
});
