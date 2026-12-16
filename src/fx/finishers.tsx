// Finishers (SPEC, Finishers): on a perfect win, about 4.5 s of the winner's finishing
// move. Time freezes (the stage stops and greys, a vignette closes in), PERFECT slams on
// and shrinks away, the camera pushes in on the fighters, the fighter's own finisher
// plays (src/fx/finisherReels.ts), the screen flashes white, the loser drops out of
// frame, and the winner holds a victory pose while the finisher's name prints across
// the screen. Any key or tap skips to the end. With reduced motion a short version plays
// instead: no push, no shake, no flash, a still picture, over in 1.3 s.
//
// Every beat is a Web Animations API animation with an explicit time, all started
// together at mount, so the sequence cannot drift or be left half done: unmounting it
// cancels every one and puts the fighters, the stage and the camera back as they were.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { entryById } from '../fighters';
import { ARM_FRAMES } from '../pixel/format';
import { FINISHER_SHORT, FINISHER_TIMING, finisherScript, type FinisherScript } from './finisherReels';
import type { Pt } from './pixels';
import { moveKeyframes, placeFx, prefersReducedMotion, type FxPlacement, type Rect } from './reel';
import './fx.css';

export { ATTACK, FINISHER_REELS, FINISHER_SHORT, FINISHER_TIMING, finisherScript, type ArmBeat, type FinisherReel, type FinisherScript, type ShakeStep } from './finisherReels';

/** A fighter in a finisher: who they are, and the box their sprite is drawn in. */
export type FinisherFighter = Readonly<{ id: string; box: RefObject<HTMLElement | null> }>;

export type FinisherProps = Readonly<{
  winner: FinisherFighter;
  loser: FinisherFighter;
  /** Called once, when the sequence is over or skipped. */
  onComplete: () => void;
}>;

/** The camera push (SPEC: scale to 1.35), unless the two fighters would not both fit. */
export const PUSH = 1.35;

/* ---------------------------------------------------------------- camera */

export type CameraPush = Readonly<{
  scale: number;
  /** The point it scales about, in the camera's own CSS pixels: just above the fighters' feet. */
  origin: Pt;
  /** How far across it moves, to bring the fighters to the middle of the frame. */
  shift: number;
}>;

export const NO_PUSH: CameraPush = Object.freeze({ scale: 1, origin: Object.freeze({ x: 0, y: 0 }), shift: 0 });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The push in on the two fighters, from the boxes of the visible frame, the camera (the
 * element that is scaled) and what the two fighters paint (paintedRect), all in CSS
 * pixels. It scales about a point just above the fighters' feet, so the floor stays
 * where it is and they grow upward, and never so far that either fighter leaves the
 * frame (a phone held upright is narrow). It moves across to centre them, but never far
 * enough to uncover an edge.
 */
export function cameraPush(frame: Rect, camera: Rect, a: Rect, b: Rect, most = PUSH): CameraPush {
  const left = Math.min(a.left, b.left);
  const right = Math.max(a.right, b.right);
  const top = Math.min(a.top, b.top);
  const bottom = Math.max(a.top + a.height, b.top + b.height);
  const scale = clamp((0.96 * (frame.right - frame.left)) / Math.max(1, right - left), 1, most);
  const origin = { x: (left + right) / 2 - camera.left, y: top + 0.8 * (bottom - top) - camera.top };
  const want = (frame.left + frame.right) / 2 - camera.left - origin.x;
  const shift = clamp(want, -(scale - 1) * (camera.right - camera.left - origin.x), (scale - 1) * origin.x);
  return { scale, origin, shift };
}

/**
 * The part of a fighter's box their sprite can paint, in any arm frame: the box less the
 * empty space round the figure, which a push may crop. The box itself, for anything else.
 */
export function paintedRect(box: Element): Rect {
  const parts = [...box.querySelectorAll('.pfig-body, .pfig-arm')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
  if (parts.length === 0) return box.getBoundingClientRect();
  const top = Math.min(...parts.map((r) => r.top));
  return {
    left: Math.min(...parts.map((r) => r.left)),
    right: Math.max(...parts.map((r) => r.right)),
    top,
    height: Math.max(...parts.map((r) => r.bottom)) - top,
  };
}

/**
 * How far the loser must drop, in sprite pixels (k CSS pixels each), for the top of
 * their box to be below the bottom of the frame once the camera has pushed in.
 */
export function dropDistance(frame: Rect, camera: Rect, loser: Rect, k: number, push: CameraPush): number {
  const bottom = frame.top + frame.height - camera.top;
  const top = loser.top - camera.top;
  const needed = ((bottom - push.origin.y) / push.scale + push.origin.y - top) / k;
  return Math.ceil(Math.max(0, needed)) + 4;
}

/* ------------------------------------------------------------- component */

type Staged = FxPlacement &
  Readonly<{
    from: 'left' | 'right';
    reduced: boolean;
    camera: HTMLElement | null;
    push: CameraPush;
    dropBy: number;
  }>;

/** A list of (time, properties) stops as keyframes over `end` ms, each held until the next. */
function stops(list: ReadonlyArray<readonly [number, Keyframe]>, end: number): Keyframe[] {
  return list.map(([at, k]) => ({ ...k, offset: Math.min(1, at / end), easing: 'steps(1, end)' }));
}

/** Keys that are never a request to skip: a modifier pressed on its own. */
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'Fn']);

/**
 * The whole finisher sequence for the fighter `finisher`. Put it in the frame that
 * clips the fight, over everything else: it covers that frame. If the two fighters'
 * boxes sit in an element marked `data-finisher-camera`, that element is the camera:
 * it is pushed in, and the finisher's pixels are drawn inside it so they move with it.
 * An element marked `data-finisher-stage` inside it greys out as time freezes.
 */
export function FinisherSequence({ finisher, winner, loser, onComplete }: FinisherProps & Readonly<{ finisher: string }>) {
  const rootRef = useRef<HTMLDivElement>(null);
  const reelRef = useRef<SVGSVGElement>(null);
  const [staged, setStaged] = useState<Staged | null>(null);
  const skip = useRef<() => void>(() => {});
  const complete = useRef(onComplete);
  useLayoutEffect(() => {
    complete.current = onComplete;
  });
  const label = entryById(finisher).fighter.finisher.label;

  // Measure once, at the start, before anything has moved.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const w = winner.box.current;
    const l = loser.box.current;
    if (!root || !w || !l) return;
    const camera = w.closest<HTMLElement>('[data-finisher-camera]');
    const frame = root.getBoundingClientRect();
    const cam = camera?.getBoundingClientRect() ?? frame;
    const wr = w.getBoundingClientRect();
    const lr = l.getBoundingClientRect();
    const from = wr.left + wr.right <= lr.left + lr.right ? 'left' : 'right';
    const p = placeFx(from, cam, wr, lr);
    if (!p) return;
    const reduced = prefersReducedMotion();
    const push = reduced || !camera ? NO_PUSH : cameraPush(frame, cam, paintedRect(w), paintedRect(l));
    setStaged({ ...p, from, reduced, camera, push, dropBy: dropDistance(frame, cam, lr, p.k, push) });
  }, [winner.box, loser.box]);

  const script = useMemo<FinisherScript | null>(
    () => (staged ? finisherScript(finisher, loser.id, staged.gap, { reduced: staged.reduced, dropBy: staged.dropBy }) : null),
    [staged, finisher, loser.id],
  );
  const drawn = useMemo(() => script?.frames.map((f) => f.canvas.paths()) ?? [], [script]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !staged || !script) return;
    let live = true;
    let done = false;
    const finish = () => {
      if (!live || done) return;
      done = true;
      complete.current();
    };
    if (typeof root.animate !== 'function') {
      finish();
      return;
    }
    const T = FINISHER_TIMING;
    const { end } = script;
    const short = staged.reduced;
    const anims: Animation[] = [];
    const play = (el: Element | null | undefined, list: ReadonlyArray<readonly [number, Keyframe]>) => {
      if (el) anims.push(el.animate(stops(list, end), { duration: end, fill: 'forwards' }));
    };
    const part = (name: string) => root.querySelector(`.fx-finisher-${name}`);
    const camera = staged.camera;

    // The freeze: the stage stops moving and greys out; the fighters stop breathing.
    camera?.classList.add('stage--paused', 'fx-frozen');
    const grey = (n: number) => ({ filter: `grayscale(${0.85 * n}) brightness(${1 - 0.2 * n})` });
    play(camera?.querySelector('[data-finisher-stage]'), short ? [[0, grey(1)]] : [0, 1, 2, 3].map((i) => [(T.freeze * i) / 3, grey(i / 3)] as const));
    play(part('vignette'), short ? [[0, { transform: 'none' }]] : [1.6, 1.4, 1.25, 1.1, 1].map((s, i) => [(T.vignette * i) / 4, { transform: `scale(${s})` }] as const));

    // PERFECT slams on, holds, and shrinks away (still, in the short version).
    const hidden = { visibility: 'hidden' } as const;
    play(
      part('perfect'),
      short
        ? [
            [0, { visibility: 'visible', transform: 'none' }],
            [FINISHER_SHORT.out, hidden],
          ]
        : [
            [0, hidden],
            ...[1.5, 1.3, 1.15, 1].map((s, i) => [T.slam + 67 * i, { visibility: 'visible', transform: `scale(${s})` }] as const),
            ...[0.75, 0.5, 0.25].map((s, i) => [T.shrink + 100 * i, { visibility: 'visible', transform: `scale(${s})` }] as const),
            [T.gone, hidden],
          ],
    );

    // The camera pushes in, in four steps, and (Tetsuya) shakes.
    if (camera && !short && staged.push.scale > 1) {
      const { scale, origin, shift } = staged.push;
      const at = (f: number): Keyframe => ({
        transform: f === 0 ? 'none' : `translate(${shift * f}px, 0) scale(${1 + (scale - 1) * f})`,
        transformOrigin: `${origin.x}px ${origin.y}px`,
      });
      play(camera, [[0, at(0)], ...[1, 2, 3, 4].map((i) => [T.shrink + ((T.pushed - T.shrink) * i) / 4, at(i / 4)] as const)]);
    }
    if (camera && !short && script.shake.length > 0) {
      const { k, dir } = staged;
      play(camera, [[0, { translate: '0px 0px' }], ...script.shake.map((s) => [s.at, { translate: `${dir * s.x * k}px ${s.y * k}px` }] as const)]);
    }

    // The finisher's own frames, and the steps the fighters take.
    reelRef.current?.querySelectorAll<SVGGElement>('.fx-frame').forEach((g, i) => {
      const f = script.frames[i];
      if (f) anims.push(g.animate([{ visibility: 'visible' }, { visibility: 'visible' }], { delay: f.at, duration: f.dur }));
    });
    const move = (box: HTMLElement | null, moves: FinisherScript['winnerMoves']) => {
      if (box && moves.length > 1) anims.push(box.animate(moveKeyframes(moves, staged), { duration: end, fill: 'forwards' }));
    };
    move(winner.box.current, script.winnerMoves);
    move(loser.box.current, script.loserMoves);
    const winnerFigure = winner.box.current;
    for (const frame of ARM_FRAMES) {
      play(
        winnerFigure?.querySelector(`.pfig-arm[data-frame='${frame}']`),
        script.arms.map((b) => [b.at, { visibility: b.arm === frame ? 'visible' : 'hidden' }] as const),
      );
    }

    // The white flash, then the name, a letter at a time.
    if (!short) {
      play(part('flash'), [
        [0, { opacity: 0 }],
        ...[0.9, 0.6, 0.3].map((o, i) => [T.flash + 80 * i, { opacity: o }] as const),
        [T.flash + 240, { opacity: 0 }],
      ]);
    }
    play(part('name'), [
      [0, hidden],
      [short ? FINISHER_SHORT.out : T.pose, { visibility: 'visible' }],
    ]);
    root.querySelectorAll('.fx-finisher-letter').forEach((el, i) => {
      play(el, [
        [0, hidden],
        [short ? FINISHER_SHORT.out : T.name + T.letter * i, { visibility: 'visible' }],
      ]);
    });

    // Over at the end, or as soon as the player presses a key or taps. A click, not a
    // pointerdown: the screen that follows must not take the rest of the tap as a click.
    const master = root.animate([{ opacity: 1 }, { opacity: 1 }], { duration: end });
    anims.push(master);
    master.finished.then(finish, () => {});
    const safety = window.setTimeout(finish, end + 1500);
    skip.current = finish;
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !MODIFIERS.has(e.key)) finish();
    };
    // Listen once the sequence is running, a frame from now: the click that started a
    // finisher (in the rig lab) is still on its way up to the window when this runs.
    master.ready.then(
      () => {
        if (!live) return;
        window.addEventListener('keydown', onKey);
        window.addEventListener('click', finish);
      },
      () => {},
    );
    return () => {
      live = false;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', finish);
      window.clearTimeout(safety);
      anims.forEach((a) => a.cancel());
      camera?.classList.remove('stage--paused', 'fx-frozen');
    };
  }, [staged, script, winner.box, loser.box]);

  const reel =
    staged && script ? (
      <svg
        ref={reelRef}
        className="fx-finisher-reel"
        data-finisher-reel={finisher}
        shapeRendering="crispEdges"
        aria-hidden="true"
        focusable="false"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g transform={`translate(${staged.x} ${staged.y}) scale(${staged.dir * staged.k} ${staged.k})`}>
          {drawn.map((paths, i) => (
            <g key={i} className="fx-frame" data-at={script.frames[i]!.at} data-dur={script.frames[i]!.dur}>
              {paths.map(([c, d]) => (
                <path key={c} d={d} fill={script.palette[c]} />
              ))}
            </g>
          ))}
        </g>
      </svg>
    ) : null;

  return (
    <div
      ref={rootRef}
      className="fx-finisher"
      data-finisher={finisher}
      {...(staged ? { 'data-from': staged.from, 'data-push': staged.push.scale.toFixed(2) } : {})}
      {...(staged?.reduced ? { 'data-short': 'true' } : {})}
    >
      <div className="fx-finisher-vignette" aria-hidden="true" />
      <p className="fx-finisher-perfect" aria-hidden="true">
        Perfect
      </p>
      <div className="fx-finisher-flash" aria-hidden="true" />
      <p className="fx-finisher-name" aria-hidden="true">
        {[...label].map((ch, i) => (
          <span key={i} className="fx-finisher-letter">
            {ch}
          </span>
        ))}
      </p>
      <button type="button" className="fx-finisher-skip" onClick={() => skip.current()}>
        Skip<span className="sr-only"> the finisher</span>
      </button>
      {reel && staged?.camera ? createPortal(reel, staged.camera) : reel}
    </div>
  );
}

/* --------------------------------------------------- one per fighter (SPEC) */

/** Rei: Thousand Fists. */
export const ThousandFists = (props: FinisherProps) => <FinisherSequence finisher="rei" {...props} />;
/** Nok: Ruin of the Ram. */
export const RuinOfTheRam = (props: FinisherProps) => <FinisherSequence finisher="nok" {...props} />;
/** Ana: Wheel of the Moon. */
export const WheelOfTheMoon = (props: FinisherProps) => <FinisherSequence finisher="ana" {...props} />;
/** Ji-woo: Storm of Nine. */
export const StormOfNine = (props: FinisherProps) => <FinisherSequence finisher="jiwoo" {...props} />;
/** Mei Lin: Centerline Collapse. */
export const CenterlineCollapse = (props: FinisherProps) => <FinisherSequence finisher="meilin" {...props} />;
/** Dmitri: Mountain Falls. */
export const MountainFalls = (props: FinisherProps) => <FinisherSequence finisher="dmitri" {...props} />;
/** Tetsuya: Immovable. */
export const Immovable = (props: FinisherProps) => <FinisherSequence finisher="tetsuya" {...props} />;
/** Ravi: Coil of the Serpent. */
export const CoilOfTheSerpent = (props: FinisherProps) => <FinisherSequence finisher="ravi" {...props} />;

/** Each fighter's finisher component, by fighter id. */
export const FINISHERS: Readonly<Record<string, ComponentType<FinisherProps>>> = Object.freeze({
  rei: ThousandFists,
  nok: RuinOfTheRam,
  ana: WheelOfTheMoon,
  jiwoo: StormOfNine,
  meilin: CenterlineCollapse,
  dmitri: MountainFalls,
  tetsuya: Immovable,
  ravi: CoilOfTheSerpent,
});

/** The winner's own finisher. */
export function Finisher(props: FinisherProps) {
  const Component = FINISHERS[props.winner.id];
  if (!Component) throw new Error(`No finisher for fighter "${props.winner.id}"`);
  return <Component {...props} />;
}
