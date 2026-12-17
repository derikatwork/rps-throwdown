// Helpers the e2e specs share.
import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';

/**
 * Collect console errors, page errors, CSP violations and requests to other hosts. Pass
 * the Supabase stack's URL in `allowed` for tests that sign in.
 */
export async function watch(page: Page, baseURL: string, allowed: readonly string[] = []) {
  const problems: string[] = [];
  const origins = new Set([baseURL, ...allowed].map((u) => new URL(u).origin));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol !== 'data:' && !origins.has(url.origin)) problems.push(`offsite request: ${r.url()}`);
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  return problems;
}

export async function startMatch(page: Page, info: TestInfo, fighter = 'Rei Tamura') {
  await press(page.getByRole('button', { name: 'Play' }), info);
  await press(page.getByRole('button', { name: new RegExp(fighter) }), info);
  await expect(page.locator('main.arena')).toBeVisible();
}

export async function press(target: Locator, info: TestInfo) {
  if (info.project.use.hasTouch) await target.tap();
  else await target.click();
}

/** Record every Web Animation the page starts, so the test can hold one at a moment. */
export async function recordAnimations(page: Page) {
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
