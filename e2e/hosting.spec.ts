// What the server sends with every page (milestone 8 review: SEC-4, R3 and Q6): headers that
// stop another site framing the game, and the game itself at the account page's address.
// vite preview serves the e2e build; src/headers.test.ts checks that the static-host
// configs say the same as vite.config.ts.
import { expect, test } from '@playwright/test';
import { APP_ROUTES, SECURITY_HEADERS } from '../vite.config';

test.describe('hosting', () => {
  test('every page and file carries the framing and sniffing headers', async ({ page, request }) => {
    await page.goto('/');
    const script = await page.locator('script[type="module"][src]').first().getAttribute('src');
    for (const path of ['/', ...APP_ROUTES, script!, '/licenses/press-start-2p-OFL.txt']) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      const headers = res.headers();
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(headers[name.toLowerCase()], `${name} on ${path}`).toBe(value);
    }
  });

  test('the account page is served the game at its own address', async ({ request }) => {
    for (const path of APP_ROUTES) {
      const res = await request.get(path);
      expect(res.headers()['content-type']).toMatch(/^text\/html/);
      expect(await res.text()).toContain('<div id="root">');
    }
  });

  test('another site cannot frame the game', async ({ page, baseURL }) => {
    const refused: string[] = [];
    page.on('console', (m) => {
      if (/frame-ancestors|X-Frame-Options/i.test(m.text())) refused.push(m.text());
    });
    // A page on another origin (about:blank here) that tries to show the game in a frame.
    await page.setContent(`<iframe src="${baseURL}/account" width="400" height="300"></iframe>`);
    await expect.poll(() => refused.length, { timeout: 10_000 }).toBeGreaterThan(0);
    const frame = page.frames().find((f) => f !== page.mainFrame());
    await expect(frame!.locator('main')).toHaveCount(0);
  });
});
