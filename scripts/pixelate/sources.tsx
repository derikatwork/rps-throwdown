// What the generator pixelates: SVG markup for every fighter part, hand icon and stage,
// built from the vector art with no DOM, so a unit test can rebuild it in Node and check
// that src/pixel/data was generated from the art as it is now (see sourceHash).
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { ROSTER } from '../../src/fighters';
import { HAND_POSES, RIG, hand, tonesFor, type HandPose } from '../../src/fighters/rig';
import { STAGES } from '../../src/stages';
import type { ArmFrame } from '../../src/pixel/format';
import { GENERATOR_VERSION, hashString } from './quantize';

/** A sprite pixel is 2.5 rig units, so a fighter is 60×88 before its outline. */
export const SPRITE = Object.freeze({ w: 60, h: 88, supersample: 4 });
export const UNIT = RIG.width / SPRITE.w;
/** Stages: 320×180, a pixel is 3 units of the 960×540 stage canvas. */
export const STAGE_PX = Object.freeze({ w: 320, h: 180 });
/** Hand icons: 18×18 pixels before the outline, at the fighters' scale. */
export const ICON = 18;

export const ARM_ANGLE: Readonly<Record<ArmFrame, number>> = Object.freeze({
  rest: RIG.armAngles.rest,
  mid: (RIG.armAngles.rest + RIG.armAngles.pumpHigh) / 2,
  high: RIG.armAngles.pumpHigh,
  throw: RIG.armAngles.throw,
  win: RIG.armAngles.win,
});

/** Skin for the hand icons on screens with no fighter of their own (the title). */
export const NEUTRAL_SKIN = Object.freeze({ skin: '#d6a47a', skinShade: '#ab8362' });

const svg = (viewBox: string, children: ReactNode) =>
  renderToStaticMarkup(
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox}>
      {children}
    </svg>,
  );

export type FighterSources = Readonly<{
  /** The body at rest, and breathing in (the shoulders a pixel lower). */
  body: readonly [string, string];
  arm: Readonly<Record<ArmFrame, Readonly<Record<HandPose, string>>>>;
}>;

export function fighterSources(entry: (typeof ROSTER)[number]): FighterSources {
  const t = tonesFor(entry.fighter.palette);
  const viewBox = `0 0 ${RIG.width} ${RIG.height}`;
  // Breathing in: everything above the feet squashes so the shoulders drop exactly a pixel.
  const breath = 1 - UNIT / (RIG.ground - RIG.shoulders);
  const arm = {} as Record<ArmFrame, Record<HandPose, string>>;
  for (const frame of Object.keys(ARM_ANGLE) as ArmFrame[]) {
    arm[frame] = {} as Record<HandPose, string>;
    for (const pose of HAND_POSES) {
      arm[frame][pose] = svg(
        viewBox,
        <g transform={`rotate(${ARM_ANGLE[frame]} ${RIG.leadShoulder.x} ${RIG.leadShoulder.y})`}>
          {entry.art.leadArm(t)}
          <g transform={`translate(${RIG.wrist.x} ${RIG.wrist.y})`}>{hand(pose, t)}</g>
        </g>,
      );
    }
  }
  return {
    body: [
      svg(viewBox, entry.art.body(t)),
      svg(viewBox, <g transform={`translate(0 ${RIG.ground}) scale(1 ${breath}) translate(0 ${-RIG.ground})`}>{entry.art.body(t)}</g>),
    ],
    arm,
  };
}

export type HandColours = Readonly<{ skin: string; skinShade: string }>;

/** The shared hand with a stub of forearm, pointing the way it is thrown. */
export function handSources(colours: HandColours): Readonly<Record<HandPose, string>> {
  const out = {} as Record<HandPose, string>;
  for (const pose of HAND_POSES) {
    out[pose] = svg(
      `-15 -22.5 ${ICON * UNIT} ${ICON * UNIT}`,
      <>
        <path d="M-16 0 L-1 0" stroke={colours.skin} strokeWidth={9} />
        {hand(pose, colours)}
      </>,
    );
  }
  return out;
}

/** Hand-icon sets: one per fighter, in their skin, and a neutral one. */
export function handColourSets(): Readonly<Record<string, HandColours>> {
  const sets: Record<string, HandColours> = {};
  for (const entry of ROSTER) {
    const t = tonesFor(entry.fighter.palette);
    sets[entry.fighter.id] = { skin: t.skin, skinShade: t.skinShade };
  }
  sets.neutral = NEUTRAL_SKIN;
  return sets;
}

export function stageSource(stage: (typeof STAGES)[number]): string {
  return renderToStaticMarkup(<stage.Art />);
}

/**
 * A hash of everything the generator reads: the generator version, the sizes, and the
 * markup of every source. The generator stores it next to the data, and a unit test
 * recomputes it, so changed art with stale pixel data fails the tests.
 */
export function sourceHash(): string {
  const parts: string[] = [String(GENERATOR_VERSION), JSON.stringify({ SPRITE, STAGE_PX, ICON })];
  for (const entry of ROSTER) {
    const f = fighterSources(entry);
    parts.push(entry.fighter.id, ...f.body, ...Object.values(f.arm).flatMap((poses) => Object.values(poses)));
  }
  for (const [id, colours] of Object.entries(handColourSets())) parts.push(id, ...Object.values(handSources(colours)));
  for (const stage of STAGES) parts.push(stage.id, stageSource(stage));
  return hashString(parts.join('\u0000'));
}
