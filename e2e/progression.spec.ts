// Milestone 8: progression and the account page. The NEW CHALLENGER card in the rig lab
// (no stack needed), a ranked win that unlocks fighters for real, and the account page
// at /account with its controls, against the local Supabase stack.
//
// The ranked test needs a win it can count on. The server seals the bot's next throw in
// the database before the player picks, so the test reads it there, as only the database
// owner can, and plays the throw that beats it. Matches the account page lists are
// recorded the way the play function records them: with the service role.
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { asService, deleteCreated, serviceKey, signUp as createPlayer, sql } from '../db/support';
import { MOVE_NAME, type Move } from '../src/game/types';
import { codeIn, linkIn, mailIds, needStack, newAccount, nextMail, pickStarter, session, signUp, type Account } from './accounts';
import { offGridType, press, watch } from './helpers';
import { bannerBlends, spriteBlends, stageBlends, stageBoxGrid, stageBoxProblems } from './pixels';
import { STACK } from './stack';

const card = (page: Page) => page.getByRole('dialog', { name: 'New challenger' });
const SHORT_NAMES = ['Rei', 'Nok', 'Ji-woo', 'Ana', 'Mei Lin', 'Dmitri', 'Tetsuya', 'Ravi'];
const size = (s: { width: number; height: number }) => `${s.width}×${s.height}`;

/**
 * A finished card ignores presses for CHALLENGER_GUARD_MS (400 ms) after it finishes, so a
 * double press can't close it unseen (review DEV-2). A player's next press comes later.
 */
const pause = (page: Page) => page.waitForTimeout(600);

/** Close the open card as a player would: a press finishes its beats, then a press closes it. */
async function closeCard(page: Page, info: TestInfo) {
  const open = card(page);
  const who = (await open.getAttribute('data-fighter'))!;
  const next = open.getByRole('button', { name: 'Continue' });
  if ((await open.getAttribute('data-phase')) !== 'done') await press(next, info);
  await expect(open).toHaveAttribute('data-phase', 'done');
  await pause(page);
  await press(next, info);
  await expect(page.locator(`.challenger[data-fighter="${who}"]`)).toHaveCount(0);
}

/** Two presses as fast as a double click, or a double tap on a phone. */
async function pressTwice(target: Locator, info: TestInfo) {
  if (info.project.use.hasTouch) {
    const box = (await target.boundingBox())!;
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await target.page().touchscreen.tap(at.x, at.y);
    await target.page().touchscreen.tap(at.x, at.y);
  } else await target.dblclick();
}

async function openCard(page: Page, info: TestInfo, who: string) {
  await page.goto('/#lab');
  await press(page.getByRole('group', { name: 'New challenger' }).getByRole('button', { name: who, exact: true }), info);
  await expect(card(page)).toBeVisible();
}

test.describe('the NEW CHALLENGER card', () => {
  test('plays its beats in order, then Continue takes the focus and dismisses it', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!);
    await openCard(page, info, 'Tetsuya');
    const dialog = card(page);
    // The card is named and described from the start, before anything has printed.
    await expect(dialog).toHaveAccessibleDescription(/Ozeki Tetsuya\s*Sumo/);
    await expect(dialog).toBeFocused();
    const seen: string[] = [];
    await expect
      .poll(
        async () => {
          const phase = (await dialog.getAttribute('data-phase')) ?? '';
          if (seen.at(-1) !== phase) seen.push(phase);
          return phase;
        },
        { intervals: [50], timeout: 8000 },
      )
      .toBe('done');
    // Beats only move forward, and the walk, the pose and the banner were all seen.
    const order = ['stage', 'enter', 'pose', 'name', 'art', 'banner', 'done'];
    expect(seen.map((p) => order.indexOf(p))).toEqual([...seen.map((p) => order.indexOf(p))].sort((a, b) => a - b));
    expect(seen).toEqual(expect.arrayContaining(['enter', 'banner', 'done']));
    await expect(dialog).not.toHaveAttribute('data-still');
    await expect(dialog.locator('.challenger-banner')).toHaveText('New challenger');
    await expect(dialog.locator('.challenger-fighter .fig')).toHaveAttribute('data-state', 'win');
    await expect(dialog).toContainText('Now in fighter select.');
    const next = dialog.getByRole('button', { name: 'Continue' });
    await expect(next).toBeFocused();
    // One control: Tab keeps the focus on it rather than leaving the card.
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    await pause(page);
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('a key or a tap during the beats shows the finished card without dismissing it', async ({ page }, info) => {
    await openCard(page, info, 'Ravi');
    const dialog = card(page);
    await expect(dialog).toHaveAttribute('data-phase', 'stage');
    // A key pressed to skip is never taken as Continue, even Enter.
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveAttribute('data-phase', 'done');
    await expect(dialog).toHaveAttribute('data-still', '');
    await expect(dialog.getByRole('button', { name: 'Continue' })).toBeFocused();
    await expect(dialog).toBeVisible();
    await pause(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await press(page.getByRole('group', { name: 'New challenger' }).getByRole('button', { name: 'Ana', exact: true }), info);
    await expect(card(page)).toHaveAttribute('data-phase', /stage|enter/);
    await press(card(page).locator('.challenger-stage'), info);
    await expect(card(page)).toHaveAttribute('data-phase', 'done');
    await expect(card(page)).toBeVisible();
    await pause(page);
    await press(card(page).getByRole('button', { name: 'Continue' }), info);
    await expect(card(page)).toHaveCount(0);
  });

  test('two fighters unlocked at once get a card each, in turn', async ({ page }, info) => {
    await page.goto('/#lab');
    await press(page.getByRole('group', { name: 'New challenger' }).getByRole('button', { name: 'Rei + Nok' }), info);
    await expect(card(page)).toHaveAttribute('data-fighter', 'rei');
    await expect(card(page)).toContainText('Unlocked 1 of 2');
    // During the beats, Continue finishes the card; once it is finished, it closes it.
    await press(card(page).getByRole('button', { name: 'Continue' }), info);
    await expect(card(page)).toHaveAttribute('data-still', '');
    await expect(card(page)).toHaveAttribute('data-fighter', 'rei');
    await pause(page);
    await press(card(page).getByRole('button', { name: 'Continue' }), info);
    await expect(card(page)).toHaveAttribute('data-fighter', 'nok');
    await expect(card(page)).toContainText('Unlocked 2 of 2');
    // The second card plays from the start, rather than inheriting the first one's end.
    await expect(card(page)).toHaveAttribute('data-phase', 'stage');
    await closeCard(page, info);
    await expect(card(page)).toHaveCount(0);
  });

  test('a double click or a double tap on Continue closes one card, and the next is seen', async ({ page }, info) => {
    await page.goto('/#lab');
    await press(page.getByRole('group', { name: 'New challenger' }).getByRole('button', { name: 'Rei + Nok' }), info);
    // During the beats: the first press finishes the card, and the second comes too soon
    // after to close it.
    await expect(card(page)).toHaveAttribute('data-phase', /stage|enter/);
    await pressTwice(card(page).getByRole('button', { name: 'Continue' }), info);
    await expect(card(page)).toHaveAttribute('data-fighter', 'rei');
    await expect(card(page)).toHaveAttribute('data-still', '');
    await pause(page);
    await expect(card(page)).toHaveAttribute('data-fighter', 'rei');
    // The second press lands on the next card as it opens: it shows that card finished,
    // and never closes it unseen (review DEV-2).
    await pressTwice(card(page).getByRole('button', { name: 'Continue' }), info);
    await expect(card(page)).toHaveAttribute('data-fighter', 'nok');
    await expect(card(page)).toContainText('Unlocked 2 of 2');
    await pause(page);
    await expect(card(page)).toBeVisible();
    // On a finished card, the second press of a double comes too soon to count.
    await expect(card(page)).toHaveAttribute('data-phase', 'done', { timeout: 8000 });
    await pause(page);
    await pressTwice(card(page).getByRole('button', { name: 'Continue' }), info);
    await expect(card(page)).toHaveCount(0);
  });

  test('keys mashed during the beats finish the card, and it stays until a key after', async ({ page }, info) => {
    await openCard(page, info, 'Mei Lin');
    // Modifiers and browser keys are left alone (review UX-5).
    for (const key of ['Shift', 'Control', 'F6']) await page.keyboard.press(key);
    await expect(card(page)).not.toHaveAttribute('data-still');
    for (let i = 0; i < 4; i++) await page.keyboard.press(i % 2 ? 'Space' : 'Enter');
    await expect(card(page)).toHaveAttribute('data-phase', 'done');
    await expect(card(page)).toHaveAttribute('data-still', '');
    await expect(card(page).getByRole('button', { name: 'Continue' })).toBeFocused();
    await pause(page);
    await expect(card(page)).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(card(page)).toHaveCount(0);
  });

  test('with reduced motion the card opens finished', async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openCard(page, info, 'Dmitri');
    await expect(card(page)).toHaveAttribute('data-phase', 'done');
    await expect(card(page)).toHaveAttribute('data-still', '');
    await expect(card(page).getByRole('button', { name: 'Continue' })).toBeFocused();
    const animations = await card(page).evaluate(
      (el) => el.getAnimations({ subtree: true }).filter((a) => (a as CSSAnimation).animationName?.startsWith('challenger')).length,
    );
    expect(animations).toBe(0);
  });

  test('the finished card sets its type on the pixel grid and every name on one line, at every size', async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const s of [page.viewportSize()!, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(s);
      for (const who of SHORT_NAMES) {
        await openCard(page, info, who);
        const open = card(page);
        await expect(open).toHaveAttribute('data-phase', 'done');
        // Sizes in the font's steps and weight 400 only (review ART-2, UX-3).
        expect(await offGridType(open), `${who} at ${size(s)}`).toEqual([]);
        const fit = await open.evaluate((el) => {
          const column = el.querySelector('.challenger-who')!.getBoundingClientRect();
          const name = el.querySelector('.challenger-name')!;
          const box = name.getBoundingClientRect();
          return {
            inside: box.left >= column.left - 0.5 && box.right <= column.right + 0.5,
            sideways: el.scrollWidth - el.clientWidth,
            // Uppercase, as on every other fighter card (review UX-14).
            casing: getComputedStyle(name).textTransform,
          };
        });
        expect(fit, `${who} at ${size(s)}`).toEqual({ inside: true, sideways: 0, casing: 'uppercase' });
        await page.goto('about:blank'); // so the next goto loads the lab afresh
      }
    }
  });

  test("the stage slides in inside the card's frame, and the screen doesn't scroll sideways", async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openCard(page, info, 'Ana');
    // A frame of the slide, held: the stage half way in from the right (review UX-4).
    const held = await card(page).evaluate((el) => {
      const stage = el.querySelector<HTMLElement>('.challenger-stage')!;
      stage.style.animation = 'none';
      stage.style.left = '55%';
      return {
        sideways: el.scrollWidth - el.clientWidth,
        overflowX: getComputedStyle(el).overflowX,
        card: getComputedStyle(el.querySelector('.challenger-card')!).overflow,
      };
    });
    expect(held).toEqual({ sideways: 0, overflowX: 'hidden', card: 'clip' });
  });

  test('every frame of its motion is drawn on the pixel grid (review ART-1, ART-7, ART-8)', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'Exact colours hold only at a whole device-pixel ratio');
    test.setTimeout(240_000);
    // The band's own colours: its text, its fill and the text's shadow.
    const BAND = ['#ffe680', '#b3163a', '#07060b'];
    const desk = { width: 1280, height: 900 };
    const runs = [
      ...SHORT_NAMES.map((who) => [who, desk] as const),
      ...(['Rei', 'Ravi'] as const).map((who) => [who, { width: 390, height: 844 }] as const),
      ...(['Ana', 'Tetsuya'] as const).map((who) => [who, { width: 320, height: 568 }] as const),
    ];
    for (const [who, s] of runs) {
      const at = `${who} at ${size(s)}`;
      await page.setViewportSize(s);
      await page.goto('about:blank');
      await page.clock.install();
      await page.goto('/#lab');
      // The clock stopped, so the beats move on only when the test moves it: taking the
      // screenshots takes real time (review: the beats ran on under a loaded machine).
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
      // And every animation starts paused, so none plays out (and is gone) before it is held:
      // CSS animations run on real time, not the page's clock.
      await page.evaluate(() => {
        const style = document.createElement('style');
        style.id = 'held';
        style.textContent = '*, *::before, *::after { animation-play-state: paused !important; }';
        document.head.append(style);
      });
      await press(page.getByRole('group', { name: 'New challenger' }).getByRole('button', { name: who, exact: true }), info);
      const open = card(page);
      await expect(open).toBeVisible();
      const window = open.locator('.stage-box-window');
      expect(await stageBoxGrid(window), at).toEqual([]);
      /** Moves the clock on until the card reaches a beat (the shortest is 320 ms). */
      const reach = async (phase: string) => {
        for (let i = 0; i < 100 && (await open.getAttribute('data-phase')) !== phase; i++) await page.clock.runFor(40);
        await expect(open, at).toHaveAttribute('data-phase', phase);
      };
      /** Stops every animation in the card, and holds the named one at a moment. */
      const hold = (name: string, ms: number) =>
        open.evaluate(
          (el, [name, ms]) => {
            const all = el.getAnimations({ subtree: true });
            for (const a of all) a.pause();
            const held = all.find((a) => (a as CSSAnimation).animationName === name);
            if (held) held.currentTime = ms;
            return Boolean(held);
          },
          [name, ms] as const,
        );
      const blends: string[] = [];
      const count = async (frame: string, r: Promise<{ stray: number; total: number }>) => {
        const { stray, total } = await r;
        if (stray > 0) blends.push(`${frame}: ${stray} of ${total}`);
        return total;
      };

      // The stage slides in from the right in six frames (480 ms, steps(6)).
      await reach('stage');
      let seen = 0;
      for (let k = 0; k < 6; k++) {
        expect(await hold('challenger-slide', (k + 0.5) * 80), at).toBe(true);
        seen += await count(`slide ${k}`, stageBlends(window));
      }
      expect(seen, `${at}: the stage is seen as it slides`).toBeGreaterThan(0);
      // stageBlends hid the fighter; show it, and let the slide end.
      await open.evaluate((el) => {
        for (const f of el.querySelectorAll<HTMLElement>('.stage-box-fighter')) f.style.visibility = '';
        el.getAnimations({ subtree: true }).find((a) => (a as CSSAnimation).animationName === 'challenger-slide')?.finish();
      });

      // The fighter walks on in eight frames (640 ms, steps(8)).
      await reach('enter');
      seen = 0;
      for (let k = 0; k < 8; k++) {
        expect(await hold('challenger-walk', (k + 0.5) * 80), at).toBe(true);
        seen += await count(`walk ${k}`, spriteBlends(window));
      }
      expect(seen, `${at}: the fighter is seen as they walk on`).toBeGreaterThan(0);

      // The banner is stamped at 3×, 2× and 1× its size (320 ms, three frames).
      await reach('banner');
      await open.evaluate((el) => {
        for (const b of el.querySelectorAll<HTMLElement>('.challenger-banner')) b.style.visibility = '';
      });
      for (let k = 0; k < 3; k++) {
        expect(await hold('challenger-stamp', (k + 0.5) * 106), at).toBe(true);
        await count(`stamp ${k}`, bannerBlends(window, BAND));
      }

      // Finished: both breath frames, held, then the breath running.
      await reach('done');
      for (const ms of [0, 900]) {
        expect(await hold('pfig-breath-out', ms), at).toBe(true);
        await count(`breath at ${ms} ms`, spriteBlends(window));
      }
      await open.evaluate((el) => {
        document.getElementById('held')?.remove();
        el.getAnimations({ subtree: true }).forEach((a) => a.play());
      });
      for (let k = 0; k < 2; k++) {
        await page.waitForTimeout(900); // one sample in each half of the 1.8 s breath
        await count(`breathing ${k}`, spriteBlends(window));
      }
      expect(blends, `${at}: frames with blended pixels`).toEqual([]);
    }
  });
});

/* ------------------------------------------------------------ with the stack */

const win = { player: 'strike', opponent: 'grapple', outcome: 'win' };
const loss = { player: 'strike', opponent: 'guard', outcome: 'loss' };
const MATCH = {
  /** 3–1 */
  win: [loss, win, win, win],
  /** 3–0: perfect, and a finisher landed. */
  perfect: [win, win, win],
  /** 1–3 */
  loss: [win, loss, loss, loss],
} as const;

/** Record a finished match for a player, as the play function does. Returns what it unlocked. */
async function record(userId: string, fighter: string, opponent: string, throws: readonly object[]): Promise<unknown> {
  const r = await asService('record_match', {
    p_user: userId,
    p_live_match: crypto.randomUUID(),
    p_fighter: fighter,
    p_opponent: opponent,
    p_handle: 'IronCrane_47',
    p_throws: throws,
    p_forfeit: false,
  });
  if (r.status !== 200) throw new Error(`record_match: ${r.status} ${r.text}`);
  return r.body;
}

/** The throw that beats each throw. */
const BEATEN_BY: Readonly<Record<Move, Move>> = { strike: 'guard', guard: 'grapple', grapple: 'strike' };

/** Play a ranked match to a 3–0 win by reading the bot's sealed throw before each pick. */
async function playToPerfectWin(page: Page, info: TestInfo, userId: string) {
  const buttons = page.getByRole('navigation', { name: 'Your throw' }).getByRole('button');
  for (let i = 0; i < 600; i++) {
    const now = await page.evaluate(() => ({
      phase: document.querySelector('main.arena')?.getAttribute('data-phase') ?? '',
      over: document.querySelector('main.result') !== null,
      canPick: document.querySelector('.throw-btn')?.getAttribute('aria-disabled') === 'false',
    }));
    if (now.over) return;
    if (now.phase === 'finisher') await page.keyboard.press('Space');
    else if (now.phase === 'picking' && now.canPick) {
      const sealed = sql(`select pending_move from private.live_matches where user_id = '${userId}'`) as Move;
      await press(buttons.filter({ hasText: MOVE_NAME[BEATEN_BY[sealed]] }), info).catch(() => {});
    }
    await page.waitForTimeout(200);
  }
  throw new Error('The match never finished');
}

const accountBar = (page: Page) => page.getByRole('navigation', { name: 'Account' });
/** The account page's heading: "Your account", then the handle (review UX-11). */
const accountHeading = (page: Page) => page.getByRole('heading', { level: 1 });
const titled = (handle: string) => `Your account: ${handle}`;

async function openAccountPage(page: Page, info: TestInfo, account: Account) {
  await page.goto('/');
  await expect(accountBar(page)).toContainText(`Signed in as ${account.handle}`);
  await press(accountBar(page).getByRole('button', { name: 'Account' }), info);
  await expect(page).toHaveURL(/\/account$/);
  await expect(accountHeading(page)).toHaveText(titled(account.handle));
  await expect(page).toHaveTitle('Account · Rock Paper Scissors Throwdown');
}

test.describe('progression and the account page', () => {
  test.describe.configure({ timeout: 180_000 });
  test.beforeEach(() => needStack(test.skip));

  test('a ranked win that unlocks fighters plays a card for each, and they are in select after', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    serviceKey(); // fail early, with a clear message, if the stack's key can't be had
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    const { userId } = await session(page);
    // Two wins on record. The next win is the third, which Nok asks for, and the third
    // in a row, which Dmitri asks for; a 3–0 win is also Mei Lin's perfect victory.
    expect(await record(userId, 'rei', 'ana', MATCH.win)).toEqual([]);
    expect(await record(userId, 'rei', 'dmitri', MATCH.win)).toEqual([]);

    // Select says how far along each locked fighter is.
    await page.reload();
    await press(page.getByRole('button', { name: 'Play' }), info);
    const nok = page.locator('.fighter-card--locked[data-fighter="nok"]');
    await expect(nok).toContainText('Win 3 matches');
    await expect(nok).toContainText('2 of 3 wins');
    await expect(page.locator('.fighter-card--locked[data-fighter="meilin"]')).toContainText('Win a perfect match (no round lost)');
    await expect(page.locator('.fighter-card--locked[data-fighter="dmitri"]')).toContainText('2 of 3 in a row');
    expect(await offGridType(page.locator('main'))).toEqual([]);
    // Signed in, there's nothing to sign up for.
    await expect(page.getByRole('button', { name: 'Sign up to earn fighters' })).toHaveCount(0);

    await press(page.getByRole('button', { name: /Rei Tamura/ }), info);
    await expect(page.locator('.hud-mode')).toHaveText('Ranked');
    await playToPerfectWin(page, info, userId);

    // The result holds for the cards, in roster order, before anything else.
    const result = page.locator('main.result');
    await expect(result).toHaveAttribute('inert', '');
    const unlocked = [
      ['nok', 'Nok Chaiyo'],
      ['meilin', 'Mei Lin Fok'],
      ['dmitri', 'Dmitri Volkov'],
    ];
    for (const [i, [id, name]] of unlocked.entries()) {
      await expect(card(page)).toHaveAttribute('data-fighter', id!);
      await expect(card(page)).toContainText(`Unlocked ${i + 1} of 3`);
      await expect(card(page)).toContainText(name!);
      if (i < 2) await closeCard(page, info);
    }
    // A double press on the last card closes it, and the rest of it doesn't land on the
    // result screen's buttons underneath (review DEV-2).
    await expect(card(page)).toHaveAttribute('data-phase', 'done', { timeout: 8000 });
    await pause(page);
    await pressTwice(card(page).getByRole('button', { name: 'Continue' }), info);
    await expect(card(page)).toHaveCount(0);
    await expect(result).not.toHaveAttribute('inert');
    await expect(result.getByRole('heading', { level: 1 })).toHaveText('Victory');
    await expect(result.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(result.locator('.result-unlocked')).toHaveText('Unlocked: Nok Chaiyo, Mei Lin Fok, Dmitri Volkov');
    // A perfect ranked result: score, badge, save line and unlocks, all on the pixel grid.
    expect(await offGridType(result)).toEqual([]);
    await pause(page);
    await expect(page.locator('main.result')).toBeVisible();

    // From now on they are in select, ready to pick.
    await press(page.getByRole('button', { name: 'Change fighter' }), info);
    for (const [, name] of unlocked) await expect(page.getByRole('button', { name: new RegExp(name!) })).toBeVisible();
    await expect(page.locator('.fighter-card--locked')).toHaveCount(4);
    expect(problems).toEqual([]);
  });

  test('cards a reload cut short play on the title, once', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    const { userId } = await session(page);
    expect(await record(userId, 'rei', 'ana', MATCH.win)).toEqual([]);
    expect(await record(userId, 'rei', 'dmitri', MATCH.win)).toEqual([]);
    await page.reload();
    await press(page.getByRole('button', { name: 'Play' }), info);
    await press(page.getByRole('button', { name: /Rei Tamura/ }), info);
    await playToPerfectWin(page, info, userId);

    // The first card is seen; the page reloads during the second (review QA-6).
    await expect(card(page)).toHaveAttribute('data-fighter', 'nok');
    await closeCard(page, info);
    await expect(card(page)).toHaveAttribute('data-fighter', 'meilin');
    await page.reload();

    // The title plays the two not yet seen, and stays out of reach until they close.
    const title = page.locator('main.title');
    await expect(card(page)).toHaveAttribute('data-fighter', 'meilin');
    await expect(card(page)).toContainText('Unlocked 1 of 2');
    await expect(title).toHaveAttribute('inert', '');
    await closeCard(page, info);
    await expect(card(page)).toHaveAttribute('data-fighter', 'dmitri');
    await expect(card(page)).toContainText('Unlocked 2 of 2');
    await expect(card(page)).toHaveAttribute('data-phase', 'done', { timeout: 8000 });
    await pause(page);
    await pressTwice(card(page).getByRole('button', { name: 'Continue' }), info);
    await expect(card(page)).toHaveCount(0);
    await expect(title).not.toHaveAttribute('inert');
    // The second press didn't land on Play.
    await pause(page);
    await expect(title).toBeVisible();

    // Seen now: a reload shows no card.
    await page.reload();
    await expect(title).toBeVisible();
    await page.waitForTimeout(500);
    await expect(card(page)).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('the account page shows the record, the roster, each fighter and the last ten matches', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    // The longest handle there can be, 16 letters, which must fit the heading on one line.
    const base = newAccount();
    const account = { ...base, handle: `${base.handle}_WWWWWWWWWWWWWWWW`.slice(0, 16) };
    await signUp(page, info, account);
    await pickStarter(page, info, 'Nok Chaiyo');
    const { userId } = await session(page);
    // Twelve matches, oldest first: the page lists the newest ten.
    for (let i = 0; i < 9; i++) await record(userId, 'nok', 'ana', MATCH.loss);
    expect(await record(userId, 'nok', 'rei', MATCH.perfect)).toEqual(['meilin']);
    await record(userId, 'nok', 'jiwoo', MATCH.loss);
    expect(await record(userId, 'nok', 'dmitri', MATCH.win)).toEqual(['rei']); // a second win

    await openAccountPage(page, info, account);
    await expect(page.getByText(/^Member since \w{3} \d{1,2}, \d{4}$/)).toBeVisible();
    await expect(page.getByRole('img', { name: 'Nok Chaiyo, your starter' })).toBeVisible();

    const record_ = page.getByRole('region', { name: 'Record' });
    const stat = (term: string) => record_.locator('.account-stat', { has: page.locator('dt', { hasText: new RegExp(`^${term}$`) }) }).locator('dd');
    await expect(stat('Wins')).toHaveText('2');
    await expect(stat('Losses')).toHaveText('10');
    await expect(stat('Win rate')).toHaveText('17%');
    await expect(stat('Perfect wins')).toHaveText('1');
    await expect(stat('Finishers landed')).toHaveText('1');
    await expect(stat('Current streak')).toHaveText('1');
    await expect(stat('Best streak')).toHaveText('1');

    const roster = page.getByRole('region', { name: 'Roster' });
    await expect(roster).toContainText('3 of 8 unlocked');
    await expect(roster.locator('.fighter-card')).toHaveCount(8);
    await expect(roster.locator('.fighter-card--locked')).toHaveCount(5);
    await expect(roster.locator('.fighter-card--locked[data-fighter="ana"]')).toContainText('2 of 5 wins');
    // Nothing on the account page is a button to pick a fighter.
    await expect(roster.getByRole('button')).toHaveCount(0);

    const fighters = page.getByRole('region', { name: 'Fighter records' });
    // One row per unlocked fighter, in roster order, played or not.
    await expect(fighters.locator('tbody tr')).toHaveCount(3);
    expect(await fighters.locator('tbody tr').evaluateAll((rows) => rows.map((r) => [...r.children].map((c) => c.textContent)))).toEqual([
      ['Rei', '0', '0', '0'],
      ['Nok', '12', '2', '1'],
      ['Mei Lin', '0', '0', '0'],
    ]);

    const recent = page.getByRole('region', { name: 'Recent matches' }).getByRole('listitem');
    await expect(recent).toHaveCount(10);
    await expect(recent.nth(0)).toContainText('Win 3–1');
    await expect(recent.nth(0)).toContainText('Nok vs Dmitri (CPU · IronCrane_47)');
    await expect(recent.nth(1)).toContainText('Loss 1–3');
    await expect(recent.nth(2)).toContainText('Win 3–0');
    await expect(recent.nth(2).locator('.tag-perfect')).toHaveText('Perfect');
    await expect(page.locator('.tag-perfect')).toHaveCount(1);

    // At each size: the type on the pixel grid, the handle on one line, and nothing wider
    // than the screen, down to 320 px (review ART-2, UX-6, UX-10).
    const first = page.viewportSize()!;
    for (const s of [first, { width: 320, height: 640 }, { width: 768, height: 1024 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(s);
      expect(await offGridType(page.locator('main')), size(s)).toEqual([]);
      const layout = await page.evaluate(() => {
        const name = document.querySelector('.account-handle-name')!;
        const px = (selector: string) => getComputedStyle(document.querySelector(selector)!).fontSize;
        return {
          oneLine: name.getBoundingClientRect().height < parseFloat(getComputedStyle(name).fontSize) * 2,
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          // Body size, not label size (review UX-15).
          keyLines: [px('.fighter-card-condition'), px('.fighter-card-progress')],
          warning: px('.account-warning'),
        };
      });
      const body = s.width >= 700 && s.height >= 520 ? '12px' : '10px';
      expect(layout, size(s)).toEqual({ oneLine: true, sideways: 0, keyLines: [body, body], warning: '10px' });
      // The starter and the roster, each fighter whole on their stage (review ART-7).
      expect(await stageBoxProblems(page.locator('main'), info), size(s)).toEqual([]);
    }
    await page.setViewportSize(first);

    // The address is the page's own: a reload stays, and Back and Forward move off and on.
    await page.reload();
    await expect(accountHeading(page)).toHaveText(titled(account.handle));
    await page.goto('/');
    await press(accountBar(page).getByRole('button', { name: 'Account' }), info);
    await expect(page).toHaveURL(/\/account$/);
    await page.goBack();
    await expect(page.locator('main.title')).toBeVisible();
    await expect(page).not.toHaveURL(/account/);
    await page.goForward();
    await expect(accountHeading(page)).toHaveText(titled(account.handle));
    await press(page.getByRole('button', { name: 'Back' }).first(), info);
    await expect(page.locator('main.title')).toBeVisible();
    await expect(page).not.toHaveURL(/account/);
    expect(problems).toEqual([]);
  });

  test('change the handle and the password, with each refusal explained at its field', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const other = await createPlayer();
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Ji-woo Han');
    await openAccountPage(page, info, account);
    // No matches yet: the win rate is a dash to see and words to hear (review UX-14).
    const rate = page.getByRole('region', { name: 'Record' }).locator('.account-stat', { hasText: 'Win rate' }).locator('dd');
    await expect(rate.locator('[aria-hidden="true"]')).toHaveText('–');
    await expect(rate.locator('.sr-only')).toHaveText('No matches yet');

    const handleForm = page.getByRole('form', { name: 'Change handle' });
    const handleField = handleForm.getByLabel('New handle');
    const saveHandle = handleForm.getByRole('button', { name: 'Save handle' });
    /** The answer is read out, and the field at fault is marked and has the focus (review UX-1, UX-9). */
    const refused = async (form: Locator, field: Locator, text: string) => {
      await expect(form.getByRole('alert')).toHaveText(text);
      await expect(field).toBeFocused();
      await expect(field).toHaveAttribute('aria-invalid', 'true');
    };
    for (const [typed, text] of [
      ['Sh1t_Lord', "That handle isn't allowed. Try another."],
      [other.handle.toLowerCase(), 'That handle is taken. Try another.'],
      ['ab', 'Handles are 3 to 16 letters, digits or underscores.'],
      [account.handle, "That's your handle already."],
    ] as const) {
      await handleField.fill(typed);
      await press(saveHandle, info);
      await refused(handleForm, handleField, text);
    }
    // Spaces around a handle aren't counted against its length (review UX-12).
    const renamed = `${account.handle.slice(0, 12)}_R2`.slice(0, 16);
    await handleField.fill(`  ${renamed} `);
    await press(saveHandle, info);
    await expect(handleForm.getByRole('status')).toHaveText(`Your handle is now ${renamed}.`);
    await expect(handleField).not.toHaveAttribute('aria-invalid');
    await expect(accountHeading(page)).toHaveText(titled(renamed));
    // One real change a day (review SEC-3).
    await handleField.fill(`${renamed.slice(0, 13)}_R3`);
    await press(saveHandle, info);
    await refused(handleForm, handleField, 'You changed your handle less than 24 hours ago. Try again later.');

    const passwordForm = page.getByRole('form', { name: 'Change password' });
    const current = passwordForm.getByLabel('Current password');
    const next = passwordForm.getByLabel(/^New password(?! again)/);
    const again = passwordForm.getByLabel('New password again');
    const fill = async (was: string, now: string, repeat = now) => {
      await current.fill(was);
      await next.fill(now);
      await again.fill(repeat);
      await press(passwordForm.getByRole('button', { name: 'Change password' }), info);
    };
    await fill('', 'battery-staple-2');
    await refused(passwordForm, current, 'Enter your current password.');
    await fill('not-my-password', 'battery-staple-2');
    await refused(passwordForm, current, "That isn't your current password.");
    await fill(account.password, 'battery-staple-2', 'battery-staple-3');
    await refused(passwordForm, again, "The new passwords don't match.");
    await fill(account.password, 'short');
    await refused(passwordForm, next, 'Passwords need at least 8 characters.');
    await fill(account.password, account.password);
    await refused(passwordForm, next, "That's your password already. Choose a new one.");
    await fill(account.password, 'battery-staple-2');
    await expect(passwordForm.getByRole('status')).toHaveText('Password changed.');
    // Supabase tells the owner, so a change they didn't make doesn't go unnoticed.
    await nextMail(account.email, /password was changed/);

    // Sign out from the page, then back in with the new password and the new handle.
    await press(page.getByRole('region', { name: 'Account settings' }).getByRole('button', { name: 'Sign out' }), info);
    await expect(accountBar(page)).toContainText('Playing as a guest');
    await expect(page).not.toHaveURL(/account/);
    await press(accountBar(page).getByRole('button', { name: 'Sign in' }), info);
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Password').fill(account.password);
    await press(page.locator('form').getByRole('button', { name: 'Sign in' }), info);
    await refused(page.getByRole('main'), page.getByLabel('Password'), "That email and password don't match an account.");
    await page.getByLabel('Password').fill('battery-staple-2');
    await press(page.locator('form').getByRole('button', { name: 'Sign in' }), info);
    await expect(accountBar(page)).toContainText(`Signed in as ${renamed}`);
    // The browser logs each refusal from the server: no current password, the wrong one, the
    // same password again, and the old password at sign-in.
    expect(problems).toEqual(
      ['400 (Bad Request)', '400 (Bad Request)', '422 (Unprocessable Entity)', '400 (Bad Request)'].map(
        (s) => `console: Failed to load resource: the server responded with a status of ${s}`,
      ),
    );
  });

  test('deleting the account takes a code from its inbox and the typed handle, removes every row and signs out', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    const { userId } = await session(page);
    await record(userId, 'rei', 'ana', MATCH.perfect);
    await openAccountPage(page, info, account);

    const form = page.getByRole('form', { name: 'Delete account' });
    const code = form.getByLabel('Code from the email');
    const confirm = form.getByLabel(/^Type /);
    const remove = form.getByRole('button', { name: 'Delete account' });
    await expect(form).toContainText(`Type ${account.handle} to confirm`);
    // The confirmation is case-sensitive, so the handle must be shown as it is typed, not in
    // the label's capitals (innerText, unlike textContent, applies CSS text-transform).
    await expect(form.locator('.field-literal')).toHaveText(account.handle, { useInnerText: true });
    await expect(page.locator('.account-handle-name')).toHaveText(account.handle, { useInnerText: true });

    // Nothing is deleted without a code from the account's inbox (review SEC-1).
    await confirm.fill(account.handle);
    await press(remove, info);
    await expect(form.getByRole('alert')).toHaveText('Send yourself a code first: press Send code.');
    const seen = await mailIds(account.email);
    await press(form.getByRole('button', { name: 'Send code' }), info);
    await expect(form.getByRole('status')).toHaveText(`We sent a 6-digit code to ${account.email}. It works for an hour.`);
    await expect(form.getByRole('button', { name: 'Send a new code' })).toBeVisible();
    const sent = codeIn(await nextMail(account.email, /sign-in/, seen));

    // A near miss on the handle is explained as it is typed, and refused at its field.
    await code.fill(sent.replace(/(\d{3})/, '$1 '));
    await confirm.fill(account.handle.toLowerCase());
    await expect(form.locator('.field-hint--warn')).toHaveText(`Capitals and spaces must match: type ${account.handle}.`);
    await press(remove, info);
    await expect(form.getByRole('alert')).toHaveText(`Capitals and spaces must match: type ${account.handle}.`);
    await expect(confirm).toBeFocused();
    await expect(confirm).toHaveAttribute('aria-invalid', 'true');

    // A wrong code deletes nothing.
    await confirm.fill(account.handle);
    await code.fill(sent === '000000' ? '111111' : '000000');
    await press(remove, info);
    await expect(form.getByRole('alert')).toHaveText("That code isn't right, or it has expired. Check the newest email, or send a new code.");
    await expect(code).toBeFocused();
    await expect(code).toHaveAttribute('aria-invalid', 'true');
    expect(sql(`select count(*) from public.profiles where id = '${userId}'`)).toBe('1');

    // The code from the email, spaces and all.
    await code.fill(sent.replace(/(\d{3})/, '$1 '));
    await press(remove, info);

    await expect(page.locator('main.title')).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('Your account has been deleted.');
    await expect(accountBar(page)).toContainText('Playing as a guest');
    await expect(page).not.toHaveURL(/account/);
    const stored = await page.evaluate(() => Object.keys(window.localStorage).filter((k) => k.endsWith('-auth-token')));
    expect(stored).toEqual([]);
    const left = sql(
      `select (select count(*) from auth.users where id = '${userId}') + (select count(*) from public.profiles where id = '${userId}')` +
        ` + (select count(*) from public.unlocks where user_id = '${userId}') + (select count(*) from public.matches where user_id = '${userId}')` +
        ` + (select count(*) from private.stats where user_id = '${userId}')`,
    );
    expect(left).toBe('0');

    // The account is gone: its password no longer signs in, and /account sends a guest home.
    await page.goto('/account');
    await expect(page.locator('main.title')).toBeVisible();
    await expect(page).not.toHaveURL(/account/);
    await press(accountBar(page).getByRole('button', { name: 'Sign in' }), info);
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Password').fill(account.password);
    await press(page.locator('form').getByRole('button', { name: 'Sign in' }), info);
    await expect(page.getByRole('alert')).toContainText("don't match an account");
    // The browser logs three refusals from the server: the wrong code (403). Then signing out
    // still asks Supabase to end the session, which refuses (403) because the account is
    // already gone, and the session is cleared anyway (milestone 8's Q5). Then the old
    // password (400).
    expect(problems).toEqual(
      ['403 (Forbidden)', '403 (Forbidden)', '400 (Bad Request)'].map((s) => `console: Failed to load resource: the server responded with a status of ${s}`),
    );
  });
});

test.describe('the account page and history when things go wrong', () => {
  test.describe.configure({ timeout: 180_000 });
  test.beforeEach(() => needStack(test.skip));
  const uncaught = (problems: string[]) => problems.filter((p) => p.startsWith('page error'));

  test("the account page's code failing to load offers Try again, not a blank game", async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    await page.goto('/');
    // The page's code is fetched when first opened: drop that request (review DEV-3).
    await page.route(/\/assets\/Account-[^/]+\.js$/, (route) => route.abort('internetdisconnected'));
    await press(accountBar(page).getByRole('button', { name: 'Account' }), info);
    const waiting = page.locator('main.waiting');
    await expect(waiting.getByRole('alert')).toHaveText("Couldn't load your account page. Check your connection, then try again.");
    await page.unroute(/\/assets\/Account-[^/]+\.js$/);
    await press(waiting.getByRole('button', { name: 'Try again' }), info);
    await expect(accountHeading(page)).toHaveText(titled(account.handle));
    expect(uncaught(problems)).toEqual([]);
  });

  test("a profile that won't load at /account offers Try again", async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    await page.route(/\/rest\/v1\/profiles/, (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"unavailable"}' }));
    await page.goto('/account');
    const waiting = page.locator('main.waiting');
    // The API client retries a 503 three times, 1, 2 and 4 seconds apart (review QA-5, UX-8).
    await expect(waiting.getByRole('alert')).toBeVisible({ timeout: 15_000 });
    await page.unroute(/\/rest\/v1\/profiles/);
    await press(waiting.getByRole('button', { name: 'Try again' }), info);
    await expect(accountHeading(page)).toHaveText(titled(account.handle));
    await expect(page).toHaveURL(/\/account$/);
    expect(uncaught(problems)).toEqual([]);
  });

  test('a match that timed out counts at once in select and on the account page', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    const { userId } = await session(page);
    await record(userId, 'rei', 'ana', MATCH.win);
    await record(userId, 'rei', 'dmitri', MATCH.win);
    await page.reload();
    await press(page.getByRole('button', { name: 'Play' }), info);
    await press(page.getByRole('button', { name: /Rei Tamura/ }), info);
    await expect(page.locator('main.arena')).toHaveAttribute('data-phase', 'picking');
    // Left for more than 15 minutes, as db/play.test.ts ages one.
    sql(`update private.live_matches set created_at = now() - interval '16 minutes' where user_id = '${userId}'`);

    // The title finds it timed out, and the server records the loss (review DEV-5).
    await page.goto('/');
    await expect(page.getByRole('status')).toHaveText('Your unfinished match timed out and counted as a loss.');
    await expect(page.getByRole('button', { name: 'Resume match' })).toHaveCount(0);
    await press(page.getByRole('button', { name: 'Play' }), info);
    await expect(page.locator('.fighter-card--locked[data-fighter="dmitri"]')).toContainText('0 of 3 in a row');
    await press(page.getByRole('button', { name: 'Back' }), info);

    await press(accountBar(page).getByRole('button', { name: 'Account' }), info);
    const record_ = page.getByRole('region', { name: 'Record' });
    const stat = (term: string) => record_.locator('.account-stat', { has: page.locator('dt', { hasText: new RegExp(`^${term}$`) }) }).locator('dd');
    await expect(stat('Losses')).toHaveText('1');
    await expect(stat('Win rate')).toHaveText('67%');
    await expect(stat('Current streak')).toHaveText('0');
    await expect(page.getByRole('region', { name: 'Recent matches' }).getByRole('listitem').first()).toContainText('(forfeit)');
    expect(problems).toEqual([]);
  });

  test("Forward or Back during a match doesn't drop it", async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    // Title, then the account page, then its Back: the account page is the Forward entry.
    await page.goto('/');
    await press(accountBar(page).getByRole('button', { name: 'Account' }), info);
    await expect(page).toHaveURL(/\/account$/);
    await press(page.getByRole('button', { name: 'Back' }).first(), info);
    await expect(page.locator('main.title')).toBeVisible();

    await press(page.getByRole('button', { name: 'Play' }), info);
    await press(page.getByRole('button', { name: /Rei Tamura/ }), info);
    const arena = page.locator('main.arena');
    await expect(arena).toHaveAttribute('data-phase', 'picking');
    // A mouse's forward button, mid-match (review DEV-4): the arena stays, at the home address.
    await page.goForward();
    await expect(arena).toBeVisible();
    await expect(page).not.toHaveURL(/account/);
    await page.goBack();
    await expect(arena).toBeVisible();
    // And the match plays on.
    await press(page.getByRole('navigation', { name: 'Your throw' }).getByRole('button').first(), info);
    await expect(arena).not.toHaveAttribute('data-phase', 'picking');
    expect(problems).toEqual([]);
  });

  test("a sign-out that can't reach the server says so, and the player stays signed in", async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    await page.goto('/');
    await page.route(/\/auth\/v1\/logout/, (route) => route.abort('internetdisconnected'));
    await press(accountBar(page).getByRole('button', { name: 'Sign out' }), info);
    // Review DEV-9: not claimed as done.
    await expect(page.getByRole('status')).toHaveText("Couldn't sign you out. Check your connection, then try again.");
    await expect(accountBar(page)).toContainText(`Signed in as ${account.handle}`);
    await page.unroute(/\/auth\/v1\/logout/);
    await press(accountBar(page).getByRole('button', { name: 'Sign out' }), info);
    await expect(accountBar(page)).toContainText('Playing as a guest');
    expect(uncaught(problems)).toEqual([]);
  });

  test('a player signed in by email link can set a password, and is told by email', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    await page.goto('/');
    await press(accountBar(page).getByRole('button', { name: 'Sign out' }), info);
    await press(accountBar(page).getByRole('button', { name: 'Sign in' }), info);
    await page.getByLabel('Email').fill(account.email);
    const seen = await mailIds(account.email);
    await press(page.getByRole('button', { name: 'Email me a sign-in link' }), info);
    await page.goto(linkIn(await nextMail(account.email, /sign-in/, seen)));
    await expect(accountBar(page)).toContainText(`Signed in as ${account.handle}`);

    // Supabase asks no current password of a session from the inbox, which could reset it
    // anyway (review QA-2). The owner is emailed about the change.
    await openAccountPage(page, info, account);
    const form = page.getByRole('form', { name: 'Change password' });
    await form.getByLabel(/^New password(?! again)/).fill('battery-staple-2');
    await form.getByLabel('New password again').fill('battery-staple-2');
    await press(form.getByRole('button', { name: 'Change password' }), info);
    await expect(form.getByRole('status')).toHaveText('Password changed.');
    await nextMail(account.email, /password was changed/);
    expect(problems).toEqual([]);
  });
});

test.afterAll(deleteCreated);
