// Pixel checks on what the browser actually drew. A sprite drawn crisp has only its own
// colours; every other colour in its box is a blend, made when the browser resamples it
// between pixels (review ART-1, ART-7, ART-8). These read screenshots, so they mean
// something only at a whole device-pixel ratio: run them on the desktop project.
import type { Locator, Page, TestInfo } from '@playwright/test';
import { decodePng } from './png';

type Box = Readonly<{ x: number; y: number; width: number; height: number }>;

/** Colours in a region of the page that aren't in `allowed` (lowercase #rrggbb). */
async function strayPixels(page: Page, clip: Box, allowed: readonly string[]) {
  const ok = new Set(allowed.map((c) => parseInt(c.slice(1), 16)));
  const { width, height, rgba } = decodePng(await page.screenshot({ clip, animations: 'allow', caret: 'initial' }));
  let stray = 0;
  for (let i = 0; i < width * height; i++) {
    const rgb = (rgba[i * 4]! << 16) | (rgba[i * 4 + 1]! << 8) | rgba[i * 4 + 2]!;
    if (!ok.has(rgb)) stray++;
  }
  return { stray, total: width * height };
}

/**
 * Blended pixels in a fighter's sprite (`figure`, a `.fig-svg` or an element holding one),
 * drawn over `backdrop`. The backdrop is filled with pure green and the `hide` elements in it
 * (the stage art) hidden, so a crisp sprite shows its palette and green only. The region is
 * the sprite's box inside the backdrop's padding box, scrolled to the middle of the screen
 * clear of sticky bars; anything still over it is named in `covered`. `silhouette` allows
 * black, the colour a locked fighter is drawn in.
 */
export async function figureBlends(figure: Locator, backdrop: Locator, hide: string, { silhouette = false } = {}) {
  // Into the middle of its scroller (the nearest that scrolls, or the page), and nothing
  // else: scrollIntoView would also scroll boxes that clip, such as the stage box itself.
  await figure.evaluate((el) => {
    let box = el.parentElement;
    while (box && !(/auto|scroll/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight)) box = box.parentElement;
    const scroller = box ?? document.scrollingElement!;
    const view = box ? box.getBoundingClientRect() : { top: 0, height: innerHeight };
    const r = el.getBoundingClientRect();
    scroller.scrollTop += r.top + r.height / 2 - (view.top + view.height / 2);
  });
  const inner = await backdrop.evaluate((bg, hide) => {
    // What it changes, to put back after (window.__unblend), so a test can go on.
    const undo: Array<() => void> = [];
    const set = (el: HTMLElement | SVGElement, prop: 'background' | 'visibility', value: string) => {
      const was = el.style[prop];
      undo.push(() => (el.style[prop] = was));
      el.style[prop] = value;
    };
    set(bg, 'background', '#00ff00');
    bg.setAttribute('data-blend-backdrop', '');
    undo.push(() => bg.removeAttribute('data-blend-backdrop'));
    for (const el of bg.querySelectorAll<HTMLElement>(hide)) set(el, 'visibility', 'hidden');
    (window as unknown as { __unblend?: () => void }).__unblend = () => undo.forEach((f) => f());
    const cs = getComputedStyle(bg);
    const r = bg.getBoundingClientRect();
    return { l: r.left + parseFloat(cs.borderLeftWidth), t: r.top + parseFloat(cs.borderTopWidth), r: r.right - parseFloat(cs.borderRightWidth), b: r.bottom - parseFloat(cs.borderBottomWidth) };
  }, hide);
  const { clip, colours, covered } = await figure.evaluate((el, w) => {
    const svg = el.matches('.fig-svg') ? el : el.querySelector('.fig-svg')!;
    const colours = [...new Set([...svg.querySelectorAll('path')].map((p) => (p.getAttribute('fill') ?? '').toLowerCase()))];
    const s = svg.getBoundingClientRect();
    const x0 = Math.ceil(Math.max(s.left, w.l));
    const y0 = Math.ceil(Math.max(s.top, w.t));
    const x1 = Math.floor(Math.min(s.right, w.r));
    const y1 = Math.floor(Math.min(s.bottom, w.b));
    // Anything on top of the region that isn't part of the backdrop, on a 5×5 grid of points.
    let covered: string | undefined;
    for (let i = 0; i < 25 && !covered && x1 > x0 && y1 > y0; i++) {
      const top = document.elementFromPoint(x0 + ((x1 - x0) * ((i % 5) + 0.5)) / 5, y0 + ((y1 - y0) * (Math.floor(i / 5) + 0.5)) / 5);
      if (top && !top.closest('[data-blend-backdrop]')) covered = `${top.tagName.toLowerCase()}.${top.getAttribute('class') ?? ''}`;
    }
    return { clip: { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) }, colours, covered };
  }, inner);
  try {
    if (clip.width === 0 || clip.height === 0) return { stray: 0, total: 0, covered };
    return { ...(await strayPixels(backdrop.page(), clip, ['#00ff00', ...colours, ...(silhouette ? ['#000000'] : [])])), covered };
  } finally {
    await backdrop.evaluate(() => (window as unknown as { __unblend?: () => void }).__unblend?.());
  }
}

/** {@link figureBlends} for the fighter in a stage box (`.stage-box-window`). */
export function spriteBlends(window: Locator, options: { silhouette?: boolean } = {}) {
  return figureBlends(window.locator('.stage-box-fighter'), window, '.stage-box-art, .challenger-banner', options);
}

/** Colours in the NEW CHALLENGER banner, inside the stage, that aren't the band's own three. */
export async function bannerBlends(window: Locator, colours: readonly string[]) {
  const clip = await window.evaluate((win) => {
    const frame = parseFloat(getComputedStyle(win).borderLeftWidth) || 0;
    const w = win.getBoundingClientRect();
    const b = win.querySelector('.challenger-banner')!.getBoundingClientRect();
    const x0 = Math.ceil(Math.max(b.left, w.left + frame));
    const y0 = Math.ceil(Math.max(b.top, w.top + frame));
    const x1 = Math.floor(Math.min(b.right, w.right - frame));
    const y1 = Math.floor(Math.min(b.bottom, w.bottom - frame));
    return { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) };
  });
  return strayPixels(window.page(), clip, colours);
}

/** The stage's moving layers, hidden for a stage check: some fade by design. */
const STAGE_LAYERS = '.px-petal, .px-flood, .px-surf, .px-rain, .px-neon, .px-boat, .px-mote, .px-tassel, .px-flame';

/**
 * Blended pixels in a stage box's stage, with its fighter, banner and moving layers
 * hidden: a crisp stage shows its own colours only (its dithers are made of them). The
 * region is the part of the window the card shows, so a stage half slid in counts too.
 */
export async function stageBlends(window: Locator) {
  const { clip, colours } = await window.evaluate((win, layers) => {
    for (const el of win.querySelectorAll<HTMLElement>('.stage-box-fighter, .challenger-banner')) el.style.visibility = 'hidden';
    for (const el of win.querySelectorAll<SVGElement>(layers)) el.style.visibility = 'hidden';
    const svg = win.querySelector('.px-stage-svg')!;
    const colours = [...new Set([...svg.querySelectorAll('[fill]')].map((e) => (e.getAttribute('fill') ?? '').toLowerCase()).filter((f) => f.startsWith('#')))];
    const frame = parseFloat(getComputedStyle(win).borderLeftWidth) || 0;
    const w = win.getBoundingClientRect();
    let [x0, y0, x1, y1] = [w.left + frame, w.top + frame, w.right - frame, w.bottom - frame];
    // Clipped by every ancestor that clips, such as the card, at its padding box.
    for (let el = win.parentElement; el; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.overflow === 'visible') continue;
      const c = el.getBoundingClientRect();
      const [l, t, r, b] = [cs.borderLeftWidth, cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth].map(parseFloat) as [number, number, number, number];
      [x0, y0, x1, y1] = [Math.max(x0, c.left + l), Math.max(y0, c.top + t), Math.min(x1, c.right - r), Math.min(y1, c.bottom - b)];
    }
    const box = { x: Math.ceil(x0), y: Math.ceil(y0), width: Math.max(0, Math.floor(x1) - Math.ceil(x0)), height: Math.max(0, Math.floor(y1) - Math.ceil(y0)) };
    return { clip: box, colours };
  }, STAGE_LAYERS);
  if (clip.width === 0 || clip.height === 0) return { stray: 0, total: 0 };
  return strayPixels(window.page(), clip, colours);
}

/**
 * How a stage box (`.stage-box-window`) is set out, as problems (none when right): its
 * scale `s` a whole number of px, at least 1, and the stage 320×180 and the sprite 62×90 at
 * that scale, so every pixel is drawn the same size and none dropped (review ART-7). Where
 * the box sits needn't be whole: painted at a whole scale, every edge moves by the same
 * fraction and rounds the same way, which the blend checks above confirm.
 */
export async function stageBoxGrid(window: Locator): Promise<string[]> {
  return window.evaluate((win) => {
    const problems: string[] = [];
    const s = parseFloat(getComputedStyle(win).getPropertyValue('--sb-s'));
    if (!Number.isInteger(s) || s < 1) problems.push(`scale ${s}px`);
    const check = (what: string, el: Element | null, w: number, h: number) => {
      if (!el) return void problems.push(`no ${what}`);
      const r = el.getBoundingClientRect();
      if (r.width !== w * s || r.height !== h * s) problems.push(`${what} ${r.width}×${r.height}, not ${w * s}×${h * s}`);
    };
    check('stage', win.querySelector('.px-stage-svg'), 320, 180);
    check('sprite', win.querySelector('.stage-box-fighter .fig-svg'), 62, 90);
    return problems;
  });
}

/**
 * Every stage box in `scope`, as problems (none when right): each on its grid
 * ({@link stageBoxGrid}), and on the desktop project, where colours are exact, its sprite
 * unblended. A locked fighter's silhouette may be black.
 */
export async function stageBoxProblems(scope: Locator, info: TestInfo): Promise<string[]> {
  const boxes = await scope.locator('.stage-box-window').all();
  if (boxes.length === 0) return ['no stage boxes'];
  const problems: string[] = [];
  for (const [i, box] of boxes.entries()) {
    for (const p of await stageBoxGrid(box)) problems.push(`box ${i + 1}: ${p}`);
    if (info.project.name !== 'desktop') continue;
    const silhouette = (await box.locator('.fig--silhouette').count()) > 0;
    const { stray, total, covered } = await spriteBlends(box, { silhouette });
    if (covered) problems.push(`box ${i + 1}: the sprite is under ${covered}`);
    else if (total === 0) problems.push(`box ${i + 1}: no sprite seen`);
    if (stray > 0) problems.push(`box ${i + 1}: ${stray} of ${total} sprite pixels blended`);
  }
  return problems;
}
