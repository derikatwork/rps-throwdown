// Milestone 6's check: a finisher fires on a perfect win and never on a 3–1 or 3–2; the
// skip works; reduced motion runs the short version. The matches are seeded (see
// e2e/outcomes.ts), so each ends the same way every run. The rounds run on a fake clock;
// the finisher itself is Web Animations, which the fake clock doesn't drive, so it plays
// in real time. The last part fires all eight finishers from both sides in the rig lab,
// holds the animation clock at moments along each, and checks it lands on the loser and
// cleans up after itself.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { MOVES } from '../src/game/types';
import { press, recordAnimations, startMatch, watch } from './helpers';
import { OUTCOMES, SEED, type Outcome } from './outcomes';

/** Answer the game's one request for random numbers (the match seed) with SEED. */
async function fixSeed(page: Page) {
  await page.addInitScript((seed) => {
    type Fill = (array: ArrayBufferView) => ArrayBufferView;
    const c = crypto as unknown as { getRandomValues: Fill };
    const real = c.getRandomValues.bind(crypto);
    c.getRandomValues = (array) => {
      if (array instanceof Uint32Array && array.length === 1) {
        array[0] = seed;
        return array;
      }
      return real(array);
    };
  }, SEED);
}

/** Start the seeded match and check the seed took: the opponent and handle it gives. */
async function startSeeded(page: Page, info: TestInfo, o: Outcome) {
  await fixSeed(page);
  await page.clock.install();
  await page.goto('/');
  await startMatch(page, info);
  await expect(page.locator('.arena-fighter--opponent [data-fighter]')).toHaveAttribute('data-fighter', o.opponent);
  await expect(page.locator('.hud-side--right .hud-tag')).toContainText(o.handle);
}

/**
 * Throw the outcome's moves, one each time the throws open, moving the fake clock on,
 * until the finisher starts (if `untilFinisher`) or the result screen shows. Returns
 * every finisher seen on the way.
 */
async function playOut(page: Page, info: TestInfo, o: Outcome, untilFinisher: boolean): Promise<string[]> {
  const buttons = page.getByRole('navigation', { name: 'Your throw' }).getByRole('button');
  const finishers = new Set<string>();
  let thrown = 0;
  for (let i = 0; i < 1500; i++) {
    const now = await page.evaluate(() => ({
      phase: document.querySelector('main.arena')?.getAttribute('data-phase') ?? '',
      over: document.querySelector('main.result') !== null,
      finisher: document.querySelector('.fx-finisher')?.getAttribute('data-finisher') ?? '',
      canPick: document.querySelector('.throw-btn')?.getAttribute('aria-disabled') === 'false',
    }));
    if (now.finisher) finishers.add(now.finisher);
    if (now.over || (untilFinisher && now.phase === 'finisher')) return [...finishers];
    if (now.phase === 'picking' && now.canPick) {
      const move = o.moves[thrown++];
      if (!move) throw new Error('The match went on past the fixture: has the bot changed?');
      const button = buttons.nth(MOVES.indexOf(move));
      await press(button, info);
      await expect(button).toHaveAttribute('aria-pressed', 'true');
    }
    await page.clock.runFor(150);
  }
  throw new Error('The match never finished');
}

const cameraScale = (page: Page) => page.locator('.arena-camera').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);

test.describe('the finisher in a match', () => {
  test('fires on a perfect win, then the result fades in with PERFECT beside the score', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!);
    await startSeeded(page, info, OUTCOMES.perfect);
    expect(await playOut(page, info, OUTCOMES.perfect, true)).toEqual(['rei']);
    const started = Date.now();
    // Hold the page's timers, so neither the finisher's safety timeout nor the arena's
    // fallback can end it: only the sequence's own animation can bring on the result.
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10);

    const finisher = page.locator('.fx-finisher');
    await expect(finisher).toHaveAttribute('data-finisher', 'rei');
    await expect(finisher).toHaveAttribute('data-from', 'left');
    await expect(finisher).not.toHaveAttribute('data-short');
    await expect(page.locator('.arena-status')).toHaveText('Perfect! Thousand Fists. You win the match 3–0. Press any key or tap to skip.');
    await expect(page.getByRole('button', { name: 'Skip the finisher' })).toBeVisible();
    // The finisher is drawn inside the camera, so it moves with the push.
    await expect(page.locator('.arena-camera .fx-finisher-reel[data-finisher-reel="rei"] .fx-frame').first()).toBeAttached();

    // The freeze and PERFECT.
    await expect(page.locator('.fx-finisher-perfect')).toBeVisible();
    await expect.poll(() => page.locator('.arena-world').evaluate((el) => getComputedStyle(el).filter)).toMatch(/grayscale\(0\.85\)/);
    await expect(page.locator('.arena-camera')).toHaveClass(/stage--paused/);

    // The camera pushes in to 1.35, or less where both fighters would not fit (a phone).
    const push = Number(await finisher.getAttribute('data-push'));
    info.annotations.push({ type: 'push', description: String(push) });
    if (info.project.use.isMobile) {
      expect(push).toBeGreaterThanOrEqual(1);
      expect(push).toBeLessThanOrEqual(1.35);
    } else {
      expect(push).toBe(1.35);
    }
    await expect.poll(() => cameraScale(page), { timeout: 3000 }).toBeCloseTo(push, 2);
    // Pushed in, both fighters are still in the frame: everything their sprites paint.
    const frame = (await page.locator('.arena-frame').boundingBox())!;
    for (const side of ['player', 'opponent']) {
      const fig = await page.locator(`.arena-fighter--${side} .pfig-body`).first().boundingBox();
      expect(fig!.x, side).toBeGreaterThanOrEqual(frame.x - 2);
      expect(fig!.x + fig!.width, side).toBeLessThanOrEqual(frame.x + frame.width + 2);
    }

    // The name prints, the loser has dropped out, the winner poses.
    await expect(page.locator('.fx-finisher-letter').last()).toBeVisible({ timeout: 5000 });
    await expect(page.locator('.fx-finisher-name')).toHaveText('Thousand Fists');
    await expect.poll(() => page.locator('.arena-fighter--opponent').evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
    await expect(page.locator('.arena-fighter--player .pfig-arm[data-frame="win"]')).toBeVisible();

    // Then the result, which fades in, with PERFECT beside the score.
    const result = page.locator('main.result');
    await expect(result).toBeVisible({ timeout: 4000 });
    const took = Date.now() - started;
    expect(took, 'the whole sequence plays').toBeGreaterThan(3500);
    expect(took).toBeLessThan(6500);
    await page.clock.resume();
    await expect(result).toHaveAttribute('data-perfect', 'true');
    await expect(result.locator('.result-score')).toHaveAttribute('aria-label', `Rounds: you 3, ${OUTCOMES.perfect.handle} 0`);
    const score = (await result.locator('.result-score').boundingBox())!;
    const badge = (await result.locator('.result-perfect').boundingBox())!;
    expect(badge.x, 'the badge is to the right of the score').toBeGreaterThanOrEqual(score.x + score.width - 1);
    expect(Math.abs(badge.y + badge.height / 2 - (score.y + score.height / 2)), 'the badge is on the score’s line').toBeLessThan(score.height / 2);
    expect(problems).toEqual([]);
  });

  for (const name of ['threeOne', 'threeTwo'] as const) {
    const o = OUTCOMES[name];
    test(`never fires on a ${o.score.join('–')}`, async ({ page, baseURL }, info) => {
      const problems = await watch(page, baseURL!);
      await startSeeded(page, info, o);
      expect(await playOut(page, info, o, false)).toEqual([]);
      const result = page.locator('main.result');
      await expect(result.locator('.result-score')).toHaveAttribute('aria-label', `Rounds: you ${o.score[0]}, ${o.handle} ${o.score[1]}`);
      await expect(result.getByRole('heading', { level: 1 })).toHaveText('Victory');
      await expect(result).not.toHaveAttribute('data-perfect');
      await expect(result.locator('.result-perfect')).toHaveCount(0);
      expect(problems).toEqual([]);
    });
  }

  test('a key or a tap skips it', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!);
    await startSeeded(page, info, OUTCOMES.perfect);
    await playOut(page, info, OUTCOMES.perfect, true);
    await expect(page.locator('.fx-finisher-perfect')).toBeVisible();
    await page.waitForTimeout(400);
    const started = Date.now();
    if (info.project.use.isMobile) await page.locator('.arena-frame').tap();
    else await page.keyboard.press('x');
    const result = page.locator('main.result');
    await expect(result).toBeVisible({ timeout: 1000 });
    expect(Date.now() - started).toBeLessThan(1000);
    // A skipped finisher still counts as a perfect, and the tap or key went no further.
    await expect(result).toHaveAttribute('data-perfect', 'true');
    await page.waitForTimeout(300);
    await expect(result.getByRole('heading', { level: 1 })).toHaveText('Victory');
    expect(problems).toEqual([]);
  });

  test('the Skip button skips it, and a lone modifier key does not', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!);
    await startSeeded(page, info, OUTCOMES.perfect);
    await playOut(page, info, OUTCOMES.perfect, true);
    await expect(page.locator('.fx-finisher-perfect')).toBeVisible();
    await page.waitForTimeout(200);
    if (!info.project.use.isMobile) {
      await page.keyboard.press('Shift');
      await page.waitForTimeout(200);
      await expect(page.locator('.fx-finisher')).toHaveCount(1);
    }
    await press(page.getByRole('button', { name: 'Skip the finisher' }), info);
    await expect(page.locator('main.result')).toBeVisible({ timeout: 1000 });
    expect(problems).toEqual([]);
  });

  test('with reduced motion it runs the short version: no push, no shake, no flash, under 1.5 s', async ({ page, baseURL }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await recordAnimations(page);
    const problems = await watch(page, baseURL!);
    await startSeeded(page, info, OUTCOMES.perfect);
    await playOut(page, info, OUTCOMES.perfect, true);
    const started = Date.now();
    const finisher = page.locator('.fx-finisher');
    await expect(finisher).toHaveAttribute('data-short', 'true');
    await expect(finisher).toHaveAttribute('data-push', '1.00');
    await expect(page.locator('.fx-finisher-perfect')).toBeVisible();

    // Every animation it starts is over by 1.3 s; none moves the camera or flashes.
    const timing = await page.evaluate(() => {
      const anims = (window as unknown as { __anims: Animation[] }).__anims;
      const ends = anims.map((a) => {
        const t = a.effect!.getComputedTiming();
        return Number(t.endTime);
      });
      const targets = anims.map((a) => ((a.effect as KeyframeEffect).target as Element | null)?.getAttribute('class') ?? '');
      return { end: Math.max(...ends), camera: targets.filter((c) => c.includes('arena-camera')).length, flash: targets.filter((c) => c.includes('fx-finisher-flash')).length };
    });
    expect(timing.end).toBeLessThanOrEqual(1300);
    expect(timing.camera).toBe(0);
    expect(timing.flash).toBe(0);
    for (let i = 0; i < 4; i++) {
      expect(await cameraScale(page)).toBe(1);
      await page.waitForTimeout(150);
    }
    // The loser is gone and the name shows whole, all at once.
    await expect.poll(() => page.locator('.arena-fighter--opponent').evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
    await expect(page.locator('.fx-finisher-letter').first()).toBeVisible();
    await expect(page.locator('.fx-finisher-letter').last()).toBeVisible();

    const result = page.locator('main.result');
    await expect(result).toBeVisible({ timeout: 2500 });
    // 1.3 s, plus however long this test took to notice it start and end.
    expect(Date.now() - started).toBeLessThan(2500);
    await expect(result.locator('.result-perfect')).toBeVisible();
    expect(problems).toEqual([]);
  });
});

/* -------------------------------------------------------------- the lab */

const FIGHTERS = [
  ['rei', 'Rei', 'Thousand Fists', 1120],
  ['nok', 'Nok', 'Ruin of the Ram', 1260],
  ['jiwoo', 'Ji-woo', 'Storm of Nine', 1300],
  ['ana', 'Ana', 'Wheel of the Moon', 1000],
  ['meilin', 'Mei Lin', 'Centerline Collapse', 1300],
  ['dmitri', 'Dmitri', 'Mountain Falls', 980],
  ['tetsuya', 'Tetsuya', 'Immovable', 680],
  ['ravi', 'Ravi', 'Coil of the Serpent', 1160],
] as const;

/** FINISHER_TIMING in src/fx/finisherReels.ts: when the fighter's own finisher starts, and the end. */
const ATTACK = 1100;
const END = 4500;

type Span = { x0: number; x1: number };

/**
 * Hold every animation at t ms and measure, in "toward" coordinates: x runs from the
 * winner to the loser, whichever side the winner is on.
 */
function momentAt(page: Page, t: number, from: 'left' | 'right') {
  return page.evaluate(
    ({ t, from }) => {
      for (const a of (window as unknown as { __anims: Animation[] }).__anims) {
        a.pause();
        a.currentTime = t;
      }
      const flip = (r: DOMRect) => (from === 'left' ? { x0: r.left, x1: r.right } : { x0: -r.right, x1: -r.left });
      let fx: Span | null = null;
      for (const g of document.querySelectorAll('.fx-finisher-reel .fx-frame')) {
        if (getComputedStyle(g).visibility !== 'visible') continue;
        const r = g.getBoundingClientRect();
        if (r.width === 0) continue;
        const s = flip(r);
        fx = fx ? { x0: Math.min(fx.x0, s.x0), x1: Math.max(fx.x1, s.x1) } : s;
      }
      const boxes = [...document.querySelectorAll('.lab-fighter-art')] as [HTMLElement, HTMLElement];
      const [winner, loser] = from === 'left' ? boxes : [boxes[1], boxes[0]];
      const arm = [...winner.querySelectorAll('.pfig-arm')].find((el) => getComputedStyle(el).visibility === 'visible')?.getAttribute('data-frame') ?? '';
      const camera = document.querySelector('[data-finisher-camera]')!;
      return {
        fx,
        winner: flip(winner.getBoundingClientRect()),
        loser: flip(loser.getBoundingClientRect()),
        loserOpacity: getComputedStyle(loser).opacity,
        arm,
        scale: new DOMMatrix(getComputedStyle(camera).transform).a,
      };
    },
    { t, from },
  );
}

async function pick(page: Page, side: 'Left' | 'Right', name: string) {
  const button = page.getByRole('group', { name: `${side} fighter` }).getByRole('button', { name, exact: true });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

test.describe('every finisher, in the rig lab', () => {
  for (const [id, name, label, contact] of FIGHTERS) {
    test(`${name}'s ${label} lands from both sides and cleans up`, async ({ page }) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(String(e)));
      page.on('console', (m) => {
        if (m.type() === 'error') problems.push(m.text());
      });
      await recordAnimations(page);
      // Hold the timers, so the finisher's fallback can't end it while the test holds its animations.
      await page.clock.install({ time: new Date('2026-12-01T00:00:00Z') });
      await page.clock.pauseAt(new Date('2026-12-01T00:00:01Z'));
      await page.goto('/#lab');

      for (const from of ['left', 'right'] as const) {
        const other = FIGHTERS[(FIGHTERS.findIndex(([f]) => f === id) + 3) % FIGHTERS.length]![1];
        await pick(page, from === 'left' ? 'Left' : 'Right', name);
        await pick(page, from === 'left' ? 'Right' : 'Left', other);
        await page.evaluate(() => {
          (window as unknown as { __anims: Animation[] }).__anims = [];
        });
        await page.getByRole('group', { name: 'Finisher' }).getByRole('button', { name: `${label} from the ${from}` }).click();

        const finisher = page.locator('.fx-finisher');
        await expect(finisher).toHaveAttribute('data-finisher', id);
        await expect(finisher).toHaveAttribute('data-from', from);
        await expect(page.locator(`.lab-stage .fx-finisher-reel[data-finisher-reel="${id}"]`)).toHaveCount(1);
        await page.waitForFunction(() => (window as unknown as { __anims: Animation[] }).__anims.length > 10);
        // On a phone the lab's two fighters fill the width already, so it may not push in at all.
        const push = Number(await finisher.getAttribute('data-push'));
        expect(push).toBeGreaterThanOrEqual(1);
        expect(push).toBeLessThanOrEqual(1.35);

        // The camera has pushed in by the time the attack starts.
        const ready = await momentAt(page, ATTACK + 10, from);
        expect(ready.scale).toBeCloseTo(push, 2);
        expect(ready.loserOpacity).toBe('1');

        // At the hit it is drawn on the loser: it reaches well into their box, and it is
        // centred nearer the loser than the winner (drawn the wrong way, it would not be).
        const hit = await momentAt(page, ATTACK + contact + 10, from);
        expect(hit.fx, `${label} from the ${from}: nothing drawn at the hit`).not.toBeNull();
        const into = (hit.fx!.x1 - hit.loser.x0) / (hit.loser.x1 - hit.loser.x0);
        expect(into, `${label} from the ${from} falls short`).toBeGreaterThan(0.25);
        expect(hit.fx!.x0, `${label} from the ${from} is all past the loser`).toBeLessThan(hit.loser.x1);
        const middle = (s: Span) => (s.x0 + s.x1) / 2;
        expect(middle(hit.fx!), `${label} from the ${from} is drawn the wrong way`).toBeGreaterThan(middle(hit.winner));

        // At the end the loser is gone and the winner holds the victory pose.
        const end = await momentAt(page, END - 50, from);
        expect(end.loserOpacity).toBe('0');
        expect(end.arm).toBe('win');

        // Skipped, it leaves nothing behind: no overlay, no pixels, no push, no freeze,
        // and the fighters back under the page's own styles.
        await page.getByRole('button', { name: 'Skip the finisher' }).click();
        await expect(finisher).toHaveCount(0);
        await expect(page.locator('.fx-finisher-reel')).toHaveCount(0);
        const after = await page.evaluate(() => {
          const camera = document.querySelector('[data-finisher-camera]')!;
          return {
            classes: camera.className,
            transform: getComputedStyle(camera).transform,
            opacities: [...document.querySelectorAll('.lab-fighter-art')].map((el) => getComputedStyle(el).opacity),
            scripted: document.getAnimations().filter((a) => !(a instanceof CSSAnimation) && a.playState !== 'idle').length,
          };
        });
        expect(after.classes).not.toMatch(/fx-frozen|stage--paused/);
        expect(after.transform).toBe('none');
        expect(after.opacities).toEqual(['1', '1']);
        expect(after.scripted).toBe(0);
      }
      expect(problems).toEqual([]);
    });
  }
});
