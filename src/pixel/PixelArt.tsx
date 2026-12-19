// The game's 16-bit art: fighters, stages and hand icons drawn from the generated pixel
// data as crisp SVG paths (one per colour). The vector art in src/fighters and
// src/stages is the source; `npm run pixelate` regenerates src/pixel/data from it.
import { useId, type CSSProperties, type ReactNode } from 'react';
import type { HandPose, RosterEntry } from '../fighters/rig';
import { LOCKED_LABEL, RIG, type ArmState } from '../fighters/rig';
import { FIGHTER_SPRITES } from './data/fighters';
import { HAND_ICONS } from './data/hands';
import { STAGE_PIXELS } from './data/stages';
import { ARM_FRAMES, DITHER_CELLS, decode, imagePaths, type ArmFrame, type FighterSprites, type HandIcons, type PixelImage, type StagePixels } from './format';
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

/**
 * A locked fighter's look: solid black, with a one-pixel rim so the shape still reads on the
 * darkest stages, where black alone nearly vanished (review ART-6: Ji-woo at 1.19:1). The rim
 * is 5.96:1 against the black, on the 15-bit grid as the sprites' colours are.
 */
export const SILHOUETTE = Object.freeze({ fill: '#000000', rim: '#8c84a5' });

/** An image's drawn pixels on a w×h grid, moved down by `dy`. */
function maskOf(img: PixelImage, w: number, h: number, dy: number, into: Uint8Array) {
  const px = decode(img);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const [X, Y] = [img.x + x, img.y + y + dy];
      if (px[y * img.w + x]! >= 0 && X >= 0 && Y >= 0 && X < w && Y < h) into[Y * w + X] = 1;
    }
  }
}

/** Gaps the figure closes round that are this small are seams, not shape: filled black. */
const PINHOLE = 4;

type Rim = Readonly<{ rim: string; fill: string }>;
const rimCache = new Map<string, Rim>();

/** Path data for the marked pixels, a run per row, moved up by `dy`. */
function runsPath(marked: Uint8Array, w: number, h: number, dy: number): string {
  let d = '';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!marked[y * w + x]) continue;
      const start = x;
      while (x < w && marked[y * w + x]) x++;
      d += `M${start} ${y - dy}h${x - start}v1h-${x - start}z`;
    }
  }
  return d;
}

/**
 * The silhouette's rim for one breath frame and arm frame: every pixel of the sprite's grid
 * off the body and the arm that touches them, diagonals included. A pinhole the figure
 * closes round (a seam of up to PINHOLE pixels between an arm and the body) is filled black
 * instead, so the rim doesn't dot the inside; a bigger gap is shape, and is rimmed (Mei
 * Lin's arm). Path data in the arm copy's own coordinates, so `breath` 1 is drawn
 * `breathDrop` higher, as its group is moved down by that much.
 */
function silhouetteRim(id: string, sprites: FighterSprites, pose: HandPose, frame: ArmFrame, breath: 0 | 1): Rim {
  const key = `${id}:${pose}:${frame}:${breath}`;
  const cached = rimCache.get(key);
  if (cached) return cached;
  const { w, h } = sprites;
  const dy = breath * sprites.breathDrop;
  const shape = new Uint8Array(w * h);
  maskOf(sprites.body[breath], w, h, 0, shape);
  maskOf(sprites.arm[frame][pose], w, h, dy, shape);
  // Each gap off the figure, 4-connected: those that reach the grid's edge are outside.
  const region = new Int32Array(w * h).fill(-1);
  const pinhole = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (shape[start] || region[start]! >= 0) continue;
    const members = [start];
    region[start] = start;
    let open = false;
    for (let k = 0; k < members.length; k++) {
      const i = members[k]!;
      const [x, y] = [i % w, Math.floor(i / w)];
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) open = true;
      for (const [X, Y] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        const j = Y * w + X;
        if (X >= 0 && Y >= 0 && X < w && Y < h && !shape[j] && region[j]! < 0) {
          region[j] = start;
          members.push(j);
        }
      }
    }
    if (!open && members.length <= PINHOLE) for (const i of members) pinhole[i] = 1;
  }
  const rim = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (shape[i] || pinhole[i]) continue;
      for (let j = -1; j <= 1 && !rim[i]; j++) {
        for (let k = -1; k <= 1 && !rim[i]; k++) {
          const [X, Y] = [x + k, y + j];
          if (X >= 0 && Y >= 0 && X < w && Y < h && (shape[Y * w + X] || pinhole[Y * w + X])) rim[i] = 1;
        }
      }
    }
  }
  const out = { rim: runsPath(rim, w, h, dy), fill: runsPath(pinhole, w, h, dy) };
  rimCache.set(key, out);
  return out;
}

function SilhouetteRim({ rim, fill }: Rim) {
  return (
    <>
      <path className="pfig-rim" d={rim} fill={SILHOUETTE.rim} />
      {fill ? <path d={fill} fill={SILHOUETTE.fill} /> : null}
    </>
  );
}

export type PixelFighterProps = Readonly<{
  entry: RosterEntry;
  pose?: HandPose;
  state?: ArmState;
  /** Which side of the screen. The right-hand fighter is mirrored to face left. */
  side?: 'left' | 'right';
  /** Draw in solid black with a rim, as for locked fighters. A silhouette never announces its name. */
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
  const fill = silhouette ? () => SILHOUETTE.fill : (c: number) => sprites.palette[c] as string;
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
                {silhouette ? <SilhouetteRim {...silhouetteRim(entry.fighter.id, sprites, pose, frame, breath)} /> : null}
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
