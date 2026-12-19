// npm run screenshots: retake the README's screenshots (docs/screenshots) from the game
// itself, in Chromium from @playwright/test. They are documentation only: nothing in
// docs/ ships in the build, and the game itself still has no raster images.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';
import { createServer, loadEnv } from 'vite';
// Node runs this TypeScript module directly (type stripping), so there is one copy of the key helper.
import { serviceKey } from '../../db/support.ts';
import { STACK } from '../../e2e/stack.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = (name) => join(root, 'docs', 'screenshots', name);

/** Whether the local Supabase stack in .env.e2e is up. */
async function stackUp() {
  const env = loadEnv('e2e', root, 'VITE_');
  try {
    const res = await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: env.VITE_SUPABASE_ANON_KEY }, signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Where the confirmation email sent to `email` lands, on this script's server. Email
 * confirmations are on, as on a hosted project, so a new account has no session until its
 * link is followed. The link redirects to an address the stack allows, not this server's
 * port, so the script follows it and opens the address it redirects to here.
 */
async function confirmedUrl(email, base) {
  let id;
  for (let i = 0; i < 60 && !id; i++) {
    const found = await fetch(`${STACK.mailUrl}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`).then((r) => r.json());
    id = found.messages?.find((m) => /confirm/i.test(m.Subject))?.ID;
    if (!id) await new Promise((r) => setTimeout(r, 250));
  }
  if (!id) throw new Error(`No confirmation email to ${email}`);
  const mail = await fetch(`${STACK.mailUrl}/api/v1/message/${id}`).then((r) => r.json());
  const link = /https?:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>]+/.exec(`${mail.Text ?? ''}\n${mail.HTML ?? ''}`)?.[0].replace(/&amp;/g, '&');
  if (!link) throw new Error(`No link in the confirmation email to ${email}`);
  const res = await fetch(link, { redirect: 'manual' });
  const to = new URL(res.headers.get('location') ?? '');
  const here = new URL(base);
  [to.protocol, to.host] = [here.protocol, here.host];
  return to.href;
}

const W = { player: 'strike', opponent: 'grapple', outcome: 'win' };
const L = { player: 'strike', opponent: 'guard', outcome: 'loss' };

/** Record a finished match for a player, as the play function does at the end of one. */
async function recordMatch(userId, fighter, opponent, handle, throws) {
  const env = loadEnv('e2e', root, 'VITE_');
  const key = serviceKey(root);
  const res = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/record_match`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_user: userId, p_live_match: crypto.randomUUID(), p_fighter: fighter, p_opponent: opponent, p_handle: handle, p_throws: throws, p_forfeit: false }),
  });
  if (!res.ok) throw new Error(`record_match: ${res.status} ${await res.text()}`);
}

// `npm run screenshots -- accounts` retakes only the account screens.
const only = process.argv[2] === 'accounts' ? 'accounts' : null;

const server = await createServer({ root, logLevel: 'warn', server: { host: '127.0.0.1', port: 0 } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();

async function open(contextOptions, path = '/') {
  const context = await browser.newContext({ ...contextOptions, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(new URL(path, base).href);
  await page.evaluate(() => document.fonts.ready);
  return { page, context, errors };
}

/** Title → select → the arena as Rei, waiting for the pick. */
async function toArena(page) {
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByRole('button', { name: /Rei Tamura/ }).click();
  await page.waitForSelector('main.arena[data-phase="picking"]');
}

try {
  const desktop = { viewport: { width: 1280, height: 800 } };

  // Title and select.
  if (!only) {
    const { page, context, errors } = await open(desktop);
    await page.screenshot({ path: out('title.png') });
    await page.getByRole('button', { name: 'Play' }).click();
    await page.waitForSelector('main.select');
    await page.waitForTimeout(200);
    await page.screenshot({ path: out('select.png') });
    if (errors.length) throw new Error(errors.join('\n'));
    await context.close();
  }

  // The arena as a round the player wins lands: both throws still called out, the ring of
  // Rei's Rising Sun spreading over the loser, the hit flash over. A lost or drawn round
  // plays on; a lost match restarts.
  if (!only) {
    const { page, context, errors } = await open(desktop);
    const beats = { fist: 'fingers', palm: 'fist', fingers: 'palm' };
    const pose = (side) => page.locator(`.arena-fighter--${side} [data-fighter]`).getAttribute('data-pose');
    let shot = false;
    for (let round = 0; !shot; round++) {
      if (round > 30) throw new Error('No round won in 30 tries');
      if (round === 0 || (await page.locator('main.arena[data-phase="over"]').count())) {
        await page.goto(base);
        await toArena(page);
      }
      await page.waitForSelector('main.arena[data-phase="picking"]');
      await page.keyboard.press(String(1 + (round % 3)));
      await page.waitForSelector('main.arena[data-phase="reveal"]', { timeout: 10_000 });
      const [mine, theirs] = [await pose('player'), await pose('opponent')];
      if (beats[mine] !== theirs) {
        await page.waitForSelector('main.arena[data-phase="picking"], main.arena[data-phase="over"]', { timeout: 10_000 });
        continue;
      }
      await page.waitForSelector('main.arena[data-phase="impact"]');
      // The special lands at 320 ms and the loser flashes white until 440 ms. Finding the
      // phase takes a moment, so this lands after the flash, while the ring is still white.
      await page.waitForTimeout(440);
      await page.screenshot({ path: out('arena.png') });
      shot = true;
    }
    if (errors.length) throw new Error(errors.join('\n'));
    await context.close();
  }

  // A perfect win: a seeded match against Ana that the player wins 3–0 as Rei (the same
  // seed and throws as the "perfect" fixture in e2e/outcomes.ts), held at the moment
  // Thousand Fists lands.
  if (!only) {
    const { page, context, errors } = await open(desktop);
    await page.addInitScript(() => {
      const real = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (a) => {
        if (a instanceof Uint32Array && a.length === 1) {
          a[0] = 20261216;
          return a;
        }
        return real(a);
      };
      window.__anims = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const a = animate.apply(this, args);
        window.__anims.push(a);
        return a;
      };
    });
    await page.reload();
    await toArena(page);
    if ((await page.locator('.arena-fighter--opponent [data-fighter]').getAttribute('data-fighter')) !== 'ana') throw new Error('The seed no longer draws Ana');
    for (const key of ['3', '1', '3', '2']) {
      await page.waitForSelector('main.arena[data-phase="picking"]', { timeout: 15_000 });
      await page.keyboard.press(key);
      await page.waitForSelector('main.arena:not([data-phase="picking"])');
    }
    await page.waitForSelector('.fx-finisher-reel', { timeout: 20_000 });
    // FINISHER_TIMING.attack (1100 ms) and the flurry's contact (1120 ms), plus a little.
    await page.evaluate(() => {
      for (const a of window.__anims) {
        if (a.playState === 'finished' || a.playState === 'idle') continue;
        a.pause();
        a.currentTime = 2240;
      }
    });
    await page.waitForTimeout(100);
    await page.locator('.arena-stage').screenshot({ path: out('perfect.png') });
    if (errors.length) throw new Error(errors.join('\n'));
    await context.close();
  }

  // The arena on a phone, waiting for the pick.
  if (!only) {
    const { page, context, errors } = await open(devices['Pixel 7']);
    await toArena(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: out('phone.png') });
    if (errors.length) throw new Error(errors.join('\n'));
    await context.close();
  }

  // The sprite sheet, the line-up and the stages, held still.
  if (!only) {
    const { page, context, errors } = await open({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }, '/scripts/screenshots/sheet.html');
    await page.waitForSelector('html[data-ready] .sheet');
    await page.waitForTimeout(200);
    await page.locator('.sheet').screenshot({ path: out('sprites.png') });
    await page.locator('.lineup').screenshot({ path: out('lineup.png') });
    await page.locator('.stages').screenshot({ path: out('stages.png') });
    await page.locator('.specials').screenshot({ path: out('specials.png') });
    await page.locator('.finishers').screenshot({ path: out('finishers.png') });
    if (errors.length) throw new Error(errors.join('\n'));
    await context.close();
  }
  if (!only) console.log('docs/screenshots: title, select, arena, perfect, phone, sprites, lineup, stages, specials, finishers');

  // The account screens, from a build with accounts on (mode e2e, .env.e2e). They need the
  // local Supabase stack (npx supabase start); without it they are skipped.
  if (await stackUp()) {
    const accounts = await createServer({ root, mode: 'e2e', logLevel: 'warn', server: { host: '127.0.0.1', port: 0 } });
    await accounts.listen();
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(accounts.resolvedUrls.local[0]);
      await page.evaluate(() => document.fonts.ready);
      await page.getByRole('navigation', { name: 'Account' }).getByRole('button', { name: 'Sign up' }).click();
      // A fresh account each run. Digits that never fold into letters keep the handle
      // clear of the word list; six of them, so a rerun on the same stack doesn't meet an
      // account from an earlier one.
      const digits = Array.from({ length: 6 }, () => '2689'[Math.floor(Math.random() * 4)]).join('');
      const email = `player${digits}@example.com`;
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Password').fill('correct-horse-1');
      await page.getByLabel('Handle').fill(`Player_${digits}`);
      await page.screenshot({ path: out('signup.png') });
      await page.locator('form').getByRole('button', { name: 'Create account' }).click();
      await page.getByRole('status').filter({ hasText: 'for a link to confirm your account' }).waitFor();
      await page.goto(await confirmedUrl(email, page.url()));
      await page.getByRole('heading', { name: 'Pick your starter' }).waitFor();
      await page.getByRole('button', { name: /Nok Chaiyo/ }).click();
      await page.screenshot({ path: out('starter.png'), fullPage: true });
      await page.getByRole('button', { name: 'Start with Nok' }).click();
      await page.getByRole('heading', { name: 'Select' }).waitFor();

      // Six matches on record: four wins, one of them perfect. That unlocks Rei (two
      // wins), Mei Lin (a perfect win) and Ji-woo (four wins), and leaves progress
      // toward the rest.
      const userId = await page.evaluate(() => {
        const key = Object.keys(window.localStorage).find((k) => k.endsWith('-auth-token'));
        return JSON.parse(window.localStorage.getItem(key)).user.id;
      });
      const played = [
        ['ana', 'IronCrane_47', [L, W, W, W]],
        ['rei', 'SilentOwl_12', [W, L, L, L]],
        ['dmitri', 'NeonFox_94', [W, W, W]],
        ['jiwoo', 'GhostLotus_08', [W, L, W, L, W]],
        ['tetsuya', 'RustyBell_31', [L, L, W, L]],
        ['ravi', 'IronCrane_47', [W, W, L, W]],
      ];
      for (const [opponent, handle, throws] of played) await recordMatch(userId, 'nok', opponent, handle, throws);
      await page.reload();
      await page.getByRole('button', { name: 'Play' }).click();
      await page.getByRole('heading', { name: 'Select' }).waitFor();
      await page.screenshot({ path: out('select-ranked.png'), fullPage: true });

      await page.getByRole('button', { name: 'Back' }).click();
      await page.getByRole('navigation', { name: 'Account' }).getByRole('button', { name: 'Account' }).click();
      await page.locator('.account-match').first().waitFor();
      await page.screenshot({ path: out('account.png'), fullPage: true });
      if (errors.length) throw new Error(errors.join('\n'));
      await context.close();

      // The NEW CHALLENGER card, finished (reduced motion opens it that way), from the
      // rig lab's preview, which shows the same card the result screen does.
      const lab = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
      const labPage = await lab.newPage();
      await labPage.goto(new URL('/#lab', accounts.resolvedUrls.local[0]).href);
      await labPage.evaluate(() => document.fonts.ready);
      await labPage.getByRole('group', { name: 'New challenger' }).getByRole('button', { name: 'Ana', exact: true }).click();
      await labPage.locator('.challenger-card').screenshot({ path: out('new-challenger.png') });
      await lab.close();
      console.log('docs/screenshots: signup, starter, select-ranked, account, new-challenger');
    } finally {
      await accounts.close();
    }
  } else {
    console.log('Skipped the account screens: the local Supabase stack is not running (npx supabase start).');
  }
} finally {
  await browser.close();
  await server.close();
}
