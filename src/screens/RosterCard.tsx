// A fighter's card on their home stage, as fighter select and the account page show it.
// An open card is in colour with the name, art and special. A locked card is a black
// silhouette with the stage still behind it, the name hidden, and what unlocks the
// fighter printed underneath, with progress where it can be counted (SPEC.md,
// "Locked characters in select").
import type { RosterEntry } from '../fighters/rig';
import { unlockCondition, unlockProgress, type PlayerStats, type Progress } from '../game/progress';
import { PixelFighter } from '../pixel/PixelArt';
import { StageBox } from './StageBox';

/** What a locked card prints under the silhouette. */
export type Lock = Readonly<{
  condition: string;
  progress: Progress | null;
  /** A line after the condition, such as "Sign up to earn". */
  note?: string;
}>;

/** A signed-in player's lock: the condition and their progress toward it. */
export function playerLock(entry: RosterEntry, stats: PlayerStats): Lock {
  return { condition: unlockCondition(entry.fighter.unlock), progress: unlockProgress(entry.fighter.unlock, stats) };
}

/** A guest's lock: the condition, and that it takes an account. */
export function guestLock(entry: RosterEntry): Lock {
  return { condition: unlockCondition(entry.fighter.unlock), progress: null, note: 'Sign up to earn' };
}

export function LockedCard({ entry, lock }: { entry: RosterEntry; lock: Lock }) {
  const { progress } = lock;
  return (
    <div className="fighter-card fighter-card--locked" data-fighter={entry.fighter.id}>
      <StageBox entry={entry} className="fighter-card-stage">
        <PixelFighter entry={entry} silhouette label="Locked fighter" />
      </StageBox>
      <span className="fighter-card-text">
        <b>Locked</b>
        <span className="fighter-card-condition">{lock.condition}</span>
        {progress ? (
          <span className="fighter-card-progress">
            <span className="progress-bar" aria-hidden="true">
              <span style={{ width: `${(progress.have / progress.need) * 100}%` }} />
            </span>
            <span>{progress.text}</span>
          </span>
        ) : null}
        {lock.note ? <span className="fighter-card-note">{lock.note}</span> : null}
      </span>
    </div>
  );
}

/** An unlocked fighter. A button when it can be picked, a plain card otherwise. */
export function OpenCard({ entry, onPick }: { entry: RosterEntry; onPick?: () => void }) {
  const f = entry.fighter;
  const inner = (
    <>
      <StageBox entry={entry} className="fighter-card-stage">
        <PixelFighter entry={entry} />
      </StageBox>
      <span className="fighter-card-text">
        <b>{f.name}</b>
        <span>{f.art}</span>
        <span className="fighter-card-special">Special: {f.special.label}</span>
      </span>
    </>
  );
  return onPick ? (
    <button type="button" className="fighter-card" data-fighter={f.id} onClick={onPick}>
      {inner}
    </button>
  ) : (
    <div className="fighter-card fighter-card--still" data-fighter={f.id}>
      {inner}
    </div>
  );
}
