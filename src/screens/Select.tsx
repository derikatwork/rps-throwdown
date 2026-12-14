// Fighter select: all eight fighters on their home stages. Until accounts arrive
// (milestones 7 and 8), every fighter is open; then locked ones become silhouettes with
// their unlock condition.
import { ROSTER } from '../fighters';
import { PixelFighter } from '../pixel/PixelArt';
import { StageBox } from './StageBox';
import { useFocusHeading } from './useFocusHeading';

export function Select({ onPick, onBack }: { onPick: (fighterId: string) => void; onBack: () => void }) {
  const heading = useFocusHeading<HTMLHeadingElement>();
  return (
    <main className="screen select">
      <header className="screen-head">
        <p className="eyebrow">Choose your fighter</p>
        <h1 className="screen-title" ref={heading} tabIndex={-1}>
          Select
        </h1>
      </header>
      <ul className="select-grid">
        {ROSTER.map((entry) => (
          <li key={entry.fighter.id}>
            <button type="button" className="fighter-card" onClick={() => onPick(entry.fighter.id)}>
              <StageBox entry={entry} className="fighter-card-stage">
                <PixelFighter entry={entry} />
              </StageBox>
              <span className="fighter-card-text">
                <b>{entry.fighter.name}</b>
                <span>{entry.fighter.art}</span>
                <span className="fighter-card-special">Special: {entry.fighter.special.label}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn--ghost" onClick={onBack}>
        Back
      </button>
    </main>
  );
}
