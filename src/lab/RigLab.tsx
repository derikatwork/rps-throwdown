// Test bench: the rig, the shared hand poses and the arm states, on Rei and Nok, at
// several sizes. Shows the 16-bit sprites the game draws, or the vector source they are
// generated from (npm run pixelate).
import { useEffect, useRef, useState } from 'react';
import { entryById } from '../fighters';
import { ARM_STATES, FighterRig, PUMP_TOTAL_MS, poseForMove, type ArmState } from '../fighters/rig';
import { MOVES, MOVE_NAME, type Move } from '../game/types';
import { PixelFighter } from '../pixel/PixelArt';
import './lab.css';

const MOVE_LABEL = MOVE_NAME;
const POSE_LABEL = { fist: 'fist', palm: 'open palm', fingers: 'two fingers' } as const;
const STATE_LABEL: Readonly<Record<ArmState, string>> = { rest: 'Rest', pump: 'Pump', throw: 'Throw', win: 'Win' };
const SIZES = [48, 96, 160] as const;

type Sides = Readonly<{ left: ArmState; right: ArmState }>;

export function RigLab() {
  const rei = entryById('rei');
  const nok = entryById('nok');
  const [move, setMove] = useState<Move>('strike');
  const [sides, setSides] = useState<Sides>({ left: 'rest', right: 'rest' });
  const [silhouette, setSilhouette] = useState(false);
  const [vector, setVector] = useState(false);
  // Remounts the rigs so pressing Pump again replays the animation from the start.
  const [take, setTake] = useState(0);
  const [running, setRunning] = useState(false);
  // During a round both fighters pump with closed fists; the pick shows on the throw.
  const [hidden, setHidden] = useState(false);
  const timers = useRef<number[]>([]);

  const cancelSequence = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    setRunning(false);
    setHidden(false);
  };
  useEffect(() => cancelSequence, []);

  const setBoth = (state: ArmState) => {
    cancelSequence();
    setSides({ left: state, right: state });
    if (state === 'pump') setTake((n) => n + 1);
  };

  // A round as the arena will play it: pump three fists, reveal on the throw, the winner raises an arm.
  const playSequence = () => {
    cancelSequence();
    setRunning(true);
    setHidden(true);
    setSides({ left: 'pump', right: 'pump' });
    setTake((n) => n + 1);
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    at(PUMP_TOTAL_MS, () => {
      setHidden(false);
      setSides({ left: 'throw', right: 'throw' });
    });
    at(PUMP_TOTAL_MS + 900, () => setSides({ left: 'win', right: 'rest' }));
    at(PUMP_TOTAL_MS + 900, () => setRunning(false));
  };

  const pose = hidden ? 'fist' : poseForMove(move);
  const rig = (side: 'left' | 'right', size?: number) => {
    const entry = side === 'left' ? rei : nok;
    const Fighter = vector ? FighterRig : PixelFighter;
    return (
      <Fighter
        key={`${side}-${size ?? 'main'}-${take}`}
        entry={entry}
        side={side}
        pose={pose}
        state={sides[side]}
        silhouette={silhouette}
      />
    );
  };

  return (
    <main className="lab">
      <header className="lab-head">
        <p className="eyebrow">Rig lab · {vector ? 'vector source' : '16-bit sprites'}</p>
        <h1 className="lab-title">
          Rei <span>vs</span> Nok
        </h1>
      </header>

      <section className="lab-stage" aria-label="Fighters at full size">
        <figure className="lab-fighter">
          <div className="lab-fighter-art">{rig('left')}</div>
          <figcaption>
            <b>{rei.fighter.name}</b> {rei.fighter.art}
          </figcaption>
        </figure>
        <figure className="lab-fighter lab-fighter--right">
          <div className="lab-fighter-art">{rig('right')}</div>
          <figcaption>
            <b>{nok.fighter.name}</b> {nok.fighter.art}
          </figcaption>
        </figure>
      </section>

      <p className="lab-readout" aria-live="polite">
        {hidden ? 'Hands closed until the throw' : `${MOVE_LABEL[move]} (${POSE_LABEL[pose]})`} · Rei{' '}
        {STATE_LABEL[sides.left]} · Nok {STATE_LABEL[sides.right]}
        {silhouette ? ' · silhouette' : ''}
        {vector ? ' · vector source' : ''}
      </p>

      <section className="lab-controls" aria-label="Rig controls">
        <div className="lab-group" role="group" aria-labelledby="lab-hand">
          <span id="lab-hand" className="eyebrow">Hand</span>
          {MOVES.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={move === m} onClick={() => setMove(m)}>
              {MOVE_LABEL[m]}
            </button>
          ))}
        </div>
        <div className="lab-group" role="group" aria-labelledby="lab-arm">
          <span id="lab-arm" className="eyebrow">Arm</span>
          {ARM_STATES.map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              aria-pressed={!running && sides.left === s && sides.right === s}
              onClick={() => setBoth(s)}
            >
              {STATE_LABEL[s]}
            </button>
          ))}
        </div>
        <div className="lab-group">
          <button type="button" className="chip" aria-pressed={silhouette} onClick={() => setSilhouette((v) => !v)}>
            Silhouette
          </button>
          <button type="button" className="chip" aria-pressed={vector} onClick={() => setVector((v) => !v)}>
            Vector source
          </button>
          <button type="button" className="btn lab-play" onClick={playSequence} disabled={running}>
            {running ? 'Playing…' : 'Play a round'}
          </button>
        </div>
      </section>

      <section className="lab-sizes" aria-label="The same fighters at smaller sizes">
        {SIZES.map((h) => (
          <figure key={h} className="lab-size">
            <div className="lab-size-row" style={{ height: h }}>
              {rig('left', h)}
              {rig('right', h)}
            </div>
            <figcaption className="eyebrow">{h}px tall</figcaption>
          </figure>
        ))}
      </section>
    </main>
  );
}
