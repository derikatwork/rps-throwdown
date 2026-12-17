// Milestone 7: accounts. Sign-up, the starter pick and a ranked match the server runs
// and records, against the local Supabase stack (npx supabase start). The spec's two
// checks are here: a second browser profile cannot read the first account's rows, and
// unlock state cannot be altered from the browser console. So are the ways a ranked match
// can be interrupted: a reload, a dropped answer, a dead connection.
//
// These run in real time: the server allows one throw per 1.5 seconds, so a fake clock
// would only make the game wait for it.
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { verifyCommitment } from '../src/game/commit';
import type { Move } from '../src/game/types';
import { press, startMatch, watch } from './helpers';
import { OUTCOMES } from './outcomes';
import { playOut, startSeeded } from './seeded';
import { STACK, STACK_DOWN_REASON, STACK_REQUIRED, stackUp } from './stack';

/** Where the game keeps the session: supabase's default key for the project's host. */
const SESSION_KEY = `sb-${new URL(STACK.url).hostname.split('.')[0]}-auth-token`;
const PLAY_URL = `${STACK.url}/functions/v1/play`;

/** Digits that never fold into letters, so a handle can't trip the word list. */
const uniqueHandle = () => `E2e_${Array.from({ length: 8 }, () => '2689'[Math.floor(Math.random() * 4)]).join('')}`;
const uniqueEmail = () => `e2e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@example.com`;

type Account = { email: string; password: string; handle: string };
const newAccount = (): Account => ({ email: uniqueEmail(), password: 'correct-horse-1', handle: uniqueHandle() });

async function signUp(page: Page, info: TestInfo, account: Account) {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Account' })).toContainText('Playing as a guest');
  await press(page.getByRole('navigation', { name: 'Account' }).getByRole('button', { name: 'Sign up' }), info);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByLabel('Handle').fill(account.handle);
  await press(page.locator('form').getByRole('button', { name: 'Create account' }), info);
  await expect(page.getByRole('heading', { name: 'Pick your starter' })).toBeVisible();
}

async function pickStarter(page: Page, info: TestInfo, name: string) {
  await press(page.getByRole('button', { name: new RegExp(name) }), info);
  await press(page.getByRole('button', { name: `Start with ${name.split(' ')[0]}` }), info);
  await expect(page.getByRole('heading', { name: 'Select' })).toBeVisible();
}

/** The signed-in player's id and session token, read the way the console could. */
function session(page: Page): Promise<{ token: string; userId: string }> {
  return page.evaluate((key) => {
    const s = JSON.parse(window.localStorage.getItem(key) ?? 'null') as { access_token: string; user: { id: string } } | null;
    if (!s) throw new Error('not signed in');
    return { token: s.access_token, userId: s.user.id };
  }, SESSION_KEY);
}

/** A REST call from inside the page, with the page's own session: what the console can do. */
function fromConsole(page: Page, path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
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

type Now = { phase: string; over: boolean; canPick: boolean; failure: boolean };

/** Play in real time, picking a throw whenever the throws open, until `done` says stop. */
async function playLive(page: Page, info: TestInfo, done: (now: Now) => boolean = (now) => now.over): Promise<void> {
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

/** Every answer the play function sends the page. */
function recordPlay(page: Page) {
  const answers: { request: Record<string, unknown>; status: number; body: Record<string, unknown> }[] = [];
  page.on('response', async (r) => {
    if (r.url() !== PLAY_URL || r.request().method() !== 'POST') return;
    const body = (await r.json().catch(() => null)) as Record<string, unknown> | null;
    if (body) answers.push({ request: r.request().postDataJSON() as Record<string, unknown>, status: r.status(), body });
  });
  return answers;
}

const healthLost = (page: Page) =>
  page.evaluate(() => ({
    player: document.querySelectorAll('.hp--left .hp-seg[data-lost="true"]').length,
    opponent: document.querySelectorAll('.hp--right .hp-seg[data-lost="true"]').length,
  }));

let up: Promise<boolean> | null = null;

test.describe('accounts', () => {
  test.describe.configure({ timeout: 180_000 });

  test.beforeEach(async () => {
    up ??= stackUp();
    const running = await up;
    if (!running && STACK_REQUIRED) throw new Error(STACK_DOWN_REASON);
    test.skip(!running, STACK_DOWN_REASON);
  });

  test('sign up, pick a starter, play a ranked match, and find it saved', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const answers = recordPlay(page);
    const account = newAccount();
    await signUp(page, info, account);
    await expect(page.getByText("This choice is permanent: you can't change it later.")).toBeVisible();
    await expect(page.locator('.starter-card')).toHaveCount(3);
    await pickStarter(page, info, 'Nok Chaiyo');

    // A fresh account owns exactly one fighter.
    await expect(page.getByRole('button', { name: /Nok Chaiyo/ })).toBeVisible();
    await expect(page.locator('.fighter-card--locked')).toHaveCount(7);
    await expect(page.locator('.select-note')).toContainText(`Ranked: your matches count for ${account.handle}`);

    await press(page.getByRole('button', { name: /Nok Chaiyo/ }), info);
    await expect(page.locator('main.arena')).toBeVisible();
    await expect(page.locator('.hud-mode')).toHaveText('Ranked');
    await playLive(page, info);
    await expect(page.locator('.result-save')).toHaveText('Saved to your account.');

    // The account holds the match the screen showed.
    const score = await page.locator('.result-score').getAttribute('aria-label');
    const [, won, lost] = /^Rounds: you (\d), \S+ (\d)$/.exec(score ?? '')!.map(Number);
    const rows = await fromConsole(page, '/rest/v1/matches?select=fighter_id,result,rounds_won,rounds_lost,forfeit');
    expect(rows.body).toEqual([{ fighter_id: 'nok', result: won === 3 ? 'win' : 'loss', rounds_won: won, rounds_lost: lost, forfeit: false }]);

    // Nothing the server sent ahead of a throw named the bot's move, and every move it
    // revealed was the one it had sealed before the pick.
    const start = answers.find((a) => a.request.action === 'start')!;
    expect(Object.keys(start.body).sort()).toEqual(['forfeited', 'match', 'next']);
    let seal = start.body.next as { n: number; commitment: string };
    const matchId = (start.body.match as { id: string }).id;
    const throws = answers.filter((a) => a.request.action === 'throw' && a.status === 200);
    expect(throws.length).toBeGreaterThanOrEqual(3);
    for (const a of throws) {
      const b = a.body as { n: number; opponent: Move; nonce: string; next: { n: number; commitment: string } | null };
      expect(Object.keys(b).sort()).toEqual(['final', 'health', 'n', 'next', 'nonce', 'opponent', 'outcome']);
      expect(b.n).toBe(seal.n);
      expect(await verifyCommitment(seal.commitment, matchId, b.n, b.opponent, b.nonce)).toBe(true);
      if (b.next) {
        expect(Object.keys(b.next).sort()).toEqual(['commitment', 'n']);
        seal = b.next;
      }
    }

    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Account' })).toContainText(`Signed in as ${account.handle}`);
    expect(problems).toEqual([]);
  });

  test("a second browser profile cannot read the first account's rows", async ({ browser, baseURL }, info) => {
    const [first, second] = await Promise.all([profile(browser, baseURL!, info), profile(browser, baseURL!, info)]);
    await signUp(first.page, info, newAccount());
    await pickStarter(first.page, info, 'Rei Tamura');
    await signUp(second.page, info, newAccount());
    await pickStarter(second.page, info, 'Ji-woo Han');
    const a = await session(first.page);
    const b = await session(second.page);

    for (const [table, owner] of [
      ['profiles', 'id'],
      ['unlocks', 'user_id'],
      ['matches', 'user_id'],
      ['stats', 'user_id'],
    ] as const) {
      const aimed = await fromConsole(second.page, `/rest/v1/${table}?select=*&${owner}=eq.${a.userId}`);
      expect(aimed, table).toEqual({ status: 200, body: [] });
      const everything = await fromConsole(second.page, `/rest/v1/${table}?select=*`);
      expect(JSON.stringify(everything.body), table).not.toContain(a.userId);
    }
    // The first profile's own view is intact: its starter and nothing of the second's.
    expect((await fromConsole(first.page, '/rest/v1/unlocks?select=fighter_id')).body).toEqual([{ fighter_id: 'rei' }]);
    expect(JSON.stringify((await fromConsole(first.page, '/rest/v1/profiles?select=*')).body)).not.toContain(b.userId);
    await Promise.all([first.context.close(), second.context.close()]);
  });

  test('unlock state cannot be altered from the browser console', async ({ page, baseURL }, info) => {
    await watch(page, baseURL!, [STACK.url]);
    await signUp(page, info, newAccount());
    await pickStarter(page, info, 'Rei Tamura');
    const { userId } = await session(page);
    const live = crypto.randomUUID();
    const win = { player: 'strike', opponent: 'grapple', outcome: 'win' };

    // Everything the console might try, with the player's own session.
    const attempts = {
      insertUnlock: await fromConsole(page, '/rest/v1/unlocks', { method: 'POST', body: { user_id: userId, fighter_id: 'ravi' } }),
      changeStarter: await fromConsole(page, `/rest/v1/profiles?id=eq.${userId}`, { method: 'PATCH', body: { starter_id: 'nok' } }),
      deleteUnlock: await fromConsole(page, '/rest/v1/unlocks?fighter_id=eq.rei', { method: 'DELETE' }),
      recordMatch: await fromConsole(page, '/rest/v1/rpc/record_match', {
        method: 'POST',
        body: { p_user: userId, p_live_match: live, p_fighter: 'rei', p_opponent: 'ana', p_handle: 'IronCrane_47', p_throws: [win, win, win], p_forfeit: false },
      }),
      secondStarter: await fromConsole(page, '/rest/v1/rpc/choose_starter', { method: 'POST', body: { p_fighter: 'nok' } }),
      playThrow: await fromConsole(page, '/rest/v1/rpc/play_throw', {
        method: 'POST',
        body: { p_user: userId, p_match: live, p_n: 1, p_pick: 'strike', p_auto: false, p_next_move: 'strike', p_next_nonce: 'ab'.repeat(16) },
      }),
      startLocked: await fromConsole(page, '/functions/v1/play', { method: 'POST', body: { action: 'start', fighter: 'ravi' } }),
      // A token that claims the service role, unsigned: the server checks signatures.
      forgedToken: await fromConsole(page, '/rest/v1/unlocks', {
        method: 'POST',
        body: { user_id: userId, fighter_id: 'ravi' },
        token: `${btoa(JSON.stringify({ alg: 'none', typ: 'JWT' }))}.${btoa(JSON.stringify({ role: 'service_role', sub: userId }))}.`,
      }),
    };
    expect(attempts.insertUnlock.status).toBe(403);
    expect(attempts.changeStarter.status).toBe(403);
    expect(attempts.deleteUnlock.status).toBe(403);
    expect(attempts.recordMatch.status).toBe(403);
    expect(attempts.secondStarter).toMatchObject({ status: 400, body: { message: 'starter_already_chosen' } });
    expect(attempts.playThrow.status).toBe(403);
    expect(attempts.startLocked).toMatchObject({ status: 403, body: { error: 'fighter_locked' } });
    expect(attempts.forgedToken.status).toBe(401);

    // After a reload the account owns exactly what it did.
    await page.reload();
    await press(page.getByRole('button', { name: 'Play' }), info);
    await expect(page.getByRole('button', { name: /Rei Tamura/ })).toBeVisible();
    await expect(page.locator('.fighter-card--locked')).toHaveCount(7);
    expect((await fromConsole(page, '/rest/v1/unlocks?select=fighter_id')).body).toEqual([{ fighter_id: 'rei' }]);
    expect((await fromConsole(page, '/rest/v1/profiles?select=starter_id')).body).toEqual([{ starter_id: 'rei' }]);
    expect((await fromConsole(page, '/rest/v1/matches?select=id')).body).toEqual([]);
  });

  test('picks up a ranked match after a reload', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const answers = recordPlay(page);
    await signUp(page, info, newAccount());
    await pickStarter(page, info, 'Rei Tamura');
    await press(page.getByRole('button', { name: /Rei Tamura/ }), info);
    await expect(page.locator('main.arena')).toBeVisible();
    const handle = await page.locator('.hud-side--right .hud-tag').evaluate((el) => el.firstChild?.textContent ?? '');

    // One throw shown, and the next one open: reload.
    await playLive(page, info, (now) => now.phase === 'reveal' || now.phase === 'impact');
    await expect(page.locator('main.arena')).toHaveAttribute('data-phase', 'picking');
    expect(answers.filter((a) => a.request.action === 'throw')).toHaveLength(1);
    const lost = await healthLost(page);
    await page.reload();

    const resume = page.getByRole('button', { name: 'Resume match' });
    await expect(resume).toBeVisible();
    await expect(page.locator('.title-resume-note')).toContainText(handle.replace(/^CPU · /, ''));
    await press(resume, info);
    await expect(page.locator('main.arena')).toBeVisible();
    await expect(page.locator('.hud-mode')).toHaveText('Ranked');
    await expect(page.locator('.hud-side--right .hud-tag')).toContainText(handle.replace(/^CPU · /, ''));
    expect(await healthLost(page)).toEqual(lost);

    await playLive(page, info);
    await expect(page.locator('.result-save')).toHaveText('Saved to your account.');
    expect((await fromConsole(page, '/rest/v1/matches?select=forfeit')).body).toEqual([{ forfeit: false }]);
    expect(problems.filter((p) => !p.includes(PLAY_URL))).toEqual([]);
  });

  test('a lost answer is sent again and gets the same answer; a dead connection offers Try again', async ({ page, baseURL }, info) => {
    await watch(page, baseURL!, [STACK.url]);
    const answers = recordPlay(page);
    await signUp(page, info, newAccount());
    await pickStarter(page, info, 'Rei Tamura');

    // The first throw reaches the server, but its answer is lost on the way back.
    let dropped = 0;
    await page.route(PLAY_URL, async (route) => {
      const body = route.request().postDataJSON() as { action?: string; n?: number } | null;
      if (body?.action === 'throw' && body.n === 1 && dropped === 0) {
        dropped++;
        await route.fetch();
        await route.abort('connectionreset');
        return;
      }
      await route.continue();
    });
    await press(page.getByRole('button', { name: /Rei Tamura/ }), info);
    await expect(page.locator('main.arena')).toBeVisible();
    await playLive(page, info, (now) => now.phase === 'picking' && answers.some((a) => a.request.action === 'throw' && a.status === 200));
    expect(dropped).toBe(1);
    await expect(page.locator('.arena-failure')).toHaveCount(0);

    // Now the connection dies outright: after its retries the arena says so.
    await page.unroute(PLAY_URL);
    await page.route(PLAY_URL, (route) => route.abort('internetdisconnected'));
    await playLive(page, info, (now) => now.failure);
    await expect(page.getByRole('alert')).toContainText('Connection lost');

    // It comes back, and Try again carries on with the same throw.
    await page.unroute(PLAY_URL);
    await press(page.getByRole('button', { name: 'Try again' }), info);
    await expect(page.locator('.arena-failure')).toHaveCount(0);
    await playLive(page, info);
    await expect(page.locator('.result-save')).toHaveText('Saved to your account.');
    expect((await fromConsole(page, '/rest/v1/matches?select=forfeit')).body).toEqual([{ forfeit: false }]);
  });

  test("a match another tab replaced says it can't go on, and offers the new one", async ({ page, baseURL }, info) => {
    await watch(page, baseURL!, [STACK.url]);
    await signUp(page, info, newAccount());
    await pickStarter(page, info, 'Rei Tamura');
    await press(page.getByRole('button', { name: /Rei Tamura/ }), info);
    await expect(page.locator('main.arena')).toHaveAttribute('data-phase', 'picking');

    // Another tab starts a match, which forfeits this one. Starts are held 1.5 s apart.
    let other = await fromConsole(page, '/functions/v1/play', { method: 'POST', body: { action: 'start', fighter: 'rei' } });
    for (let i = 0; other.status === 429 && i < 10; i++) {
      await page.waitForTimeout(300);
      other = await fromConsole(page, '/functions/v1/play', { method: 'POST', body: { action: 'start', fighter: 'rei' } });
    }
    expect(other.status).toBe(200);

    await press(page.getByRole('navigation', { name: 'Your throw' }).getByRole('button').first(), info);
    const alert = page.locator('.arena-failure');
    await expect(alert).toContainText("This match can't go on. That match is already over.");
    await expect(alert.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await press(alert.getByRole('button', { name: 'Leave match' }), info);
    await expect(page.getByRole('button', { name: 'Resume match' })).toBeVisible();
    expect((await fromConsole(page, '/rest/v1/matches?select=forfeit')).body).toEqual([{ forfeit: true }]);
  });

  test("a signed-in player whose profile won't load is told so, never shown the guest screens", async ({ page }, info) => {
    await signUp(page, info, newAccount());
    await pickStarter(page, info, 'Rei Tamura');

    // From here the profile can't be read: the session is fine, the database isn't.
    await page.route(/\/rest\/v1\/profiles/, (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"unavailable"}' }));
    await page.reload();
    const bar = page.getByRole('navigation', { name: 'Account' });
    // The API client retries a 503 three times, 1, 2 and 4 seconds apart, before it gives up.
    await expect(bar).toContainText('Loading your account');
    await expect(bar.getByRole('alert')).toBeVisible({ timeout: 15_000 });
    await expect(bar.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(bar).not.toContainText('Playing as a guest');

    await press(page.getByRole('button', { name: 'Play', exact: true }), info);
    await expect(page.getByRole('heading', { name: 'Select' })).toBeVisible();
    await expect(page.locator('main.waiting').getByRole('alert')).toBeVisible();
    await expect(page.locator('.fighter-card')).toHaveCount(0);
    await expect(page.getByText('Guest: matches are unranked and not saved.')).toHaveCount(0);

    // Once the database answers again, Try again brings the account back.
    await page.unroute(/\/rest\/v1\/profiles/);
    await press(page.getByRole('button', { name: 'Back' }), info);
    await press(bar.getByRole('button', { name: 'Try again' }), info);
    await expect(bar).toContainText('Signed in as');
  });

  test('a magic link signs an existing account back in', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!, [STACK.url]);
    const account = newAccount();
    await signUp(page, info, account);
    await pickStarter(page, info, 'Rei Tamura');
    await press(page.getByRole('button', { name: 'Back' }), info);
    await press(page.getByRole('button', { name: 'Sign out' }), info);
    await expect(page.getByRole('navigation', { name: 'Account' })).toContainText('Playing as a guest');

    await press(page.getByRole('navigation', { name: 'Account' }).getByRole('button', { name: 'Sign in' }), info);
    await page.getByLabel('Email').fill(account.email);
    await press(page.getByRole('button', { name: 'Email me a sign-in link' }), info);
    await expect(page.getByRole('status').filter({ hasText: /link/i })).toBeVisible();

    let link: string | null = null;
    await expect.poll(async () => (link = await magicLinkFor(account.email)), { timeout: 15_000 }).not.toBeNull();
    await page.goto(link!);
    await expect(page.getByRole('navigation', { name: 'Account' })).toContainText(`Signed in as ${account.handle}`);
    // The one-time code is gone from the address bar.
    expect(new URL(page.url()).search).toBe('');
    expect(problems).toEqual([]);
  });
});

test.describe('guests', () => {
  test('are invited to sign up once, after their first win', async ({ page, baseURL }, info) => {
    const problems = await watch(page, baseURL!);
    await startSeeded(page, info, OUTCOMES.threeOne);
    await expect(page.locator('.hud-mode')).toHaveText('Unranked');
    await playOut(page, info, OUTCOMES.threeOne, false);
    await expect(page.locator('.result-save')).toHaveText('Unranked: not saved.');
    const prompt = page.getByRole('complementary', { name: 'Save your wins' });
    await expect(prompt).toBeVisible();
    await press(prompt.getByRole('button', { name: 'Not now' }), info);
    await expect(prompt).toHaveCount(0);

    // The same seeded match again: another win, and no second invitation.
    await press(page.getByRole('button', { name: 'Title' }), info);
    await startMatch(page, info);
    await playOut(page, info, OUTCOMES.threeOne, false);
    await expect(page.locator('main.result')).toBeVisible();
    await expect(prompt).toHaveCount(0);
    expect(problems).toEqual([]);
  });
});

/** A separate browser profile, on this project's device: its own storage, its own session. */
async function profile(browser: Browser, baseURL: string, info: TestInfo) {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use;
  const context = await browser.newContext({ baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });
  const page = await context.newPage();
  return { context, page };
}

/** The sign-in link in the newest email to `email` in the stack's test mail server, if any. */
async function magicLinkFor(email: string): Promise<string | null> {
  const search = await fetch(`${STACK.mailUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`).then((r) => r.json() as Promise<{ messages?: { ID: string }[] }>);
  const id = search.messages?.[0]?.ID;
  if (!id) return null;
  const message = await fetch(`${STACK.mailUrl}/api/v1/message/${id}`).then((r) => r.json() as Promise<{ Text?: string; HTML?: string }>);
  const text = `${message.Text ?? ''} ${message.HTML ?? ''}`;
  const m = /https?:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>]+/.exec(text);
  return m ? m[0].replace(/&amp;/g, '&') : null;
}
