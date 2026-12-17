// Milestone 8: progression and the account page. The NEW CHALLENGER card in the rig lab
// (no stack needed), a ranked win that unlocks fighters for real, and the account page
// at /account with its controls, against the local Supabase stack.
//
// The ranked test needs a win it can count on. The server seals the bot's next throw in
// the database before the player picks, so the test reads it there, as only the database
// owner can, and plays the throw that beats it. Matches the account page lists are
// recorded the way the play function records them: with the service role.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { asService, serviceKey, sql } from '../db/support';
import { MOVE_NAME, type Move } from '../src/game/types';
import { needStack, newAccount, pickStarter, session, signUp, type Account } from './accounts';
import { press, watch } from './helpers';
import { STACK } from './stack';

const card = (page: Page) => page.getByRole('dialog', { name: 'New challenger' });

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
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await press(page.getByRole('group', { name: 'New challenger' }).getByRole('button', { name: 'Ana', exact: true }), info);
    await expect(card(page)).toHaveAttribute('data-phase', /stage|enter/);
    await press(card(page).locator('.challenger-stage'), info);
    await expect(card(page)).toHaveAttribute('data-phase', 'done');
    await expect(card(page)).toBeVisible();
    await press(card(page).getByRole('button', { name: 'Continue' }), info);
    await expect(card(page)).toHaveCount(0);
  });

  test('two fighters unlocked at once get a card each, in turn', async ({ page }, info) => {
    await page.goto('/#lab');
    await press(page.getByRole('group', { name: 'New challenger' }).getByRole('button', { name: 'Rei + Nok' }), info);
    await expect(card(page)).toHaveAttribute('data-fighter', 'rei');
    await expect(card(page)).toContainText('Unlocked 1 of 2');
    await press(card(page).getByRole('button', { name: 'Continue' }), info);
    await expect(card(page)).toHaveAttribute('data-fighter', 'nok');
    await expect(card(page)).toContainText('Unlocked 2 of 2');
    // The second card plays from the start, rather than inheriting the first one's end.
    await expect(card(page)).not.toHaveAttribute('data-phase', 'done');
    await press(card(page).getByRole('button', { name: 'Continue' }), info);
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

async function openAccountPage(page: Page, info: TestInfo, account: Account) {
  await page.goto('/');
  await expect(accountBar(page)).toContainText(`Signed in as ${account.handle}`);
  await press(accountBar(page).getByRole('button', { name: 'Account' }), info);
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.handle);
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
    await expect(page.locator('.fighter-card--locked[data-fighter="meilin"]')).toContainText('Win a match without losing a round');
    await expect(page.locator('.fighter-card--locked[data-fighter="dmitri"]')).toContainText('2 of 3 in a row');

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
      await press(card(page).getByRole('button', { name: 'Continue' }), info);
    }
    await expect(card(page)).toHaveCount(0);
    await expect(result).not.toHaveAttribute('inert');
    await expect(result.getByRole('heading', { level: 1 })).toHaveText('Victory');
    await expect(result.getByRole('heading', { level: 1 })).toBeFocused();

    // From now on they are in select, ready to pick.
    await press(page.getByRole('button', { name: 'Change fighter' }), info);
    for (const [, name] of unlocked) await expect(page.getByRole('button', { name: new RegExp(name!) })).toBeVisible();
    await expect(page.locator('.fighter-card--locked')).toHaveCount(4);
    expect(problems).toEqual([]);
  });

  test('the account page shows the record, the roster, each fighter and the last ten matches', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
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
    await expect(stat('Perfect victories')).toHaveText('1');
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
    await expect(recent.nth(0)).toContainText('Nok vs Dmitri (IronCrane_47)');
    await expect(recent.nth(1)).toContainText('Loss 1–3');
    await expect(recent.nth(2)).toContainText('Win 3–0');
    await expect(recent.nth(2).locator('.tag-perfect')).toHaveText('Perfect');
    await expect(page.locator('.tag-perfect')).toHaveCount(1);

    // The address is the page's own: a reload stays, and Back and Forward move off and on.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.handle);
    await page.goto('/');
    await press(accountBar(page).getByRole('button', { name: 'Account' }), info);
    await expect(page).toHaveURL(/\/account$/);
    await page.goBack();
    await expect(page.locator('main.title')).toBeVisible();
    await expect(page).not.toHaveURL(/account/);
    await page.goForward();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.handle);
    await press(page.getByRole('button', { name: 'Back' }).first(), info);
    await expect(page.locator('main.title')).toBeVisible();
    await expect(page).not.toHaveURL(/account/);
    expect(problems).toEqual([]);
  });

  test('change the handle and the password', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Ji-woo Han');
    await openAccountPage(page, info, account);

    const handleForm = page.getByRole('form', { name: 'Change handle' });
    const handleField = handleForm.getByLabel('New handle');
    await handleField.fill('Sh1t_Lord');
    await press(handleForm.getByRole('button', { name: 'Save handle' }), info);
    await expect(handleForm.getByRole('alert')).toHaveText("That handle isn't allowed. Try another.");
    const renamed = `${account.handle.slice(0, 12)}_R2`.slice(0, 16);
    await handleField.fill(renamed);
    await press(handleForm.getByRole('button', { name: 'Save handle' }), info);
    await expect(handleForm.getByRole('status')).toHaveText(`Your handle is now ${renamed}.`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(renamed);

    const passwordForm = page.getByRole('form', { name: 'Change password' });
    const fill = async (current: string, next: string, again = next) => {
      await passwordForm.getByLabel('Current password').fill(current);
      await passwordForm.getByLabel(/^New password(?! again)/).fill(next);
      await passwordForm.getByLabel('New password again').fill(again);
      await press(passwordForm.getByRole('button', { name: 'Change password' }), info);
    };
    await fill('', 'battery-staple-2');
    await expect(passwordForm.getByRole('alert')).toHaveText('Enter your current password.');
    await fill('not-my-password', 'battery-staple-2');
    await expect(passwordForm.getByRole('alert')).toHaveText("That isn't your current password.");
    await fill(account.password, 'battery-staple-2', 'battery-staple-3');
    await expect(passwordForm.getByRole('alert')).toHaveText("The new passwords don't match.");
    await fill(account.password, 'battery-staple-2');
    await expect(passwordForm.getByRole('status')).toHaveText('Password changed.');

    // Sign out from the page, then back in with the new password and the new handle.
    await press(page.getByRole('region', { name: 'Account settings' }).getByRole('button', { name: 'Sign out' }), info);
    await expect(accountBar(page)).toContainText('Playing as a guest');
    await expect(page).not.toHaveURL(/account/);
    await press(accountBar(page).getByRole('button', { name: 'Sign in' }), info);
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Password').fill(account.password);
    await press(page.locator('form').getByRole('button', { name: 'Sign in' }), info);
    await expect(page.getByRole('alert')).toContainText("don't match an account");
    await page.getByLabel('Password').fill('battery-staple-2');
    await press(page.locator('form').getByRole('button', { name: 'Sign in' }), info);
    await expect(accountBar(page)).toContainText(`Signed in as ${renamed}`);
    // The browser logs each refusal: no current password, the wrong one, the old password.
    expect(problems).toEqual([400, 400, 400].map((s) => `console: Failed to load resource: the server responded with a status of ${s} (Bad Request)`));
  });

  test('deleting the account takes the password and the typed handle, removes every row and signs out', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    const { userId } = await session(page);
    await record(userId, 'rei', 'ana', MATCH.perfect);
    await openAccountPage(page, info, account);

    const form = page.getByRole('form', { name: 'Delete account' });
    const password = form.getByLabel(/^Password/);
    const confirm = form.getByLabel(/^Type /);
    const remove = form.getByRole('button', { name: 'Delete account' });
    await expect(form).toContainText(`Type ${account.handle} to confirm`);
    // The confirmation is case-sensitive, so the handle must be shown as it is typed, not in
    // the label's capitals (innerText, unlike textContent, applies CSS text-transform).
    await expect(form.locator('.field-literal')).toHaveText(account.handle, { useInnerText: true });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.handle, { useInnerText: true });
    await expect(remove).toBeDisabled();
    await confirm.fill(account.handle.toLowerCase());
    await password.fill(account.password);
    await expect(remove).toBeDisabled();
    await confirm.fill(`${account.handle} `);
    await expect(remove).toBeDisabled();
    await confirm.fill(account.handle);
    await expect(remove).toBeEnabled();
    await password.fill('');
    await expect(remove).toBeDisabled();

    // The wrong password deletes nothing (the server also wants a fresh sign-in).
    await password.fill('not-my-password');
    await press(remove, info);
    await expect(form.getByRole('alert')).toHaveText("That isn't your password.");
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.handle);
    expect(sql(`select count(*) from public.profiles where id = '${userId}'`)).toBe('1');

    await password.fill(account.password);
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
    // The browser logs three refusals: the wrong password (400). Then signing out still
    // asks Supabase to end the session, which refuses (403) because the account is already
    // gone, and the session is cleared anyway. Then the old password (400).
    expect(problems).toEqual([
      'console: Failed to load resource: the server responded with a status of 400 (Bad Request)',
      'console: Failed to load resource: the server responded with a status of 403 (Forbidden)',
      'console: Failed to load resource: the server responded with a status of 400 (Bad Request)',
    ]);
  });
});
