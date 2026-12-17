// Account helpers the e2e specs share: signing up through the game's own screens, the
// session the page holds, what the browser console can reach with it, and playing a
// ranked match in real time.
import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { press } from './helpers';
import { STACK, STACK_DOWN_REASON, STACK_REQUIRED, stackUp } from './stack';

/** Where the game keeps the session: supabase's default key for the project's host. */
export const SESSION_KEY = `sb-${new URL(STACK.url).hostname.split('.')[0]}-auth-token`;

/** Digits that never fold into letters, so a handle can't trip the word list. */
export const uniqueHandle = () => `E2e_${Array.from({ length: 8 }, () => '2689'[Math.floor(Math.random() * 4)]).join('')}`;
export const uniqueEmail = () => `e2e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@example.com`;

export type Account = { email: string; password: string; handle: string };
export const newAccount = (): Account => ({ email: uniqueEmail(), password: 'correct-horse-1', handle: uniqueHandle() });

export async function signUp(page: Page, info: TestInfo, account: Account) {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Account' })).toContainText('Playing as a guest');
  await press(page.getByRole('navigation', { name: 'Account' }).getByRole('button', { name: 'Sign up' }), info);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByLabel('Handle').fill(account.handle);
  await press(page.locator('form').getByRole('button', { name: 'Create account' }), info);
  await expect(page.getByRole('heading', { name: 'Pick your starter' })).toBeVisible();
}

export async function pickStarter(page: Page, info: TestInfo, name: string) {
  await press(page.getByRole('button', { name: new RegExp(name) }), info);
  await press(page.getByRole('button', { name: `Start with ${name.split(' ')[0]}` }), info);
  await expect(page.getByRole('heading', { name: 'Select' })).toBeVisible();
}

/** The signed-in player's id and session token, read the way the console could. */
export function session(page: Page): Promise<{ token: string; userId: string }> {
  return page.evaluate((key) => {
    const s = JSON.parse(window.localStorage.getItem(key) ?? 'null') as { access_token: string; user: { id: string } } | null;
    if (!s) throw new Error('not signed in');
    return { token: s.access_token, userId: s.user.id };
  }, SESSION_KEY);
}

/** A REST call from inside the page, with the page's own session: what the console can do. */
export function fromConsole(page: Page, path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  return page.evaluate(
    async ({ url, apikey, key, path, init }) => {
      const s = JSON.parse(window.localStorage.getItem(key) ?? 'null') as { access_token: string } | null;
      const token = init.token ?? s?.access_token ?? '';
      const res = await fetch(`${url}${path}`, {
        method: init.method ?? 'GET',
        headers: { apikey, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
      return { status: res.status, body: (await res.json().catch(() => null)) as unknown };
    },
    // The publishable key ships in the bundle, so the console has it too.
    { url: STACK.url, apikey: STACK.publishableKey, key: SESSION_KEY, path, init },
  );
}

export type Now = { phase: string; over: boolean; canPick: boolean; failure: boolean };

/** Play in real time, picking a throw whenever the throws open, until `done` says stop. */
export async function playLive(page: Page, info: TestInfo, done: (now: Now) => boolean = (now) => now.over): Promise<void> {
  const buttons = page.getByRole('navigation', { name: 'Your throw' }).getByRole('button');
  for (let i = 0; i < 600; i++) {
    const now = await page.evaluate(() => ({
      phase: document.querySelector('main.arena')?.getAttribute('data-phase') ?? '',
      over: document.querySelector('main.result') !== null,
      canPick: document.querySelector('.throw-btn')?.getAttribute('aria-disabled') === 'false',
      failure: document.querySelector('.arena-failure') !== null,
    }));
    if (done(now)) return;
    if (now.phase === 'finisher') await page.keyboard.press('Space');
    else if (now.phase === 'picking' && now.canPick) await press(buttons.nth(i % 3), info).catch(() => {});
    await page.waitForTimeout(200);
  }
  throw new Error('The match never got there');
}

/** A separate browser profile, on this project's device: its own storage, its own session. */
export async function profile(browser: Browser, baseURL: string, info: TestInfo) {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use;
  const context = await browser.newContext({ baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });
  const page = await context.newPage();
  return { context, page };
}

let up: Promise<boolean> | null = null;

/** Skip a test when the stack isn't running, except in CI, where that's a failure. */
export async function needStack(skip: (condition: boolean, reason: string) => void) {
  up ??= stackUp();
  const running = await up;
  if (!running && STACK_REQUIRED) throw new Error(STACK_DOWN_REASON);
  skip(!running, STACK_DOWN_REASON);
}
