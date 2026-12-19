// The account page at /account (SPEC.md, "The account page"): who the player is, their
// record, the roster and how close each locked fighter is, a record per fighter, the
// last ten matches, and the account's controls.
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode, type RefObject } from 'react';
import { ROSTER, entryById, findEntry } from '../fighters';
import { winRate } from '../game/progress';
import {
  CODE_LENGTH,
  CodeExpired,
  HANDLE_HOLD_DAYS,
  HandleChanged,
  changeHandle,
  confirmDeletionCode,
  deleteAccount,
  loadAccountPage,
  sendDeletionCode,
  type AccountPage,
} from '../lib/account';
import { MIN_PASSWORD, changePassword } from '../lib/auth';
import { AccountError, type Field } from '../lib/errors';
import { HANDLE_RULE, type Profile } from '../lib/profile';
import type { Backend } from '../lib/supabase';
import { PixelFighter } from '../pixel/PixelArt';
import { LockedCard, OpenCard, playerLock } from './RosterCard';
import { StageBox } from './StageBox';
import { useFocusHeading } from './useFocusHeading';

type Props = Readonly<{
  backend: Backend;
  profile: Profile;
  /** The email the player signs in with, for password managers and the deletion code. */
  email: string;
  onBack: () => void;
  /** Fighter select, from the empty match list (review UX-19). */
  onPlay: () => void;
  onSignOut: () => void;
  /** Read the profile again: after a change the page made, or as the page opens. */
  onChanged: () => Promise<void>;
  onDeleted: () => void;
}>;

const date = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

const PAGE_TITLE = 'Account · Rock Paper Scissors Throwdown';

export function Account({ backend, profile, email, onBack, onPlay, onSignOut, onChanged, onDeleted }: Props) {
  const heading = useFocusHeading<HTMLHeadingElement>();
  const recordsHeading = useRef<HTMLHeadingElement>(null);
  const [page, setPage] = useState<AccountPage | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  // Set by Try again: once the page loads, focus moves on to what it brought (review UX-1).
  const retried = useRef(false);
  const { stats } = profile;
  const starter = profile.starterId ? entryById(profile.starterId) : null;
  const owned = new Set<string>(profile.unlocked);
  const rate = winRate(stats);

  // The page has its own address, so its own title (review UX-11).
  useEffect(() => {
    const before = document.title;
    document.title = PAGE_TITLE;
    return () => {
      document.title = before;
    };
  }, []);

  // The record and the roster come from the profile loaded at sign-in. Read it again as the
  // page opens, so they agree with the matches below, which are read now (review DEV-5).
  useEffect(() => {
    void onChanged();
  }, [onChanged]);

  // Read the matches again whenever the record changes, such as after that read.
  const statsKey = JSON.stringify(stats);
  useEffect(() => {
    let current = true;
    setLoading(true);
    loadAccountPage(backend).then(
      (p) => {
        if (!current) return;
        setPage(p);
        setLoadError('');
        setLoading(false);
        if (retried.current) recordsHeading.current?.focus({ preventScroll: true });
        retried.current = false;
      },
      (e: unknown) => {
        if (!current) return;
        setLoadError(messageOf(e));
        setLoading(false);
      },
    );
    return () => {
      current = false;
    };
  }, [backend, attempt, statsKey]);

  const retry = () => {
    if (loading) return;
    retried.current = true;
    void onChanged();
    setAttempt((n) => n + 1);
  };

  return (
    <main className="screen account">
      <div className="account-top">
        <button type="button" className="btn btn--ghost btn--small" onClick={onBack}>
          Back
        </button>
      </div>
      <header className="account-head">
        <div className="account-id">
          {/* "Your account" is part of the heading, so arriving announces the page, not just a name. */}
          <h1 className="screen-title account-handle" ref={heading} tabIndex={-1}>
            <span className="eyebrow">Your account</span>
            <span className="sr-only">: </span>
            <span className="account-handle-name" style={{ '--chars': profile.handle.length } as CSSProperties}>
              {profile.handle}
            </span>
          </h1>
          <p className="account-since">
            Member since <time dateTime={profile.createdAt}>{date(profile.createdAt)}</time>
          </p>
        </div>
        {starter ? (
          <figure className="account-starter">
            <StageBox entry={starter} className="account-starter-stage" framed>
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
          <Stat term="Win rate" value={rate === null ? <NoneYet /> : `${rate}%`} />
          <Stat term="Perfect wins" value={stats.perfects} />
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
          {/* Stays in place while it works, so focus isn't dropped (review UX-1). */}
          <button type="button" className="btn btn--ghost btn--small" aria-disabled={loading || undefined} onClick={retry}>
            {loading ? 'Trying…' : 'Try again'}
          </button>
        </div>
      ) : null}

      <Section id="fighters" title="Fighter records" headingRef={recordsHeading}>
        {page ? (
          <table className="account-table">
            <thead>
              <tr>
                <th scope="col">Fighter</th>
                <th scope="col">Played</th>
                <th scope="col">Won</th>
                <th scope="col">Perfect wins</th>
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
            <div className="account-empty-state">
              <p className="account-empty">No ranked matches yet.</p>
              <button type="button" className="btn btn--small" onClick={onPlay}>
                Play ranked
              </button>
            </div>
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
                    {findEntry(m.fighterId)?.fighter.shortName} vs {findEntry(m.opponentId)?.fighter.shortName} (CPU · {m.opponentHandle})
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
          <DeleteForm backend={backend} handle={profile.handle} email={email} onChanged={onChanged} onDeleted={onDeleted} />
        </div>
      </Section>

      <button type="button" className="btn btn--ghost" onClick={onBack}>
        Back
      </button>
    </main>
  );
}

function Section({ id, title, note, headingRef, children }: { id: string; title: string; note?: string; headingRef?: RefObject<HTMLHeadingElement | null>; children: ReactNode }) {
  return (
    <section className="account-section" aria-labelledby={`account-${id}`}>
      <div className="account-section-head">
        <h2 id={`account-${id}`} className="account-section-title" ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
          {title}
        </h2>
        {note ? <p className="account-section-note">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** A figure with nothing to count yet: a dash to see, words to hear (review UX-14). */
function NoneYet() {
  return (
    <>
      <span aria-hidden="true">–</span>
      <span className="sr-only">No matches yet</span>
    </>
  );
}

function Stat({ term, value }: { term: string; value: ReactNode }) {
  return (
    <div className="account-stat">
      <dt>{term}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** A form field a failure can be about: the lib's fields, and the repeated new password. */
type FormField = Field | 'again';

/** A failure on one form, and the field it is about, if any. */
type FormError = Readonly<{ message: string; field?: FormField }>;

/**
 * A form's busy flag, its error and its success note, cleared as a new try starts. The
 * submit button stays focusable while busy (aria-disabled, never disabled), so focus is
 * never dropped to the page; a failure about one field marks it and moves focus to it
 * (review UX-1, UX-9).
 */
function useFormState() {
  const errorId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const [done, setDone] = useState('');
  const inputs = useRef(new Map<FormField, HTMLInputElement>());
  const [focusOn, setFocusOn] = useState<Readonly<{ field: FormField }> | null>(null);
  useEffect(() => {
    if (focusOn) inputs.current.get(focusOn.field)?.focus();
  }, [focusOn]);

  const fail = (message: string, field?: FormField) => {
    setDone('');
    setError({ message, field });
    if (field) setFocusOn({ field });
  };
  const run = async (work: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setDone('');
    try {
      setDone(await work());
    } catch (e) {
      fail(messageOf(e), e instanceof FieldProblem || e instanceof AccountError ? e.field : undefined);
    } finally {
      setBusy(false);
    }
  };
  /** An input's ref and ARIA: marked invalid, and described by the error, when it's at fault. */
  const field = (name: FormField, hintId?: string) => {
    const atFault = error?.field === name;
    return {
      ref: (el: HTMLInputElement | null) => {
        if (el) inputs.current.set(name, el);
        else inputs.current.delete(name);
      },
      'aria-invalid': atFault ? true : undefined,
      'aria-describedby': [hintId, atFault ? errorId : null].filter(Boolean).join(' ') || undefined,
    };
  };
  return { busy, error, done, run, fail, field, errorId };
}

/** A failure the page finds itself, about one field. */
class FieldProblem extends Error {
  readonly field: FormField;
  constructor(message: string, field: FormField) {
    super(message);
    this.field = field;
  }
}

function Notes({ errorId, error, done }: { errorId: string; error: FormError | null; done: string }) {
  return (
    <>
      <p id={errorId} className="login-note login-note--error" role="alert">
        {error?.message ?? ''}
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
  const { busy, error, done, run, field, errorId } = useFormState();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Trimmed first, then checked: no maxLength on the field, which would count the
    // spaces and cut a pasted handle short (review UX-12).
    const next = value.trim();
    void run(async () => {
      if (next === handle) throw new FieldProblem("That's your handle already.", 'handle');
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
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          {...field('handle', `${id}-hint`)}
        />
        <small id={`${id}-hint`} className="field-hint">
          {HANDLE_RULE}. Your old handle is kept for you for {HANDLE_HOLD_DAYS} days, then anyone can take it.
        </small>
      </label>
      <button type="submit" className="btn" aria-disabled={busy || undefined}>
        {busy ? 'Saving…' : 'Save handle'}
      </button>
      <Notes errorId={errorId} error={error} done={done} />
    </form>
  );
}

function PasswordForm({ backend, email }: { backend: Backend; email: string }) {
  const id = useId();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const { busy, error, done, run, field, errorId } = useFormState();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (next && next !== again) throw new FieldProblem("The new passwords don't match.", 'again');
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
          {...field('current')}
        />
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
          {...field('password', `${id}-new-hint`)}
        />
        <small id={`${id}-new-hint`} className="field-hint">
          At least {MIN_PASSWORD} characters.
        </small>
      </label>
      <label className="field" htmlFor={`${id}-again`}>
        <span>New password again</span>
        <input id={`${id}-again`} type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} {...field('again')} />
      </label>
      <button type="submit" className="btn" aria-disabled={busy || undefined}>
        {busy ? 'Saving…' : 'Change password'}
      </button>
      <Notes errorId={errorId} error={error} done={done} />
    </form>
  );
}

/** Whether a typed confirmation is the handle but for capitals or spaces (review UX-9). */
export function nearlyHandle(typed: string, handle: string): boolean {
  return typed !== handle && typed.trim().toLowerCase() === handle.toLowerCase();
}

/**
 * Deleting takes a code emailed to the account's address, which a browser left signed in
 * can't supply (review SEC-1), and the handle typed exactly. The code is checked once: a
 * retry after the handle changed elsewhere (review QA-8) reuses that proof.
 */
function DeleteForm({ backend, handle, email, onChanged, onDeleted }: { backend: Backend; handle: string; email: string; onChanged: () => Promise<void>; onDeleted: () => void }) {
  const id = useId();
  const [code, setCode] = useState('');
  const [typed, setTyped] = useState('');
  const [sent, setSent] = useState(false);
  const proven = useRef(false);
  const { busy, error, done, run, field, errorId } = useFormState();
  const near = nearlyHandle(typed, handle);

  const send = () =>
    void run(async () => {
      await sendDeletionCode(backend, email);
      proven.current = false;
      setSent(true);
      setCode('');
      return `We sent a ${CODE_LENGTH}-digit code to ${email}. It works for an hour.`;
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (!proven.current) {
        if (!sent) throw new AccountError('Send yourself a code first: press Send code.');
        if (!code.trim()) throw new FieldProblem(`Enter the ${CODE_LENGTH}-digit code from the email.`, 'code');
      }
      if (typed !== handle) throw new FieldProblem(near ? `Capitals and spaces must match: type ${handle}.` : `Type ${handle} to confirm.`, 'confirm');
      if (!proven.current) {
        await confirmDeletionCode(backend, email, code);
        proven.current = true;
      }
      try {
        await deleteAccount(backend, typed);
      } catch (err) {
        if (err instanceof HandleChanged) {
          setTyped('');
          await onChanged(); // the label then shows the handle as it is now
        }
        if (err instanceof CodeExpired) {
          proven.current = false;
          setSent(false);
          setCode('');
        }
        throw err;
      }
      onDeleted();
      return '';
    });
  };

  return (
    <form className="account-form account-form--danger px-frame" onSubmit={submit} noValidate aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="account-form-title">
        Delete account
      </h3>
      <p className="account-warning">This deletes your account for good: your handle, your record, your fighters and every match. It can&apos;t be undone.</p>
      <div className="field">
        <span id={`${id}-send-label`}>Step 1: check it&apos;s you</span>
        <button type="button" className="btn btn--ghost btn--small" aria-disabled={busy || undefined} onClick={send} aria-describedby={`${id}-send-hint`}>
          {sent ? 'Send a new code' : 'Send code'}
        </button>
        <small id={`${id}-send-hint`} className="field-hint">
          {sent ? `Sent to ${email}. The code works for an hour.` : `We email a code to ${email}.`}
        </small>
      </div>
      <label className="field" htmlFor={`${id}-code`}>
        <span>Code from the email</span>
        <input
          id={`${id}-code`}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          spellCheck={false}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          {...field('code')}
        />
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
          {...field('confirm', near ? `${id}-near` : undefined)}
        />
        {near ? (
          <small id={`${id}-near`} className="field-hint field-hint--warn">
            Capitals and spaces must match: type {handle}.
          </small>
        ) : null}
      </label>
      <button type="submit" className="btn btn--danger" aria-disabled={busy || undefined}>
        {busy ? 'Working…' : 'Delete account'}
      </button>
      <Notes errorId={errorId} error={error} done={done} />
    </form>
  );
}
