// A sprite sheet for the README: each fighter ready, throwing each hand, and winning.
import { createRoot } from 'react-dom/client';
import '@fontsource/press-start-2p/latin-400.css';
import '../../src/styles/tokens.css';
import '../../src/styles/arcade.css';
import { ROSTER } from '../../src/fighters';
import type { ArmState, HandPose } from '../../src/fighters/rig';
import { PixelFighter } from '../../src/pixel/PixelArt';
import './sheet.css';

const FRAMES: ReadonlyArray<readonly [label: string, state: ArmState, pose: HandPose]> = [
  ['Ready', 'rest', 'fist'],
  ['Rock', 'throw', 'fist'],
  ['Paper', 'throw', 'palm'],
  ['Scissors', 'throw', 'fingers'],
  ['Win', 'win', 'fist'],
];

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

createRoot(document.getElementById('root') as HTMLElement).render(<Sheet />);
document.documentElement.dataset.ready = 'true';
