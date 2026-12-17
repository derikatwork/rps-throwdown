// Seeded guest matches that end a known way (see e2e/outcomes.ts): the finisher tests
// use them, and so does the account tests' check of the guest sign-up prompt.
import { expect, type Page, type TestInfo } from '@playwright/test';
import { MOVES } from '../src/game/types';
import { press, startMatch } from './helpers';
import { SEED, type Outcome } from './outcomes';

/** Answer the game's one request for random numbers (the match seed) with SEED. */
export async function fixSeed(page: Page) {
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
export async function startSeeded(page: Page, info: TestInfo, o: Outcome) {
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
export async function playOut(page: Page, info: TestInfo, o: Outcome, untilFinisher: boolean): Promise<string[]> {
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
