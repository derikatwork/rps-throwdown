// Sheets for the README: each fighter ready, throwing each hand, and winning; the
// roster lined up in colour and in solid black, as locked fighters appear; and the
// eight stages.
import { createRoot } from 'react-dom/client';
import '@fontsource/press-start-2p/latin-400.css';
import '../../src/styles/tokens.css';
import '../../src/styles/arcade.css';
import { ROSTER } from '../../src/fighters';
import type { ArmState, HandPose } from '../../src/fighters/rig';
import { PixelFighter, PixelStage } from '../../src/pixel/PixelArt';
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
