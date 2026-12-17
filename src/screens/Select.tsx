// Fighter select: all eight fighters on their home stages. A signed-in player can pick
// the fighters they have unlocked; a guest can pick the three starters. Everyone else is
// a black silhouette on their stage, name hidden. Milestone 8 prints each locked
// fighter's unlock condition and the player's progress under it.
import { ROSTER } from '../fighters';
import { PixelFighter } from '../pixel/PixelArt';
import { StageBox } from './StageBox';
import { useFocusHeading } from './useFocusHeading';

type Props = Readonly<{
  onPick: (fighterId: string) => void;
  onBack: () => void;
  /** The fighters this player may pick. Every fighter when absent (a build without accounts). */
  available?: readonly string[];
  /** Under each locked fighter, such as "Sign up to earn". */
  lockedHint?: string;
  /** A line under the title: who is playing and whether it counts. */
  note?: string;
}>;

export function Select({ onPick, onBack, available, lockedHint, note }: Props) {
  const heading = useFocusHeading<HTMLHeadingElement>();
  return (
    <main className="screen select">
      <header className="screen-head">
        <p className="eyebrow">Choose your fighter</p>
        <h1 className="screen-title" ref={heading} tabIndex={-1}>
          Select
        </h1>
        {note ? <p className="select-note">{note}</p> : null}
      </header>
      <ul className="select-grid">
        {ROSTER.map((entry) => {
          const open = !available || available.includes(entry.fighter.id);
          if (!open) {
            return (
              <li key={entry.fighter.id}>
                <div className="fighter-card fighter-card--locked" data-fighter={entry.fighter.id}>
                  <StageBox entry={entry} className="fighter-card-stage">
                    <PixelFighter entry={entry} silhouette label="Locked" />
                  </StageBox>
                  <span className="fighter-card-text">
                    <b>Locked</b>
                    {lockedHint ? <span>{lockedHint}</span> : null}
                  </span>
                </div>
              </li>
            );
          }
          return (
            <li key={entry.fighter.id}>
              <button type="button" className="fighter-card" data-fighter={entry.fighter.id} onClick={() => onPick(entry.fighter.id)}>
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
          );
        })}
      </ul>
      <button type="button" className="btn btn--ghost" onClick={onBack}>
        Back
      </button>
    </main>
  );
}
