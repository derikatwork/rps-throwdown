// Test bench: the rig, the shared hand poses and the arm states, on any two fighters, at
// several sizes. Shows the 16-bit sprites the game draws, or the vector source they are
// generated from (npm run pixelate). Either fighter can fire their special at the other,
// from either side. Below: the whole roster in colour and in black, and every fighter on
// every stage where the arena stands them, for the legibility check. The NEW CHALLENGER
// card can be played for any fighter, or for two at once as one match can unlock.
import { useEffect, useRef, useState } from 'react';
import { ROSTER, entryById } from '../fighters';
import { ARM_STATES, FighterRig, PUMP_TOTAL_MS, poseForMove, type ArmState, type RosterEntry } from '../fighters/rig';
import { Finisher } from '../fx/finishers';
import { SPECIAL_TIMING, SpecialFx } from '../fx/specials';
import { MOVES, MOVE_NAME, type Move } from '../game/types';
import { PixelFighter, PixelStage } from '../pixel/PixelArt';
import { NewChallenger } from '../screens/NewChallenger';
import { STAGES } from '../stages';
import './lab.css';

const MOVE_LABEL = MOVE_NAME;
const POSE_LABEL = { fist: 'fist', palm: 'open palm', fingers: 'two fingers' } as const;
const STATE_LABEL: Readonly<Record<ArmState, string>> = { rest: 'Rest', pump: 'Pump', throw: 'Throw', win: 'Win' };
const SIZES = [48, 96, 160] as const;

type Sides = Readonly<{ left: ArmState; right: ArmState }>;
type Side = keyof Sides;

/** One stage with the fighter standing where the arena puts each side. */
function StageTile({ entry, stageId, name }: { entry: RosterEntry; stageId: string; name: string }) {
  return (
    <figure className="lab-tile">
      <div className="lab-tile-art">
        <PixelStage stageId={stageId} />
        <div className="lab-tile-fighter lab-tile-fighter--left">
          <PixelFighter entry={entry} side="left" />
        </div>
        <div className="lab-tile-fighter lab-tile-fighter--right">
          <PixelFighter entry={entry} side="right" />
        </div>
      </div>
      <figcaption>{name}</figcaption>
    </figure>
  );
}

export function RigLab() {
  const [leftId, setLeftId] = useState('rei');
  const [rightId, setRightId] = useState('nok');
  // Whose row(s) the stage grid shows: one fighter, or the whole roster.
  const [gridId, setGridId] = useState<string>('rei');
  const left = entryById(leftId);
  const right = entryById(rightId);
  const [move, setMove] = useState<Move>('strike');
  const [sides, setSides] = useState<Sides>({ left: 'rest', right: 'rest' });
  const [silhouette, setSilhouette] = useState(false);
  const [vector, setVector] = useState(false);
  // Remounts the rigs so pressing Pump again replays the animation from the start.
  const [take, setTake] = useState(0);
  const [running, setRunning] = useState(false);
  // During a round both fighters pump with closed fists; the pick shows on the throw.
  const [hidden, setHidden] = useState(false);
  // A special in flight: which side fired it, and a count so firing again starts it over.
  const [special, setSpecial] = useState<{ from: Side; take: number } | null>(null);
  // A finisher playing, the same way: which side lands it, and a count.
  const [finisher, setFinisher] = useState<{ from: Side; take: number } | null>(null);
  // NEW CHALLENGER cards queued, as a match result would show them, and which is up.
  const [challengers, setChallengers] = useState<{ ids: readonly string[]; at: number } | null>(null);
  const challenger = challengers ? challengers.ids[challengers.at] : undefined;
  const shots = useRef(0);
  const boxes = { left: useRef<HTMLDivElement>(null), right: useRef<HTMLDivElement>(null) };
  const timers = useRef<number[]>([]);
  const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));

  const cancelSequence = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    setRunning(false);
    setHidden(false);
    setSpecial(null);
    setFinisher(null);
  };

  // A side's special, on the arena's beats: both throws out, the hit, the winner's arm up.
  const strike = (from: Side, delay = 0) => {
    const both = (mine: ArmState, theirs: ArmState) => setSides(from === 'left' ? { left: mine, right: theirs } : { left: theirs, right: mine });
    at(delay, () => {
      setHidden(false);
      both('throw', 'throw');
      setSpecial({ from, take: ++shots.current });
    });
    at(delay + SPECIAL_TIMING.contact, () => both('throw', 'rest'));
    at(delay + SPECIAL_TIMING.raise, () => both('win', 'rest'));
  };

  const fire = (from: Side) => {
    cancelSequence();
    strike(from);
  };
  useEffect(() => cancelSequence, []);

  // A side's finisher, as a perfect win ends: both fighters at rest, and it plays out.
  const finish = (from: Side) => {
    cancelSequence();
    setSides({ left: 'rest', right: 'rest' });
    setFinisher({ from, take: ++shots.current });
  };

  const setBoth = (state: ArmState) => {
    cancelSequence();
    setSides({ left: state, right: state });
    if (state === 'pump') setTake((n) => n + 1);
  };

  // A round as the arena plays it: pump three fists, reveal on the throw, and the left
  // side wins: its special flies, lands, and it raises an arm.
  const playSequence = () => {
    cancelSequence();
    setRunning(true);
    setHidden(true);
    setSides({ left: 'pump', right: 'pump' });
    setTake((n) => n + 1);
    at(PUMP_TOTAL_MS, () => {
      setHidden(false);
      setSides({ left: 'throw', right: 'throw' });
    });
    strike('left', PUMP_TOTAL_MS + 900);
    at(PUMP_TOTAL_MS + 900 + SPECIAL_TIMING.end, () => setRunning(false));
  };

  const shooter = special ? (special.from === 'left' ? left : right) : null;
  const target = special ? (special.from === 'left' ? right : left) : null;
  const finishing = finisher ? (finisher.from === 'left' ? left : right) : null;
  const finished = finisher ? (finisher.from === 'left' ? right : left) : null;

  const pose = hidden ? 'fist' : poseForMove(move);
  const rig = (side: 'left' | 'right', size?: number) => {
    const entry = side === 'left' ? left : right;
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
          {left.fighter.shortName} <span>vs</span> {right.fighter.shortName}
        </h1>
      </header>

      {/* While a finisher plays the frame clips it, as the arena's does. */}
      <div className={finisher ? 'lab-frame lab-frame--finisher' : 'lab-frame'}>
        <section className="lab-stage" aria-label="Fighters at full size" data-finisher-camera="">
          <figure className="lab-fighter">
            <div className="lab-fighter-art" ref={boxes.left}>
              {rig('left')}
            </div>
            <figcaption>
              <b>{left.fighter.name}</b> {left.fighter.art}
            </figcaption>
          </figure>
          <figure className="lab-fighter lab-fighter--right">
            <div className="lab-fighter-art" ref={boxes.right}>
              {rig('right')}
            </div>
            <figcaption>
              <b>{right.fighter.name}</b> {right.fighter.art}
            </figcaption>
          </figure>
          {special && shooter && target ? (
            <SpecialFx
              key={`${special.take}-${leftId}-${rightId}`}
              winnerId={shooter.fighter.id}
              loserId={target.fighter.id}
              from={special.from}
              winnerRef={boxes[special.from]}
              loserRef={boxes[special.from === 'left' ? 'right' : 'left']}
              onDone={() => setSpecial(null)}
            />
          ) : null}
        </section>
        {finisher && finishing && finished ? (
          <Finisher
            key={`${finisher.take}-${leftId}-${rightId}`}
            winner={{ id: finishing.fighter.id, box: boxes[finisher.from] }}
            loser={{ id: finished.fighter.id, box: boxes[finisher.from === 'left' ? 'right' : 'left'] }}
            onComplete={() => setFinisher(null)}
          />
        ) : null}
      </div>

      <p className="lab-readout" aria-live="polite">
        {hidden ? 'Hands closed until the throw' : `${MOVE_LABEL[move]} (${POSE_LABEL[pose]})`} · {left.fighter.shortName}{' '}
        {STATE_LABEL[sides.left]} · {right.fighter.shortName} {STATE_LABEL[sides.right]}
        {silhouette ? ' · silhouette' : ''}
        {vector ? ' · vector source' : ''}
        {shooter && target ? ` · ${shooter.fighter.special.label}: ${shooter.fighter.shortName} at ${target.fighter.shortName}` : ''}
        {finishing && finished ? ` · ${finishing.fighter.finisher.label}: ${finishing.fighter.shortName} finishes ${finished.fighter.shortName} (any key or tap skips)` : ''}
      </p>

      <section className="lab-controls" aria-label="Rig controls">
        {(
          [
            ['Left', leftId, setLeftId],
            ['Right', rightId, setRightId],
          ] as const
        ).map(([label, current, set]) => (
          <div key={label} className="lab-group" role="group" aria-labelledby={`lab-${label}`}>
            <span id={`lab-${label}`} className="eyebrow">
              {label} fighter
            </span>
            {ROSTER.map((e) => (
              <button key={e.fighter.id} type="button" className="chip chip--small" aria-pressed={current === e.fighter.id} onClick={() => set(e.fighter.id)}>
                {e.fighter.shortName}
              </button>
            ))}
          </div>
        ))}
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
        <div className="lab-group" role="group" aria-labelledby="lab-special">
          <span id="lab-special" className="eyebrow">Special</span>
          <button type="button" className="chip" onClick={() => fire('left')}>
            {left.fighter.special.label} from the left
          </button>
          <button type="button" className="chip" onClick={() => fire('right')}>
            {right.fighter.special.label} from the right
          </button>
        </div>
        <div className="lab-group" role="group" aria-labelledby="lab-finisher">
          <span id="lab-finisher" className="eyebrow">Finisher</span>
          <button type="button" className="chip" onClick={() => finish('left')}>
            {left.fighter.finisher.label} from the left
          </button>
          <button type="button" className="chip" onClick={() => finish('right')}>
            {right.fighter.finisher.label} from the right
          </button>
        </div>
        <div className="lab-group" role="group" aria-labelledby="lab-challenger">
          <span id="lab-challenger" className="eyebrow">New challenger</span>
          {ROSTER.map((e) => (
            <button key={e.fighter.id} type="button" className="chip chip--small" onClick={() => setChallengers({ ids: [e.fighter.id], at: 0 })}>
              {e.fighter.shortName}
            </button>
          ))}
          <button type="button" className="chip chip--small" onClick={() => setChallengers({ ids: [leftId, rightId], at: 0 })}>
            {left.fighter.shortName} + {right.fighter.shortName}
          </button>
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

      <section className="lab-roster" aria-labelledby="lab-roster-title">
        <h2 id="lab-roster-title" className="eyebrow">
          The roster, in colour and in black
        </h2>
        {[false, true].map((black) => (
          <div key={String(black)} className="lab-roster-row">
            {ROSTER.map((e) => (
              <figure key={e.fighter.id} className="lab-roster-fighter">
                <div className="lab-roster-art">
                  <PixelFighter entry={e} silhouette={black} />
                </div>
                <figcaption>{e.fighter.shortName}</figcaption>
              </figure>
            ))}
          </div>
        ))}
      </section>

      <section className="lab-grid" aria-labelledby="lab-grid-title">
        <h2 id="lab-grid-title" className="eyebrow">
          On every stage, where the arena stands each side
        </h2>
        <div className="lab-group" role="group" aria-label="Whose row">
          {ROSTER.map((e) => (
            <button key={e.fighter.id} type="button" className="chip chip--small" aria-pressed={gridId === e.fighter.id} onClick={() => setGridId(e.fighter.id)}>
              {e.fighter.shortName}
            </button>
          ))}
          <button type="button" className="chip chip--small" aria-pressed={gridId === 'all'} onClick={() => setGridId('all')}>
            All
          </button>
        </div>
        <div className="lab-grid-rows">
          {ROSTER.filter((e) => gridId === 'all' || e.fighter.id === gridId).map((e) => (
            <div key={e.fighter.id} className="lab-grid-row" data-fighter={e.fighter.id}>
              {STAGES.map((st) => (
                <StageTile key={st.id} entry={e} stageId={st.id} name={`${e.fighter.shortName} · ${st.name}`} />
              ))}
            </div>
          ))}
        </div>
      </section>
      {challenger ? (
        <NewChallenger
          key={`${challenger}-${challengers!.at}`}
          entry={entryById(challenger)}
          count={{ at: challengers!.at + 1, of: challengers!.ids.length }}
          onContinue={() => setChallengers((c) => (c && c.at + 1 < c.ids.length ? { ...c, at: c.at + 1 } : null))}
        />
      ) : null}
    </main>
  );
}
