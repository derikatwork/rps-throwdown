// Milestone 3's check: a complete best-of-five is playable start to finish, on desktop
// and on a phone; milestone 4's: all eight fighters are there to play; milestone 5's:
// each round's winner fires their own special from their own side (the specials
// themselves are checked in e2e/specials.spec.ts); milestone 6's: a match ends in the
// player's finisher if and only if it ends 3–0 (e2e/finishers.spec.ts checks the
// finishers themselves, on matches that end 3–0, 3–1 and 3–2 every time). Most tests drive
// a fake clock so a match takes seconds, not a minute; one plays at real speed to prove
// the real timers line up.
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { offGridType, press, startMatch, watch } from './helpers';
import { figureBlends, stageBoxProblems } from './pixels';

const POSES = ['fist', 'palm', 'fingers'];

type Input = 'pointer' | 'keys' | 'none';

type Played = {
  /** Exchanges thrown, ties included. */
  throws: number;
  /** The opponent's markup at each point before a throw, after it had decided. */
  hiddenOpponent: Set<string>;
  /** The opponent's hand at each reveal. */
  revealedPoses: string[];
  /** Anything that showed a pick before the throw. */
  leaks: string[];
  statuses: Set<string>;
  /** Each special seen: "fighter:side:moving" or "fighter:side:still". */
  specials: Set<string>;
  /** Each finisher seen, by fighter, and the player's fighter. */
  finishers: Set<string>;
  player: string;
};

type Snapshot = {
  over: boolean;
  phase: string;
  status: string;
  pickTags: number;
  opponentHtml: string;
  opponentPose: string;
  canPick: boolean;
  fx: string[];
  finisher: string;
  fighters: { player: string; opponent: string };
};

/** Read everything at one instant, so a phase change can't fall between two reads. */
function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const arena = document.querySelector('main.arena');
    const opponent = document.querySelector('.arena-fighter--opponent');
    return {
      over: document.querySelector('main.result') !== null,
      phase: arena?.getAttribute('data-phase') ?? '',
      status: document.querySelector('.arena-status')?.textContent ?? '',
      pickTags: document.querySelectorAll('.arena-pick').length,
      opponentHtml: opponent?.outerHTML ?? '',
      opponentPose: opponent?.querySelector('[data-fighter]')?.getAttribute('data-pose') ?? '',
      canPick: document.querySelector('.throw-btn')?.getAttribute('aria-disabled') === 'false',
      fx: [...document.querySelectorAll('.fx-special')].map(
        (e) => `${e.getAttribute('data-special')}:${e.getAttribute('data-from')}:${e.hasAttribute('data-still') ? 'still' : 'moving'}`,
      ),
      finisher: document.querySelector('.fx-finisher')?.getAttribute('data-finisher') ?? '',
      fighters: {
        player: document.querySelector('.arena-fighter--player [data-fighter]')?.getAttribute('data-fighter') ?? '',
        opponent: opponent?.querySelector('[data-fighter]')?.getAttribute('data-fighter') ?? '',
      },
    };
  });
}

/**
 * Play until the result screen. With a fake clock each loop moves time on 150 ms;
 * otherwise it polls in real time.
 */
async function playMatch(page: Page, info: TestInfo, input: Input, fakeClock: boolean): Promise<Played> {
  const buttons = page.getByRole('navigation', { name: 'Your throw' }).getByRole('button');
  const played: Played = { throws: 0, hiddenOpponent: new Set(), revealedPoses: [], leaks: [], statuses: new Set(), specials: new Set(), finishers: new Set(), player: '' };
  let lastPhase = '';
  let picks = 0;

  for (let i = 0; i < 2000; i++) {
    const now = await snapshot(page);
    if (now.over) return played;
    played.statuses.add(now.status);
    played.player ||= now.fighters.player;

    // A finisher plays only in its own phase, and it is the player's.
    if (now.finisher) {
      if (now.phase !== 'finisher') played.leaks.push(`a finisher on screen while ${now.phase}`);
      if (now.finisher !== now.fighters.player) played.leaks.push(`${now.finisher}'s finisher for ${now.fighters.player}`);
      played.finishers.add(now.finisher);
    }

    if (now.phase === 'picking' || now.phase === 'pumping') {
      if (now.pickTags > 0) played.leaks.push(`pick tag shown while ${now.phase}`);
      if (/data-pose="(palm|fingers)"/.test(now.opponentHtml)) played.leaks.push(`open hand while ${now.phase}`);
      // Compare the opponent's markup once both sides have locked in, when the bot's
      // move exists but must not show.
      if (now.phase === 'pumping') played.hiddenOpponent.add(now.opponentHtml.replace(/ data-state="[^"]*"/, ''));
    }

    // A special shows only during the impact, one at a time, fired by the winner's own
    // fighter from the winner's own side.
    if (now.fx.length > 0 && now.phase !== 'impact') played.leaks.push(`a special left on screen while ${now.phase}`);
    if (now.fx.length > 1) played.leaks.push(`${now.fx.length} specials at once`);
    for (const fx of now.fx) {
      const [fighter, from] = fx.split(':');
      if (fighter !== now.fighters[from === 'left' ? 'player' : 'opponent']) played.leaks.push(`${fx} fired from the wrong side`);
      played.specials.add(fx);
    }

    if (now.phase === 'reveal' && lastPhase !== 'reveal') {
      played.throws += 1;
      if (now.pickTags !== 2) played.leaks.push(`${now.pickTags} pick tags at the reveal`);
      played.revealedPoses.push(now.opponentPose);
    }
    lastPhase = now.phase;

    if (now.phase === 'picking' && now.canPick && input !== 'none') {
      const n = picks % 3;
      // Keys alternate between 1/2/3 and R/P/S (capitals, to check case doesn't matter).
      const key = picks++ % 2 === 0 ? String(n + 1) : 'RPS'[n]!;
      if (input === 'keys') await page.keyboard.press(key);
      else await press(buttons.nth(n), info);
      await expect(buttons.nth(n)).toHaveAttribute('aria-pressed', 'true');
    }

    if (fakeClock) await page.clock.runFor(150);
    else await page.waitForTimeout(100);
  }
  throw new Error('The match never finished');
}

async function expectFinished(page: Page, played: Played) {
  const result = page.locator('main.result');
  await expect(result.getByRole('heading', { level: 1 })).toHaveText(/^(Victory|Defeat)$/);
  const label = (await result.locator('.result-score').getAttribute('aria-label')) ?? '';
  const [, you, them] = label.match(/you (\d), .* (\d)$/) ?? [];
  const score = [Number(you), Number(them)];
  expect(Math.max(...score), label).toBe(3);
  expect(Math.min(...score), label).toBeLessThan(3);
  expect(played.throws).toBeGreaterThanOrEqual(3);
  expect(played.revealedPoses.every((p) => POSES.includes(p))).toBe(true);
  // Review R4: before each throw the opponent looked the same whatever it then threw.
  expect(played.leaks).toEqual([]);
  expect(played.hiddenOpponent.size).toBe(1);
  expect([...played.hiddenOpponent][0]).toContain('data-pose="fist"');
  // Every match has decisive rounds, so at least one special fired.
  expect(played.specials.size).toBeGreaterThan(0);
  // The finisher: on a 3–0 and nothing else.
  const perfect = score[0] === 3 && score[1] === 0;
  expect([...played.finishers], label).toEqual(perfect ? [played.player] : []);
  if (perfect) await expect(page.locator('main.result')).toHaveAttribute('data-perfect', 'true');
  else await expect(page.locator('main.result')).not.toHaveAttribute('data-perfect');
}

test.describe('a best-of-five', () => {
  test('plays start to finish, then rematches the same CPU', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!);
    await page.clock.install();
    await page.goto('/');
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
    await startMatch(page, info);

    const handle = await page.locator('.hud-side--right .hud-tag').evaluate((el) => el.firstChild?.textContent ?? '');
    expect(handle).toMatch(/^CPU · \S+$/); // review R3
    await expect(page.locator('.hud-round')).toHaveText('Round 1');
    await expect(page.locator('.hp--left .hp-seg[data-lost="false"]')).toHaveCount(3);
    await expect(page.locator('.hp--right .hp-seg[data-lost="false"]')).toHaveCount(3);

    const played = await playMatch(page, info, 'pointer', true);
    await expectFinished(page, played);
    expect([...played.specials].every((fx) => fx.endsWith(':moving'))).toBe(true);
    await expect(page.locator('main.result')).toContainText(handle);

    await press(page.getByRole('button', { name: 'Rematch' }), info);
    await expect(page.locator('main.arena')).toBeVisible();
    await expect(page.locator('.hud-side--right .hud-tag')).toContainText(handle);
    await expect(page.locator('.hud-round')).toHaveText('Round 1');
    await expect(page.locator('.hp-seg[data-lost="true"]')).toHaveCount(0);

    expect(problems).toEqual([]);
  });

  test('picks for the player when the timer runs out', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!);
    await page.clock.install();
    await page.goto('/');
    await startMatch(page, info, 'Nok Chaiyo');
    const played = await playMatch(page, info, 'none', true);
    await expectFinished(page, played);
    expect([...played.statuses].some((s) => s.startsWith("Time's up: the engine threw"))).toBe(true);
    expect([...played.statuses].some((s) => /\(picked for you\)/.test(s))).toBe(true);
    expect(problems).toEqual([]);
  });

  test('plays with keys 1, 2, 3 and R, P, S', async ({ page, baseURL }, info) => {
    test.skip(Boolean(info.project.use.isMobile), 'phones have no keyboard');
    const problems = await watch(page, baseURL!);
    await page.clock.install();
    await page.goto('/');
    await startMatch(page, info);
    const played = await playMatch(page, info, 'keys', true);
    await expectFinished(page, played);
    expect(problems).toEqual([]);
  });

  test('plays at real speed with reduced motion', async ({ page, baseURL }, info) => {
    test.skip(Boolean(info.project.use.isMobile), 'one real-time run is enough');
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const problems = await watch(page, baseURL!);
    await page.goto('/');
    await startMatch(page, info);
    const played = await playMatch(page, info, 'pointer', false);
    await expectFinished(page, played);
    // With reduced motion each special is one still picture.
    expect([...played.specials].every((fx) => fx.endsWith(':still'))).toBe(true);
    expect(problems).toEqual([]);
  });
});

// Milestone 4: the whole roster is on the select screen, each fighter on their own home
// stage. Milestone 7: a guest plays the three starters; the other five are earned on an
// account, so a guest sees them as black silhouettes, names hidden.
test.describe('the pixel art', () => {
  test('select and the result draw each fighter on their stage at a whole scale, unblended (review ART-7)', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!);
    await page.clock.install();
    await page.goto('/');
    const sizes = [page.viewportSize()!, { width: 390, height: 844 }, { width: 320, height: 568 }];
    const check = async (where: string, scope: Locator) => {
      for (const s of sizes) {
        await page.setViewportSize(s);
        expect(await stageBoxProblems(scope, info), `${where} at ${s.width}×${s.height}`).toEqual([]);
      }
      await page.setViewportSize(sizes[0]!);
    };
    await press(page.getByRole('button', { name: 'Play' }), info);
    await check('select', page.locator('main'));
    await press(page.getByRole('button', { name: /Rei Tamura/ }), info);
    await expect(page.locator('main.arena')).toBeVisible();
    await playMatch(page, info, 'pointer', true);
    await check('the result', page.locator('main.result'));
    expect(problems).toEqual([]);
  });

  test('the fighters breathe in whole frames, with no pixel resampled (review ART-8)', async ({ page, baseURL }, info) => {
    test.skip(info.project.name !== 'desktop', 'Exact colours hold only at a whole device-pixel ratio');
    await watch(page, baseURL!);
    await page.clock.install();
    await page.goto('/');
    await startMatch(page, info);
    await expect(page.locator('main.arena')).toHaveAttribute('data-phase', 'picking');
    // The pick timer stopped, so the fighters stay at rest while the screenshots are taken.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await expect(page.locator('main.arena')).toHaveAttribute('data-phase', 'picking');
    // The arena draws a sprite pixel as a fraction of a screen pixel at this size (2.947
    // at 1280×720), which is where an arm moved by a CSS transform was resampled (464
    // blends on Rei). At a whole scale the same transform lands on whole pixels and this
    // test could not fail, so it checks it is still testing that.
    const scale = await page.locator('.arena-fighter--player .fig-svg').evaluate((el) => el.getBoundingClientRect().height / 90);
    expect(Number.isInteger(scale), `sprite scale ${scale}`).toBe(false);
    for (const [t, shown] of [[0, '0'], [900, '1']] as const) {
      await page.evaluate((t) => {
        for (const a of document.getAnimations()) {
          a.pause();
          if ((a as CSSAnimation).animationName?.startsWith('pfig-breath-')) a.currentTime = t;
        }
      }, t);
      for (const side of ['player', 'opponent']) {
        const fighter = page.locator(`.arena-fighter--${side}`);
        // The breath frame on show, body and arm together.
        const visible = await fighter.evaluate((el) =>
          [...el.querySelectorAll('.pfig-body, .pfig-arms')].filter((g) => getComputedStyle(g).visibility === 'visible').map((g) => `${g.getAttribute('class')}:${g.getAttribute('data-breath')}`),
        );
        expect(visible, `${side} at ${t} ms`).toEqual([`pfig-body:${shown}`, `pfig-arms:${shown}`]);
        const r = await figureBlends(fighter, page.locator('.arena-frame'), '.arena-world');
        expect(r.total, `${side} at ${t} ms`).toBeGreaterThan(10_000);
        expect(r.stray, `${side} at ${t} ms: blended pixels`).toBe(0);
      }
    }
  });
});

test.describe('the roster', () => {
  const STARTERS = ['Rei Tamura', 'Nok Chaiyo', 'Ji-woo Han'];
  const EARNED = ['Ana Beatriz Vilar', 'Mei Lin Fok', 'Dmitri Volkov', 'Ozeki Tetsuya', 'Ravi Menon'];
  const STAGES: Record<string, string> = {
    rei: 'hall-of-the-shrine',
    nok: 'rooftop-stadium',
    jiwoo: 'neon-district',
    ana: 'beach-at-sundown',
    meilin: 'harbour-loft',
    dmitri: 'tatami-hall',
    tetsuya: 'the-dohyo',
    ravi: 'backwater-temple',
  };

  test('a guest can go from the locked fighters to signing up', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!);
    await page.goto('/');
    expect(await offGridType(page.locator('main.title'))).toEqual([]);
    await press(page.getByRole('button', { name: 'Play' }), info);
    // The locked cards say "Sign up to earn"; one button under them does it (review UX-17).
    await expect(page.getByRole('button', { name: 'Sign up to earn fighters' })).toHaveCount(1);
    // What a locked fighter needs is body size: 10 px, 12 px from 700×520 (review UX-15).
    const { width, height } = page.viewportSize()!;
    const body = width >= 700 && height >= 520 ? '12px' : '10px';
    for (const line of ['.fighter-card-condition', '.fighter-card-note']) {
      expect(await page.locator(line).first().evaluate((el) => getComputedStyle(el).fontSize), line).toBe(body);
    }
    await press(page.getByRole('button', { name: 'Sign up to earn fighters' }), info);
    await expect(page.locator('form').getByRole('button', { name: 'Create account' })).toBeVisible();
    await expect(page.getByLabel('Handle')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('shows all eight, lets a guest play the starters, and plays one on their home stage', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!);
    await page.clock.install();
    await page.goto('/');
    await press(page.getByRole('button', { name: 'Play' }), info);
    await expect(page.locator('.fighter-card')).toHaveCount(8);
    for (const [id, stage] of Object.entries(STAGES)) {
      await expect(page.locator(`.fighter-card[data-fighter="${id}"] .px-stage`)).toHaveAttribute('data-stage', stage);
    }
    for (const name of STARTERS) await expect(page.getByRole('button', { name: new RegExp(name) })).toBeVisible();
    await expect(page.locator('.fighter-card--locked')).toHaveCount(EARNED.length);
    await expect(page.locator('.fighter-card--locked').first()).toContainText('Sign up to earn');
    expect(await offGridType(page.locator('main'))).toEqual([]);
    for (const name of EARNED) {
      await expect(page.getByRole('button', { name: new RegExp(name) })).toHaveCount(0);
      await expect(page.getByText(name)).toHaveCount(0);
    }

    await press(page.getByRole('button', { name: /Ji-woo Han/ }), info);
    await expect(page.locator('main.arena')).toBeVisible();
    await expect(page.locator('.hud-mode')).toHaveText('Unranked');
    await expect(page.locator('.px-stage[data-stage="neon-district"]')).toHaveCount(1);
    const played = await playMatch(page, info, 'pointer', true);
    await expectFinished(page, played);
    expect(problems).toEqual([]);
  });
});

async function expectFits(page: Page, info: TestInfo) {
  await page.clock.install();
  await page.goto('/');
  const fits = async (where: string) => {
    const size = await page.evaluate(() => ({
      scrollX: document.documentElement.scrollWidth - window.innerWidth,
      scrollY: document.documentElement.scrollHeight - window.innerHeight,
    }));
    expect(size.scrollX, `${where} scrolls sideways`).toBeLessThanOrEqual(0);
    return size;
  };
  await fits('title');
  await press(page.getByRole('button', { name: 'Play' }), info);
  await fits('select');
  await press(page.getByRole('button', { name: /Rei Tamura/ }), info);
  await expect(page.locator('main.arena')).toBeVisible();
  await page.clock.runFor(1500);
  // The arena is one screen: nothing to scroll either way.
  expect((await fits('arena')).scrollY, 'arena scrolls down').toBeLessThanOrEqual(0);

  const viewport = page.viewportSize()!;
  for (const button of await page.getByRole('navigation', { name: 'Your throw' }).getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  }
  await expect(page.locator('.hud-name').first()).toBeInViewport({ ratio: 1 });
  // Names fit the HUD whole: the full name, or on a narrow screen the short one.
  for (const name of await page.locator('.hud-name').all()) {
    const fit = await name.evaluate((el) => ({ text: (el as HTMLElement).innerText, over: el.scrollWidth - el.clientWidth }));
    expect(fit.over, `${fit.text} is cut off`).toBeLessThanOrEqual(0);
  }

  // Both fighters stand inside the stage frame, feet on the ground line, and are big
  // enough to read.
  const frame = (await page.locator('.arena-frame').boundingBox())!;
  for (const side of ['player', 'opponent']) {
    const fig = (await page.locator(`.arena-fighter--${side} svg`).first().boundingBox())!;
    expect(fig.y, side).toBeGreaterThanOrEqual(frame.y - 1);
    expect(fig.y + fig.height, side).toBeLessThanOrEqual(frame.y + frame.height + 1);
    expect(fig.x, side).toBeGreaterThanOrEqual(frame.x - 1);
    expect(fig.x + fig.width, side).toBeLessThanOrEqual(frame.x + frame.width + 1);
    expect(fig.height, side).toBeGreaterThanOrEqual(140);
  }
}

test.describe('layout', () => {
  test('fits the screen with nothing to scroll and big enough buttons', async ({ page }, info) => {
    await expectFits(page, info);
  });

  test.describe('on a phone on its side', () => {
    test.use({ viewport: { width: 844, height: 390 } });
    test('still fits', async ({ page }, info) => {
      test.skip(!info.project.use.isMobile, 'phone sizes only');
      await expectFits(page, info);
    });
  });
});
