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

/**
 * Text set in the pixel font off its grid: a size that isn't one of the documented steps
 * (8, 10, 12, 16 or 20 px, or a multiple of 8 from 24), a weight the face doesn't have,
 * which the browser fakes by smearing, or letter spacing that starts letters between
 * pixels (docs/design/pixel-art.md; review ART-2, UX-3).
 * Each entry names the element, its text and what is wrong; none means all is on the grid.
 */
export async function offGridType(scope: Locator): Promise<string[]> {
  return scope.evaluate((root) => {
    const onStep = (px: number) => [8, 10, 12, 16, 20].includes(px) || (px >= 24 && px % 8 === 0);
    const found: string[] = [];
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== '');
      if (!own || el.getClientRects().length === 0) continue;
      const s = getComputedStyle(el);
      if (!s.fontFamily.includes('Press Start 2P')) continue;
      const size = parseFloat(s.fontSize);
      const what = `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${el.textContent!.trim().slice(0, 24)}"`;
      if (!onStep(size)) found.push(`${what}: ${s.fontSize}`);
      if (s.fontWeight !== '400') found.push(`${what}: weight ${s.fontWeight}`);
      if (s.letterSpacing !== 'normal' && !Number.isInteger(parseFloat(s.letterSpacing))) found.push(`${what}: spacing ${s.letterSpacing}`);
    }
    return found;
  });
}
