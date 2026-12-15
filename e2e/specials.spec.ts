// Milestone 5's check: all eight specials fire in the correct direction on both sides of
// the screen and clean up their DOM nodes. Each is fired in the rig lab, where any
// fighter can fire from either side; the test stops the animation clock at points along
// the special's flight and measures where it is drawn against the two fighters' boxes.
// e2e/match.spec.ts checks the arena fires the right one at the right side in real matches.
import { expect, test, type Page } from '@playwright/test';

const FIGHTERS = [
  ['rei', 'Rei'],
  ['nok', 'Nok'],
  ['jiwoo', 'Ji-woo'],
  ['ana', 'Ana'],
  ['meilin', 'Mei Lin'],
  ['dmitri', 'Dmitri'],
  ['tetsuya', 'Tetsuya'],
  ['ravi', 'Ravi'],
] as const;

/** SPECIAL_TIMING.contact in src/fx/specials.tsx. */
const CONTACT = 320;

/** Record every Web Animation the page starts, so the test can hold one at a moment. */
async function recordAnimations(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __anims: Animation[] };
    w.__anims = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
      const a = animate.apply(this, args);
      w.__anims.push(a);
      return a;
    };
  });
}

type Span = { x0: number; x1: number };
type Moment = { fx: Span | null; winner: Span; loser: Span; k: number };

/**
 * Hold every animation at t ms and measure, in "toward" coordinates: x runs from the
 * winner to the loser, whichever side the winner is on, so one set of checks covers both.
 */
function momentAt(page: Page, t: number, from: 'left' | 'right'): Promise<Moment> {
  return page.evaluate(
    ({ t, from }) => {
      for (const a of (window as unknown as { __anims: Animation[] }).__anims) {
        a.pause();
        a.currentTime = t;
      }
      const flip = (r: DOMRect) => (from === 'left' ? { x0: r.left, x1: r.right } : { x0: -r.right, x1: -r.left });
      let fx: { x0: number; x1: number } | null = null;
      for (const g of document.querySelectorAll('.fx-special .fx-frame')) {
        if (getComputedStyle(g).visibility !== 'visible') continue;
        const r = g.getBoundingClientRect();
        if (r.width === 0) continue;
        const s = flip(r);
        fx = fx ? { x0: Math.min(fx.x0, s.x0), x1: Math.max(fx.x1, s.x1) } : s;
      }
      const [left, right] = [...document.querySelectorAll('.lab-fighter-art')].map((el) => el.getBoundingClientRect()) as [DOMRect, DOMRect];
      const [winner, loser] = from === 'left' ? [left, right] : [right, left];
      return { fx, winner: flip(winner), loser: flip(loser), k: winner.height / 90 };
    },
    { t, from },
  );
}

async function pick(page: Page, side: 'Left' | 'Right', name: string) {
  const button = page.getByRole('group', { name: `${side} fighter` }).getByRole('button', { name, exact: true });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

test.describe('the specials', () => {
  for (const [id, name] of FIGHTERS) {
    test(`${name} fires the right way from both sides and cleans up`, async ({ page }) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(String(e)));
      page.on('console', (m) => {
        if (m.type() === 'error') problems.push(m.text());
      });
      await recordAnimations(page);
      await page.goto('/#lab');

      for (const from of ['left', 'right'] as const) {
        // The fighter fires at the next one along the roster.
        const other = FIGHTERS[(FIGHTERS.findIndex(([f]) => f === id) + 1) % FIGHTERS.length]![1];
        await pick(page, from === 'left' ? 'Left' : 'Right', name);
        await pick(page, from === 'left' ? 'Right' : 'Left', other);
        await page.evaluate(() => {
          (window as unknown as { __anims: Animation[] }).__anims = [];
        });
        await page.getByRole('button', { name: new RegExp(`from the ${from}$`) }).click();

        const fx = page.locator('.fx-special');
        await expect(fx).toHaveCount(1);
        await expect(fx).toHaveAttribute('data-special', id);
        await expect(fx).toHaveAttribute('data-from', from);
        await page.waitForFunction(() => (window as unknown as { __anims: Animation[] }).__anims.length > 0);

        // It leaves from the front of the winner, where the fist is: its back edge is in
        // the half of the winner's box that faces the loser.
        const start = await momentAt(page, 0, from);
        expect(start.fx, `${name} from the ${from}: nothing drawn at the start`).not.toBeNull();
        expect(start.fx!.x0, `${name} from the ${from} starts behind the winner`).toBeGreaterThanOrEqual((start.winner.x0 + start.winner.x1) / 2);
        expect(start.fx!.x0, `${name} from the ${from} starts in front of the winner`).toBeLessThan(start.winner.x1);

        // Its leading edge only moves toward the loser on the way.
        let lead = -Infinity;
        for (let t = 0; t < CONTACT; t += 40) {
          const m = await momentAt(page, t + 10, from);
          if (!m.fx) continue;
          expect(m.fx.x1, `${name} from the ${from} pulls back at ${t + 10} ms`).toBeGreaterThanOrEqual(lead - 3 * m.k);
          lead = Math.max(lead, m.fx.x1);
        }

        // At the hit, its leading edge is in the loser's box.
        const hit = await momentAt(page, CONTACT + 10, from);
        expect(hit.fx, `${name} from the ${from}: nothing drawn at the hit`).not.toBeNull();
        expect(hit.fx!.x1, `${name} from the ${from} falls short`).toBeGreaterThan(hit.loser.x0);
        expect(hit.fx!.x1, `${name} from the ${from} overshoots`).toBeLessThanOrEqual(hit.loser.x1 + 2 * hit.k);

        // Let it run out at its own pace: it removes itself and puts both fighters back.
        await page.evaluate(() => (window as unknown as { __anims: Animation[] }).__anims.forEach((a) => a.play()));
        await expect(fx).toHaveCount(0, { timeout: 3000 });
        await expect(page.locator('.fx-frame')).toHaveCount(0);
        const leftovers = await page.evaluate(() =>
          [...document.querySelectorAll('.lab-fighter-art')].map((el) => ({ animations: el.getAnimations().length, transform: getComputedStyle(el).transform })),
        );
        expect(leftovers).toEqual([
          { animations: 0, transform: 'none' },
          { animations: 0, transform: 'none' },
        ]);
      }
      expect(problems).toEqual([]);
    });
  }

  test('shows one still picture with reduced motion, and moves nobody', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await recordAnimations(page);
    await page.goto('/#lab');
    await pick(page, 'Left', 'Dmitri');
    await page.getByRole('button', { name: /from the left$/ }).click();
    const fx = page.locator('.fx-special');
    await expect(fx).toHaveAttribute('data-still', 'true');
    await expect(fx.locator('.fx-frame')).toHaveCount(1);
    // Only the still's own timing: no animation moves either fighter's box.
    const targets = await page.evaluate(() =>
      (window as unknown as { __anims: Animation[] }).__anims.map((a) => (a.effect as KeyframeEffect).target?.classList.contains('fx-frame')),
    );
    expect(targets.length).toBeGreaterThan(0);
    expect(targets.every(Boolean)).toBe(true);
    await expect(fx).toHaveCount(0, { timeout: 3000 });
  });
});
