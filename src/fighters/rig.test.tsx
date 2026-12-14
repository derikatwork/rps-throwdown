// The rig's contract, checked on the server-rendered SVG: the canvas, the arm and
// hand structure every fighter shares, and the art standard's style rules.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MOVES } from '../game/types';
import { ROSTER } from './index';
import {
  ARM_STATES,
  FighterRig,
  HAND_POSES,
  LOCKED_LABEL,
  PUMP_TOTAL_MS,
  RIG,
  allowedColours,
  hand,
  offHand,
  poseForMove,
  shade,
  tonesFor,
  type RosterEntry,
} from './rig';

const html = (el: ReactElement) => renderToStaticMarkup(el);
const svgOf = (el: ReactElement) => html(<svg>{el}</svg>);

/** The chain of class names (or tag names) enclosing the first element whose class is `cls`. */
function ancestry(markup: string, cls: string): string[] | null {
  const stack: string[] = [];
  for (const m of markup.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    const [, closing, tag, attrs, selfClosing] = m;
    if (closing) {
      stack.pop();
      continue;
    }
    const name = /class="([^"]+)"/.exec(attrs ?? '')?.[1] ?? tag ?? '';
    if (name.split(' ').includes(cls)) return [...stack];
    if (!selfClosing) stack.push(name);
  }
  return null;
}

/** The lead hand's markup, with the fighter's skin tones swapped for placeholders. */
function leadHand(entry: RosterEntry, pose: (typeof HAND_POSES)[number]): string {
  const t = tonesFor(entry.fighter.palette);
  const m = /<g class="hand"[^>]*>([\s\S]*?<\/g>)<\/g>/.exec(html(<FighterRig entry={entry} pose={pose} />));
  if (!m?.[1]) throw new Error(`No hand group for ${entry.fighter.id}`);
  return m[1].replaceAll(t.skinShade, 'SKIN_SHADE').replaceAll(t.skin, 'SKIN');
}

describe('shade', () => {
  it('darkens each channel by the given amount', () => {
    expect(shade('#ffffff')).toBe('#cccccc');
    expect(shade('#ff8000', 0.5)).toBe('#804000');
    expect(shade('#000000')).toBe('#000000');
  });

  it('rejects anything but #rrggbb', () => {
    expect(() => shade('red')).toThrow();
    expect(() => shade('#fff')).toThrow();
  });
});

describe('hand poses', () => {
  it('maps strike, guard and grapple to fist, palm and two fingers', () => {
    expect(MOVES.map(poseForMove)).toEqual(['fist', 'palm', 'fingers']);
    expect(new Set(MOVES.map(poseForMove))).toEqual(new Set(HAND_POSES));
  });

  it('draws three different hands, each tagged with its pose', () => {
    const tones = { skin: '#aa8866', skinShade: '#886644' };
    const drawn = HAND_POSES.map((pose) => svgOf(hand(pose, tones)));
    HAND_POSES.forEach((pose, i) => expect(drawn[i]).toContain(`data-pose="${pose}"`));
    expect(new Set(drawn).size).toBe(3);
  });

  it.each(HAND_POSES)('swaps the %s pose into every fighter identically, apart from skin colour', (pose) => {
    const hands = ROSTER.map((entry) => leadHand(entry, pose));
    expect(hands[0]).toContain(`data-pose="${pose}"`);
    for (const h of hands) expect(h).toBe(hands[0]);
  });

  it('draws rear hands with the same shared fist', () => {
    const t = tonesFor(ROSTER[0]!.fighter.palette);
    expect(svgOf(offHand(t, 10, 20, -30))).toContain(svgOf(hand('fist', t)).replace(/^<svg>|<\/svg>$/g, ''));
  });
});

describe.each(ROSTER.map((e) => [e.fighter.id, e] as const))('%s on the rig', (_id, entry) => {
  const allowed = allowedColours(entry.fighter.palette);
  const every = HAND_POSES.flatMap((pose) =>
    ARM_STATES.map((state) => html(<FighterRig entry={entry} pose={pose} state={state} />)),
  );

  it('uses the shared canvas and puts the hand inside the rotating arm', () => {
    const markup = every[0]!;
    expect(markup).toContain(`viewBox="0 0 ${RIG.width} ${RIG.height}"`);
    expect(ancestry(markup, 'hand')?.at(-1)).toBe('arm');
    expect(ancestry(markup, 'arm')?.at(-1)).toBe('fig-body');
    expect(markup).toContain(`<g class="hand" transform="translate(${RIG.wrist.x} ${RIG.wrist.y})">`);
    expect(markup.match(/class="hand"/g)).toHaveLength(1);
  });

  it('draws hands only through the shared hand(), never its own', () => {
    const t = tonesFor(entry.fighter.palette);
    const body = svgOf(<>{entry.art.body(t)}</>);
    const arm = svgOf(<>{entry.art.leadArm(t)}</>);
    expect(arm).not.toContain('data-pose');
    expect(body.match(/data-pose=/g)?.length ?? 0).toBe(body.match(/class="off-hand"/g)?.length ?? 0);
  });

  it('only uses its four palette colours, one shadow tone each, white and near-black', () => {
    for (const markup of every) {
      for (const [, colour] of markup.matchAll(/(?:fill|stroke)="([^"]+)"/g)) {
        if (colour === 'none') continue;
        expect(allowed, `${colour} is not in the palette`).toContain(colour!.toLowerCase());
      }
      for (const [hex] of markup.matchAll(/#[0-9a-f]{3,8}\b/gi)) expect(allowed).toContain(hex.toLowerCase());
    }
  });

  it('has no gradients, images, or strokes thinner than 2 units', () => {
    for (const markup of every) {
      expect(markup).not.toMatch(/Gradient|url\(#|<image|<foreignObject|href=/);
      for (const [, w] of markup.matchAll(/stroke-width="([^"]+)"/g)) expect(Number(w)).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('FighterRig', () => {
  const entry = ROSTER[0]!;

  it('exposes pose, state and side for styling and tests', () => {
    const markup = html(<FighterRig entry={entry} pose="palm" state="win" side="right" />);
    expect(markup).toMatch(/data-fighter="rei"/);
    expect(markup).toMatch(/data-state="win"/);
    expect(markup).toMatch(/data-side="right"/);
    expect(markup).toMatch(/data-pose="palm"/);
  });

  it('defaults to a fist at rest on the left', () => {
    const markup = html(<FighterRig entry={entry} />);
    expect(markup).toMatch(/data-state="rest"[^>]*data-side="left"[^>]*data-pose="fist"/);
  });

  it('is named when labelled and hidden from assistive tech when not', () => {
    expect(html(<FighterRig entry={entry} label="Rei Tamura" />)).toMatch(/role="img" aria-label="Rei Tamura"/);
    expect(html(<FighterRig entry={entry} />)).toMatch(/aria-hidden="true"/);
  });

  it('draws locked fighters as silhouettes', () => {
    expect(html(<FighterRig entry={entry} silhouette />)).toMatch(/class="fig fig--silhouette"/);
  });

  it('never announces a locked fighter by name (review Q1)', () => {
    const locked = html(<FighterRig entry={entry} silhouette label="Rei Tamura" />);
    expect(locked).toContain(`aria-label="${LOCKED_LABEL}"`);
    expect(locked).not.toContain('Rei Tamura');
    expect(html(<FighterRig entry={entry} silhouette />)).toMatch(/aria-hidden="true"/);
  });

  it('passes the pump timing to CSS', () => {
    expect(html(<FighterRig entry={entry} />)).toContain(`--pump-ms:${RIG.pump.ms}ms;--pump-count:${RIG.pump.count}`);
    expect(PUMP_TOTAL_MS).toBe(RIG.pump.ms * RIG.pump.count);
  });
});

describe('rig.css', () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'rig.css'), 'utf8').replace(/\s+/g, ' ');
  const a = RIG.armAngles;

  it('rotates the arm around the lead shoulder', () => {
    expect(css).toContain('transform-box: view-box;');
    expect(css).toContain(`transform-origin: ${RIG.leadShoulder.x}px ${RIG.leadShoulder.y}px;`);
  });

  it('uses the angles in RIG.armAngles for every state', () => {
    expect(css).toMatch(new RegExp(`\\.fig \\.arm \\{[^}]*transform: rotate\\(${a.rest}deg\\)`));
    expect(css).toMatch(new RegExp(`\\[data-state='throw'\\] \\.arm \\{ transform: rotate\\(${a.throw}deg\\)`));
    expect(css).toMatch(new RegExp(`\\[data-state='win'\\] \\.arm \\{ transform: rotate\\(${a.win}deg\\)`));
    expect(css).toMatch(new RegExp(`0%, 100% \\{ transform: rotate\\(${a.rest}deg\\); \\} 50% \\{ transform: rotate\\(${a.pumpHigh}deg\\)`));
  });

  it('mirrors the right-hand fighter and turns motion off for reduced motion', () => {
    expect(css).toContain(".fig[data-side='right'] .fig-svg { transform: scaleX(-1); }");
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.fig\[data-state='pump'\] \.arm \{ animation: none; \}/);
    expect(reduced).toMatch(/\.fig-body \{ animation: none; \}/);
    expect(reduced).toMatch(/\.fig \.arm \{ transition: none; \}/);
  });
});
