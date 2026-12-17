// The account page at /account (SPEC.md, "The account page"): who the player is, their
// record, the roster and how close each locked fighter is, a record per fighter, the
// last ten matches, and the account's controls.
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { ROSTER, entryById, findEntry } from '../fighters';
import { winRate } from '../game/progress';
import { changeHandle, deleteAccount, loadAccountPage, type AccountPage } from '../lib/account';
import { MIN_PASSWORD, changePassword } from '../lib/auth';
import { HANDLE_RULE, type Profile } from '../lib/profile';
import type { Backend } from '../lib/supabase';
import { PixelFighter } from '../pixel/PixelArt';
import { LockedCard, OpenCard, playerLock } from './RosterCard';
import { StageBox } from './StageBox';
import { useFocusHeading } from './useFocusHeading';

type Props = Readonly<{
  backend: Backend;
  profile: Profile;
  /** The email the player signs in with, for password managers. */
  email: string;
  onBack: () => void;
  onSignOut: () => void;
  /** Read the profile again, after a change the page made to it. */
  onChanged: () => Promise<void>;
  onDeleted: () => void;
}>;

const date = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

export function Account({ backend, profile, email, onBack, onSignOut, onChanged, onDeleted }: Props) {
  const heading = useFocusHeading<HTMLHeadingElement>();
  const [page, setPage] = useState<AccountPage | null>(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const { stats } = profile;
  const starter = profile.starterId ? entryById(profile.starterId) : null;
  const owned = new Set<string>(profile.unlocked);
  const rate = winRate(stats);

  useEffect(() => {
    let current = true;
    setLoadError('');
    loadAccountPage(backend).then(
      (p) => current && setPage(p),
      (e: unknown) => current && setLoadError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      current = false;
    };
    // The profile's record changes after a match: read the page again with it.
  }, [backend, attempt, stats]);

  return (
    <main className="screen account">
      <div className="account-top">
        <button type="button" className="btn btn--ghost btn--small" onClick={onBack}>
          Back
        </button>
      </div>
      <header className="account-head">
        <div className="account-id">
          <p className="eyebrow">Your account</p>
          <h1 className="screen-title account-handle" ref={heading} tabIndex={-1}>
            {profile.handle}
          </h1>
          <p className="account-since">
            Member since <time dateTime={profile.createdAt}>{date(profile.createdAt)}</time>
          </p>
        </div>
        {starter ? (
          <figure className="account-starter">
            <StageBox entry={starter} className="account-starter-stage">
              <PixelFighter entry={starter} state="win" label={`${starter.fighter.name}, your starter`} />
            </StageBox>
            <figcaption>
              Starter: <b>{starter.fighter.name}</b>
            </figcaption>
          </figure>
        ) : null}
      </header>

      <Section id="record" title="Record">
        <dl className="account-stats">
          <Stat term="Wins" value={stats.wins} />
          <Stat term="Losses" value={stats.losses} />
          <Stat term="Win rate" value={rate === null ? '–' : `${rate}%`} />
          <Stat term="Perfect victories" value={stats.perfects} />
          <Stat term="Finishers landed" value={stats.finishers} />
          <Stat term="Current streak" value={stats.currentStreak} />
          <Stat term="Best streak" value={stats.bestStreak} />
        </dl>
      </Section>

      <Section id="roster" title="Roster" note={`${ROSTER.filter((e) => owned.has(e.fighter.id)).length} of ${ROSTER.length} unlocked`}>
        <ul className="select-grid account-roster">
          {ROSTER.map((e) => (
            <li key={e.fighter.id}>{owned.has(e.fighter.id) ? <OpenCard entry={e} /> : <LockedCard entry={e} lock={playerLock(e, stats)} />}</li>
          ))}
        </ul>
      </Section>

      {loadError ? (
        <div className="account-load-error">
          <p className="login-note login-note--error" role="alert">
            {loadError}
          </p>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : null}

      <Section id="fighters" title="Fighter records">
        {page ? (
          <table className="account-table">
            <thead>
              <tr>
                <th scope="col">Fighter</th>
                <th scope="col">Played</th>
                <th scope="col">Won</th>
                <th scope="col">Perfects</th>
              </tr>
            </thead>
            <tbody>
              {ROSTER.filter((e) => owned.has(e.fighter.id)).map((e) => {
                const r = page.records.find((x) => x.fighterId === e.fighter.id);
                return (
                  <tr key={e.fighter.id} data-fighter={e.fighter.id}>
                    <th scope="row">{e.fighter.shortName}</th>
                    <td>{r?.played ?? 0}</td>
                    <td>{r?.won ?? 0}</td>
                    <td>{r?.perfects ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : loadError ? null : (
          <p className="account-empty">Loading…</p>
        )}
      </Section>

      <Section id="recent" title="Recent matches">
        {page ? (
          page.recent.length === 0 ? (
            <p className="account-empty">No ranked matches yet.</p>
          ) : (
            <ol className="account-matches">
              {page.recent.map((m) => (
                <li key={m.seq} className="account-match" data-result={m.result}>
                  <span className="account-match-result">
                    {m.result === 'win' ? 'Win' : 'Loss'} {m.roundsWon}–{m.roundsLost}
                    {m.forfeit ? ' (forfeit)' : ''}
                    {m.perfect ? <span className="tag-perfect">Perfect</span> : null}
                  </span>
                  <time className="account-match-date" dateTime={m.playedAt}>
                    {date(m.playedAt)}
                  </time>
                  <span className="account-match-who">
                    {findEntry(m.fighterId)?.fighter.shortName} vs {findEntry(m.opponentId)?.fighter.shortName} ({m.opponentHandle})
                  </span>
                </li>
              ))}
            </ol>
          )
        ) : loadError ? null : (
          <p className="account-empty">Loading…</p>
        )}
      </Section>

      <Section id="settings" title="Account settings">
        <div className="account-controls">
          <HandleForm backend={backend} handle={profile.handle} onChanged={onChanged} />
          <PasswordForm backend={backend} email={email} />
          <div className="account-form px-frame">
            <h3 className="account-form-title">Sign out</h3>
            <p className="field-hint">Sign out of this browser. Your record stays with your account.</p>
            <button type="button" className="btn btn--ghost" onClick={onSignOut}>
              Sign out
            </button>
          </div>
          <DeleteForm backend={backend} handle={profile.handle} email={email} onDeleted={onDeleted} />
        </div>
      </Section>

      <button type="button" className="btn btn--ghost" onClick={onBack}>
        Back
      </button>
    </main>
  );
}

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="account-section" aria-labelledby={`account-${id}`}>
      <div className="account-section-head">
        <h2 id={`account-${id}`} className="account-section-title">
          {title}
        </h2>
        {note ? <p className="account-section-note">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Stat({ term, value }: { term: string; value: number | string }) {
  return (
    <div className="account-stat">
      <dt>{term}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** A form's busy flag, its error and its success note, cleared as a new try starts. */
function useFormState() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setError('');
    setDone('');
    try {
      setDone(await work());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, done, run };
}

function Notes({ error, done }: { error: string; done: string }) {
  return (
    <>
      <p className="login-note login-note--error" role="alert">
        {error}
      </p>
      <p className="login-note" role="status">
        {done}
      </p>
    </>
  );
}

function HandleForm({ backend, handle, onChanged }: { backend: Backend; handle: string; onChanged: () => Promise<void> }) {
  const id = useId();
  const [value, setValue] = useState(handle);
  const { busy, error, done, run } = useFormState();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = value.trim();
    void run(async () => {
      await changeHandle(backend, next);
      await onChanged();
      return `Your handle is now ${next}.`;
    });
  };
  return (
    <form className="account-form px-frame" onSubmit={submit} noValidate aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="account-form-title">
        Change handle
      </h3>
      <label className="field" htmlFor={`${id}-handle`}>
        <span>New handle</span>
        <input
          id={`${id}-handle`}
          type="text"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={16}
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-describedby={`${id}-hint`}
          aria-invalid={error ? true : undefined}
        />
        <small id={`${id}-hint`} className="field-hint">
          {HANDLE_RULE}. Your old handle is freed for anyone to take.
        </small>
      </label>
      <button type="submit" className="btn" disabled={busy || value.trim() === handle}>
        {busy ? 'Saving…' : 'Save handle'}
      </button>
      <Notes error={error} done={done} />
    </form>
  );
}

function PasswordForm({ backend, email }: { backend: Backend; email: string }) {
  const id = useId();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const { busy, error, done, run } = useFormState();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (next !== again) throw new Error("The new passwords don't match.");
      await changePassword(backend, current, next);
      setCurrent('');
      setNext('');
      setAgain('');
      return 'Password changed.';
    });
  };
  return (
    <form className="account-form px-frame" onSubmit={submit} noValidate aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="account-form-title">
        Change password
      </h3>
      {/* For password managers: which account this password belongs to. */}
      <input className="sr-only" type="email" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden="true" />
      <label className="field" htmlFor={`${id}-current`}>
        <span>Current password</span>
        <input
          id={`${id}-current`}
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          aria-describedby={`${id}-current-hint`}
        />
        <small id={`${id}-current-hint`} className="field-hint">
          Not needed if you signed in with an email link.
        </small>
      </label>
      <label className="field" htmlFor={`${id}-new`}>
        <span>New password</span>
        <input
          id={`${id}-new`}
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD}
          required
          value={next}
          onChange={(e) => setNext(e.target.value)}
          aria-describedby={`${id}-new-hint`}
        />
        <small id={`${id}-new-hint`} className="field-hint">
          At least {MIN_PASSWORD} characters.
        </small>
      </label>
      <label className="field" htmlFor={`${id}-again`}>
        <span>New password again</span>
        <input id={`${id}-again`} type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
      </label>
      <button type="submit" className="btn" disabled={busy || !next || !again}>
        {busy ? 'Saving…' : 'Change password'}
      </button>
      <Notes error={error} done={done} />
    </form>
  );
}

function DeleteForm({ backend, handle, email, onDeleted }: { backend: Backend; handle: string; email: string; onDeleted: () => void }) {
  const id = useId();
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const { busy, error, run } = useFormState();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (typed !== handle || !password) return;
    void run(async () => {
      await deleteAccount(backend, email, password, typed);
      onDeleted();
      return '';
    });
  };
  return (
    <form className="account-form account-form--danger px-frame" onSubmit={submit} noValidate aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="account-form-title">
        Delete account
      </h3>
      <p className="field-hint">This deletes your account for good: your handle, your record, your fighters and every match. It can&apos;t be undone.</p>
      <input className="sr-only" type="email" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden="true" />
      <label className="field" htmlFor={`${id}-password`}>
        <span>Password</span>
        <input
          id={`${id}-password`}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby={`${id}-password-hint`}
        />
        <small id={`${id}-password-hint`} className="field-hint">
          To check it&apos;s you. Forgotten it? Sign in with an email link and set a new one above.
        </small>
      </label>
      <label className="field" htmlFor={`${id}-confirm`}>
        {/* The handle as it is, not in capitals like the label: the server checks it exactly. */}
        <span>
          Type <b className="field-literal">{handle}</b> to confirm
        </span>
        <input
          id={`${id}-confirm`}
          type="text"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </label>
      <button type="submit" className="btn btn--danger" disabled={busy || typed !== handle || !password}>
        {busy ? 'Deleting…' : 'Delete account'}
      </button>
      <Notes error={error} done="" />
    </form>
  );
}
