// Sheets for the README: each fighter ready, throwing each hand, and winning; the
// roster lined up in colour and in solid black, as locked fighters appear; the eight
// stages; the eight specials, each in flight and landing; and the eight finishers.
import { createRoot } from 'react-dom/client';
import '@fontsource/press-start-2p/latin-400.css';
import '../../src/styles/tokens.css';
import '../../src/styles/arcade.css';
import { ROSTER } from '../../src/fighters';
import type { ArmState, HandPose } from '../../src/fighters/rig';
import { FINISHER_TIMING, finisherScript } from '../../src/fx/finisherReels';
import { PixelCanvas } from '../../src/fx/pixels';
import type { FxMove } from '../../src/fx/reel';
import { SPECIAL_TIMING, specialScript } from '../../src/fx/specials';
import { PixelFighter, PixelStage, StageLayer, spritesFor } from '../../src/pixel/PixelArt';
import { imagePaths, type ArmFrame } from '../../src/pixel/format';
import { STAGES } from '../../src/stages';
import './sheet.css';

const FRAMES: ReadonlyArray<readonly [label: string, state: ArmState, pose: HandPose]> = [
  ['Ready', 'rest', 'fist'],
  ['Rock', 'throw', 'fist'],
  ['Paper', 'throw', 'palm'],
  ['Scissors', 'throw', 'fingers'],
  ['Win', 'win', 'fist'],
];

function Sheets() {
  return (
    <>
      <Sheet />
      <Lineup />
      <Stages />
      <Specials />
      <Finishers />
    </>
  );
}

/** Every stage at its own resolution, 320×180, with whose home it is. */
function Stages() {
  return (
    <main className="stages">
      {STAGES.map((stage) => (
        <figure key={stage.id}>
          <div className="stages-art">
            <PixelStage stageId={stage.id} />
          </div>
          <figcaption>
            {stage.name} <span>{ROSTER.find((e) => e.fighter.id === stage.fighterId)?.fighter.shortName}</span>
          </figcaption>
        </figure>
      ))}
    </main>
  );
}

/** A sprite at (x, y) in stage pixels, mirrored to face left if `mirror`. */
function SpriteAt({ id, x, y, state, pose, mirror = false }: { id: string; x: number; y: number; state: 'throw' | 'rest'; pose: HandPose; mirror?: boolean }) {
  const s = spritesFor(id);
  const frame = state === 'throw' ? s.arm.throw[pose] : s.arm.rest[pose];
  return (
    <g transform={mirror ? `translate(${x + s.w} ${y}) scale(-1 1)` : `translate(${x} ${y})`}>
      {[s.body[0], frame].map((img, i) => (
        <g key={i}>
          {[...imagePaths(img)].map(([c, d]) => (
            <path key={c} d={d} fill={s.palette[c]} />
          ))}
        </g>
      ))}
    </g>
  );
}

/**
 * One moment of a special, on the winner's home stage, where the arena stands the two
 * fighters on a 16:9 screen: 10 sprite pixels apart, one sprite pixel to a stage pixel.
 */
function SpecialMoment({ index, t }: { index: number; t: number }) {
  const winner = ROSTER[index]!.fighter;
  const loser = ROSTER[(index + 1) % ROSTER.length]!.fighter;
  const script = specialScript(winner.id, loser.id, 10);
  const shown = new PixelCanvas();
  for (const f of script.frames) if (f.at <= t && t < f.at + f.dur) shown.draw(f.canvas);
  const offset = (moves: typeof script.loserMoves) => moves.filter((m) => m.at <= t).at(-1) ?? { x: 0, y: 0 };
  const w = offset(script.winnerMoves);
  const l = offset(script.loserMoves);
  const hit = t >= SPECIAL_TIMING.contact;
  return (
    <svg viewBox="85 38 150 122" width={300} height={244} shapeRendering="crispEdges" aria-hidden="true">
      <StageLayer stageId={winner.stageId} />
      <SpriteAt id={winner.id} x={93 + w.x} y={68 + w.y} state="throw" pose="palm" />
      <SpriteAt id={loser.id} x={165 + l.x} y={68 + l.y} state={hit ? 'rest' : 'throw'} pose="fist" mirror />
      <g transform="translate(93 68)">
        {shown.paths().map(([c, d]) => (
          <path key={c} d={d} fill={script.palette[c]} />
        ))}
      </g>
    </svg>
  );
}

/** Every special, in flight and just after it lands. */
function Specials() {
  return (
    <main className="specials">
      {ROSTER.map((entry, i) => (
        <figure key={entry.fighter.id}>
          <div className="specials-pair">
            <SpecialMoment index={i} t={200} />
            <SpecialMoment index={i} t={SPECIAL_TIMING.contact + 40} />
          </div>
          <figcaption>
            {entry.fighter.special.label} <span>{entry.fighter.shortName}</span>
          </figcaption>
        </figure>
      ))}
    </main>
  );
}

/** When each finisher's main blow lands, in ms into the attack (as in src/fx/finishers.test.tsx). */
const CONTACT: Readonly<Record<string, number>> = { rei: 1120, nok: 1260, jiwoo: 1300, ana: 1000, meilin: 1300, dmitri: 980, tetsuya: 680, ravi: 1160 };

/**
 * A sprite in a finisher, at (x, y) in stage pixels: moved, turned about its middle and
 * squashed onto its feet the way the arena does it, and mirrored to face left if `mirror`.
 */
function FinisherSprite({ id, x, y, arm, move, mirror = false }: { id: string; x: number; y: number; arm: ArmFrame; move: FxMove; mirror?: boolean }) {
  if (move.hidden) return null;
  const s = spritesFor(id);
  const turn = move.rot ? ` rotate(${move.rot} ${s.w / 2} ${s.h / 2})` : '';
  const squash = move.sy !== undefined ? ` translate(0 ${s.h - 5}) scale(1 ${move.sy}) translate(0 ${5 - s.h})` : '';
  const face = mirror ? ` translate(${s.w} 0) scale(-1 1)` : '';
  return (
    <g transform={`translate(${x} ${y})${turn}${squash}${face}`}>
      {[s.body[0], s.arm[arm].fist].map((img, i) => (
        <g key={i}>
          {[...imagePaths(img)].map(([c, d]) => (
            <path key={c} d={d} fill={s.palette[c]} />
          ))}
        </g>
      ))}
    </g>
  );
}

/**
 * One moment of a finisher on the winner's home stage, frozen and greyed as it is in the
 * arena, with the fighters 10 sprite pixels apart. The camera push is left out, so the
 * whole move fits.
 */
function FinisherMoment({ index, t }: { index: number; t: number }) {
  const winner = ROSTER[index]!.fighter;
  const loser = ROSTER[(index + 1) % ROSTER.length]!.fighter;
  const script = finisherScript(winner.id, loser.id, 10);
  const shown = new PixelCanvas();
  for (const f of script.frames) if (f.at <= t && t < f.at + f.dur) shown.draw(f.canvas);
  const now = <X extends { at: number }>(xs: readonly X[]) => xs.filter((m) => m.at <= t).at(-1) ?? xs[0]!;
  const w = now(script.winnerMoves);
  const l = now(script.loserMoves);
  return (
    <svg viewBox="61 14 204 150" width={408} height={300} shapeRendering="crispEdges" aria-hidden="true">
      <g style={{ filter: 'grayscale(0.85) brightness(0.8)' }}>
        <StageLayer stageId={winner.stageId} />
      </g>
      <FinisherSprite id={winner.id} x={93 + w.x} y={68 + w.y} arm={now(script.arms).arm} move={w} />
      <FinisherSprite id={loser.id} x={165 + l.x} y={68 + l.y} arm="rest" move={l} mirror />
      <g transform="translate(93 68)">
        {shown.paths().map(([c, d]) => (
          <path key={c} d={d} fill={script.palette[c]} />
        ))}
      </g>
    </svg>
  );
}

/** Every finisher, winding up and as its main blow lands. */
function Finishers() {
  return (
    <main className="finishers">
      {ROSTER.map((entry, i) => {
        const hit = FINISHER_TIMING.attack + CONTACT[entry.fighter.id]!;
        return (
          <figure key={entry.fighter.id}>
            <div className="specials-pair">
              <FinisherMoment index={i} t={FINISHER_TIMING.attack + Math.round(CONTACT[entry.fighter.id]! * 0.55)} />
              <FinisherMoment index={i} t={hit + 20} />
            </div>
            <figcaption>
              {entry.fighter.finisher.label} <span>{entry.fighter.shortName}</span>
            </figcaption>
          </figure>
        );
      })}
    </main>
  );
}

function Lineup() {
  return (
    <main className="lineup">
      {[false, true].map((silhouette) => (
        <ul key={String(silhouette)} aria-label={silhouette ? 'In black' : 'In colour'}>
          {ROSTER.map((entry) => (
            <li key={entry.fighter.id}>
              <div className="sheet-sprite">
                <PixelFighter entry={entry} silhouette={silhouette} />
              </div>
              {!silhouette && <p>{entry.fighter.shortName}</p>}
            </li>
          ))}
        </ul>
      ))}
    </main>
  );
}

function Sheet() {
  return (
    <main className="sheet">
      {ROSTER.map((entry) => (
        <section key={entry.fighter.id} className="sheet-row" aria-label={entry.fighter.name}>
          <h2>
            {entry.fighter.name} <span>{entry.fighter.art}</span>
          </h2>
          <ul>
            {FRAMES.map(([label, state, pose]) => (
              <li key={label}>
                <div className="sheet-sprite">
                  <PixelFighter entry={entry} state={state} pose={pose} />
                </div>
                <p>{label}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<Sheets />);
document.documentElement.dataset.ready = 'true';
