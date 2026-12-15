// npm run screenshots: retake the README's screenshots (docs/screenshots) from the game
// itself, in Chromium from @playwright/test. They are documentation only: nothing in
// docs/ ships in the build, and the game itself still has no raster images.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = (name) => join(root, 'docs', 'screenshots', name);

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
  {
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
  {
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

  // The arena on a phone, waiting for the pick.
  {
    const { page, context, errors } = await open(devices['Pixel 7']);
    await toArena(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: out('phone.png') });
    if (errors.length) throw new Error(errors.join('\n'));
    await context.close();
  }

  // The sprite sheet, the line-up and the stages, held still.
  {
    const { page, context, errors } = await open({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }, '/scripts/screenshots/sheet.html');
    await page.waitForSelector('html[data-ready] .sheet');
    await page.waitForTimeout(200);
    await page.locator('.sheet').screenshot({ path: out('sprites.png') });
    await page.locator('.lineup').screenshot({ path: out('lineup.png') });
    await page.locator('.stages').screenshot({ path: out('stages.png') });
    await page.locator('.specials').screenshot({ path: out('specials.png') });
    if (errors.length) throw new Error(errors.join('\n'));
    await context.close();
  }
  console.log('docs/screenshots: title, select, arena, phone, sprites, lineup, stages, specials');
} finally {
  await browser.close();
  await server.close();
}
