// First run: a new account picks one of the three starters (SPEC.md, "Progression").
// Each is shown full-size on their home stage with their art and signature move. The
// pick is permanent, and the screen says so before it is made: choosing a card only
// selects it, and a second button confirms.
import { useState } from 'react';
import { entryById } from '../fighters';
import { STARTER_IDS, type FighterId } from '../game/roster';
import { PixelFighter } from '../pixel/PixelArt';
import { StageBox } from './StageBox';
import { useFocusHeading } from './useFocusHeading';

type Props = Readonly<{
  handle: string;
  onChoose: (fighterId: FighterId) => Promise<void>;
  /** Rejects with a sentence for the player if the sign-out didn't happen (review DEV-9). */
  onSignOut: () => Promise<void>;
}>;

export function Starter({ handle, onChoose, onSignOut }: Props) {
  const heading = useFocusHeading<HTMLHeadingElement>();
  const [picked, setPicked] = useState<FighterId | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pickedName = picked ? entryById(picked).fighter.name : '';

  const confirm = async () => {
    if (!picked) return;
    setBusy(true);
    setError('');
    try {
      await onChoose(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <main className="screen starter">
      <header className="screen-head">
        <p className="eyebrow">Welcome, {handle}</p>
        <h1 className="screen-title" ref={heading} tabIndex={-1}>
          Pick your starter
        </h1>
        <p className="starter-note">
          You start with one fighter and earn the other seven by playing. <b>This choice is permanent: you can't change it later.</b>
        </p>
      </header>

      <ul className="starter-grid">
        {STARTER_IDS.map((id) => {
          const entry = entryById(id);
          const f = entry.fighter;
          return (
            <li key={id}>
              <button type="button" className="starter-card" aria-pressed={picked === id} disabled={busy} onClick={() => setPicked(id)}>
                <StageBox entry={entry} className="starter-card-stage">
                  <PixelFighter entry={entry} />
                </StageBox>
                <span className="fighter-card-text">
                  <b>{f.name}</b>
                  <span>{f.art}</span>
                  <span className="fighter-card-special">Signature move: {f.special.label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="starter-actions">
        <button type="button" className="btn" disabled={!picked || busy} onClick={() => void confirm()}>
          {picked ? `Start with ${entryById(picked).fighter.shortName}` : 'Pick a fighter'}
        </button>
        <p className="starter-confirm" role="status">
          {picked && !busy ? `${pickedName} will be yours for good.` : ''}
        </p>
        <p className="login-note login-note--error" role="alert">
          {error}
        </p>
      </div>

      <button
        type="button"
        className="btn btn--ghost"
        onClick={() => {
          setError('');
          onSignOut().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
        }}
      >
        Sign out
      </button>
    </main>
  );
}
