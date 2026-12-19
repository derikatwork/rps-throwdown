// Fighter select: all eight fighters on their home stages. A signed-in player can pick
// the fighters they have unlocked; a guest can pick the three starters. Everyone else is
// a black silhouette on their stage, name hidden, with what unlocks them printed
// underneath and, for a signed-in player, how far along they are ("2 of 5 wins").
import { ROSTER } from '../fighters';
import type { RosterEntry } from '../fighters/rig';
import { LockedCard, OpenCard, type Lock } from './RosterCard';
import { useFocusHeading } from './useFocusHeading';

type Props = Readonly<{
  onPick: (fighterId: string) => void;
  onBack: () => void;
  /** The fighters this player may pick. Every fighter when absent (a build without accounts). */
  available?: readonly string[];
  /** What a locked fighter's card prints. */
  lockFor?: (entry: RosterEntry) => Lock;
  /** A line under the title: who is playing and whether it counts. */
  note?: string;
  /** For a guest: the way to an account, which is what earns the locked fighters. */
  onSignUp?: () => void;
}>;

export function Select({ onPick, onBack, available, lockFor, note, onSignUp }: Props) {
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
          return (
            <li key={entry.fighter.id}>
              {open ? (
                <OpenCard entry={entry} onPick={() => onPick(entry.fighter.id)} />
              ) : (
                <LockedCard entry={entry} lock={lockFor ? lockFor(entry) : { condition: '', progress: null }} />
              )}
            </li>
          );
        })}
      </ul>
      {/* The locked cards say "Sign up to earn"; this is where that is done (review UX-17). */}
      {onSignUp ? (
        <button type="button" className="btn" onClick={onSignUp}>
          Sign up to earn fighters
        </button>
      ) : null}
      <button type="button" className="btn btn--ghost" onClick={onBack}>
        Back
      </button>
    </main>
  );
}
