// The game's 16-bit art: fighters, stages and hand icons drawn from the generated pixel
// data as crisp SVG paths (one per colour). The vector art in src/fighters and
// src/stages is the source; `npm run pixelate` regenerates src/pixel/data from it.
import { useId, type CSSProperties, type ReactNode } from 'react';
import type { HandPose, RosterEntry } from '../fighters/rig';
import { LOCKED_LABEL, RIG, type ArmState } from '../fighters/rig';
import { FIGHTER_SPRITES } from './data/fighters';
import { HAND_ICONS } from './data/hands';
import { STAGE_PIXELS } from './data/stages';
import { ARM_FRAMES, DITHER_CELLS, imagePaths, type FighterSprites, type HandIcons, type PixelImage, type StagePixels } from './format';
import './pixel.css';

/** A stage pixel is 3 units of the 960×540 stage canvas. */
export const STAGE_PX = Object.freeze({ w: 320, h: 180, ground: 460 / 3 });

export function spritesFor(fighterId: string): FighterSprites {
  const s = FIGHTER_SPRITES[fighterId];
  if (!s) throw new Error(`No pixel sprites for fighter "${fighterId}": run npm run pixelate`);
  return s;
}

export function stagePixelsFor(stageId: string): StagePixels {
  const s = STAGE_PIXELS[stageId];
  if (!s) throw new Error(`No pixel art for stage "${stageId}": run npm run pixelate`);
  return s;
}

/** One path per colour. `fill` maps a colour index to an SVG paint. */
function Paths({ img, fill }: { img: PixelImage; fill: (c: number) => string }) {
  return (
    <>
      {[...imagePaths(img)].map(([c, d]) => (
        <path key={c} d={d} fill={fill(c)} />
      ))}
    </>
  );
}

/* --------------------------------------------------------------- fighters */

export type PixelFighterProps = Readonly<{
  entry: RosterEntry;
  pose?: HandPose;
  state?: ArmState;
  /** Which side of the screen. The right-hand fighter is mirrored to face left. */
  side?: 'left' | 'right';
  /** Draw in solid black, as for locked fighters. A silhouette never announces its name. */
  silhouette?: boolean;
  /** Accessible name. Omit when the fighter is decorative or named nearby. */
  label?: string;
  className?: string;
}>;

/**
 * A fighter as a 16-bit sprite. It fills the height of its container and keeps its
 * proportions. Same props and data attributes as the vector FighterRig: the arm frame
 * shown follows data-state in CSS, so a state change never re-renders the sprite.
 */
export function PixelFighter({ entry, pose = 'fist', state = 'rest', side = 'left', silhouette = false, label, className }: PixelFighterProps) {
  const sprites = spritesFor(entry.fighter.id);
  const fill = (c: number) => sprites.palette[c] as string;
  const classes = ['fig', 'pfig', silhouette ? 'fig--silhouette' : '', className ?? ''].filter(Boolean).join(' ');
  const name = label && silhouette ? LOCKED_LABEL : label;
  const style = {
    '--pump-ms': `${RIG.pump.ms}ms`,
    '--pump-count': RIG.pump.count,
    aspectRatio: `${sprites.w} / ${sprites.h}`,
  } as CSSProperties;
  return (
    <div className={classes} style={style} data-fighter={entry.fighter.id} data-state={state} data-side={side} data-pose={pose}>
      <svg
        className="fig-svg"
        viewBox={`0 0 ${sprites.w} ${sprites.h}`}
        shapeRendering="crispEdges"
        xmlns="http://www.w3.org/2000/svg"
        {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true, focusable: false })}
      >
        <g className="pfig-body" data-breath="0">
          <Paths img={sprites.body[0]} fill={fill} />
        </g>
        <g className="pfig-body" data-breath="1">
          <Paths img={sprites.body[1]} fill={fill} />
        </g>
        {/* The arm twice: as drawn, and a pixel lower for the second breath frame, placed
            by a fixed SVG attribute and swapped with the body's frames. Moving one arm with
            a CSS transform made the browser resample it between pixels (review ART-8). */}
        {([0, 1] as const).map((breath) => (
          <g key={breath} className="pfig-arms" data-breath={breath} {...(breath ? { transform: `translate(0 ${sprites.breathDrop})` } : {})}>
            {ARM_FRAMES.map((frame) => (
              <g key={frame} className="pfig-arm" data-frame={frame}>
                <Paths img={sprites.arm[frame][pose]} fill={fill} />
              </g>
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Where a fighter's feet are, as a share of the sprite's height (for laying out on a stage). */
export function groundShare(fighterId: string): number {
  const s = spritesFor(fighterId);
  return s.ground / s.h;
}

/* ----------------------------------------------------------------- stages */

/**
 * A stage's pixels as SVG content in stage-pixel space (320×180): the still image with
 * its dither patterns, then the animated layers. Put it inside an <svg> with a 320×180
 * viewBox; the arena draws two of these in one, so both share one pixel grid.
 */
export function StageLayer({ stageId, clipPath }: { stageId: string; clipPath?: string }) {
  const stage = stagePixelsFor(stageId);
  const prefix = `px${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const paint = (c: number) => {
    const f = stage.fills[c];
    return typeof f === 'number' ? (stage.palette[f] as string) : `url(#${prefix}-${c})`;
  };
  return (
    <g className="px-stage" data-stage={stageId} {...(clipPath ? { clipPath } : {})}>
      <defs>
        {stage.fills.map((f, c) =>
          typeof f === 'number' ? null : (
            <pattern key={c} id={`${prefix}-${c}`} width="2" height="2" patternUnits="userSpaceOnUse">
              <rect width="2" height="2" fill={stage.palette[f[0]]} />
              <path d={DITHER_CELLS[f[2]].map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')} fill={stage.palette[f[1]]} />
            </pattern>
          ),
        )}
      </defs>
      <Paths img={stage.image} fill={paint} />
      {stage.overlays.map((o, i) => {
        const layer = (
          <g key={i} className={o.className} style={o.style as CSSProperties | undefined} {...(o.opacity !== undefined ? { opacity: o.opacity } : {})}>
            <Paths img={o.image} fill={(c) => o.colours[c] as string} />
          </g>
        );
        if (!o.clip) return layer;
        // The clip sits outside the moving layer, so it stays put while the layer moves.
        const [x, y, w, h] = o.clip;
        return (
          <g key={i} clipPath={`url(#${prefix}-clip${i})`}>
            <clipPath id={`${prefix}-clip${i}`}>
              <rect x={x} y={y} width={w} height={h} />
            </clipPath>
            {layer}
          </g>
        );
      })}
    </g>
  );
}

/** A stage on its own, filling its box (xMidYMid slice keeps the 16:9 canvas). */
export function PixelStage({ stageId, children }: { stageId: string; children?: ReactNode }) {
  return (
    <svg
      className="stage-svg px-stage-svg"
      viewBox={`0 0 ${STAGE_PX.w} ${STAGE_PX.h}`}
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <StageLayer stageId={stageId} />
      {children}
    </svg>
  );
}

/* ------------------------------------------------------------- hand icons */

export function handIconsFor(fighterId?: string): HandIcons {
  return (fighterId ? HAND_ICONS[fighterId] : undefined) ?? (HAND_ICONS.neutral as HandIcons);
}

/** The shared hand as a pixel icon, in a fighter's skin (or a neutral one). Decorative. */
export function HandIcon({ pose, fighterId, className }: { pose: HandPose; fighterId?: string; className?: string }) {
  const icons = handIconsFor(fighterId);
  const img = icons[pose];
  return (
    <svg
      className={['hand-icon', className].filter(Boolean).join(' ')}
      viewBox={`0 0 ${icons.w} ${icons.h}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      data-pose={pose}
    >
      <Paths img={img} fill={(c) => icons.palette[c] as string} />
    </svg>
  );
}
