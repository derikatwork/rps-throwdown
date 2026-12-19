// Sign in or create an account: email and password, or a one-time sign-in link for an
// account that already exists. A new account picks a handle here; the server checks it
// again (format, word list, and that nobody has it) before the account is made.
import type { Backend } from '../lib/supabase';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { MIN_PASSWORD, sendMagicLink, signIn, signUp } from '../lib/auth';
import { AccountError, type Field } from '../lib/errors';
import { HANDLE_RULE, handleFormatOk } from '../lib/profile';
import { useFocusHeading } from './useFocusHeading';

export type LoginMode = 'signIn' | 'signUp';

type Props = Readonly<{
  backend: Backend;
  initialMode?: LoginMode;
  onBack: () => void;
}>;

type Note = { kind: 'error'; text: string; field?: Field } | { kind: 'info'; text: string } | null;

export function Login({ backend, initialMode = 'signIn', onBack }: Props) {
  const heading = useFocusHeading<HTMLHeadingElement>();
  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const id = useId();
  const signingUp = mode === 'signUp';
  // After a refusal, focus moves to the field at fault, or stays on the button pressed:
  // the buttons stay focusable while busy (aria-disabled), so focus is never dropped (review UX-16).
  const inputs = { email: useRef<HTMLInputElement>(null), password: useRef<HTMLInputElement>(null), handle: useRef<HTMLInputElement>(null) };
  const faultField = note?.kind === 'error' ? note.field : undefined;
  useEffect(() => {
    if (faultField === 'email' || faultField === 'password' || faultField === 'handle') inputs[faultField].current?.focus();
    // Only when a new refusal arrives: the refs never change.
  }, [note]);
  const marked = (field: Field, hintId?: string) => ({
    'aria-invalid': faultField === field ? true : undefined,
    'aria-describedby': [hintId, faultField === field ? `${id}-error` : null].filter(Boolean).join(' ') || undefined,
  });

  const run = async (task: () => Promise<Note>) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      setNote(await task());
    } catch (e) {
      setNote({ kind: 'error', text: e instanceof Error ? e.message : String(e), field: e instanceof AccountError ? e.field : undefined });
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (!signingUp) {
        // On success the session changes and the app moves on by itself.
        await signIn(backend, email.trim(), password);
        return null;
      }
      const { needsConfirmation } = await signUp(backend, email.trim(), password, handle.trim());
      return needsConfirmation ? { kind: 'info', text: `Check ${email.trim()} for a link to confirm your account, then come back here.` } : null;
    });
  };

  const magicLink = () => {
    if (busy) return;
    if (!email.trim()) {
      setNote({ kind: 'error', text: 'Enter your email first.', field: 'email' });
      return;
    }
    void run(async () => {
      await sendMagicLink(backend, email.trim());
      return { kind: 'info', text: `A sign-in link is on its way to ${email.trim()}. Open it in this browser.` };
    });
  };

  const switchTo = (next: LoginMode) => {
    setMode(next);
    setNote(null);
  };

  const handleHint = handle && !handleFormatOk(handle.trim()) ? `Handles are ${HANDLE_RULE}.` : '';

  return (
    <main className="screen login">
      <header className="screen-head">
        <p className="eyebrow">Save your wins and earn the roster</p>
        <h1 className="screen-title" ref={heading} tabIndex={-1}>
          {signingUp ? 'Sign up' : 'Sign in'}
        </h1>
      </header>

      <div className="login-tabs" role="group" aria-label="Account">
        <button type="button" className="btn btn--ghost" aria-pressed={!signingUp} onClick={() => switchTo('signIn')}>
          Sign in
        </button>
        <button type="button" className="btn btn--ghost" aria-pressed={signingUp} onClick={() => switchTo('signUp')}>
          Create account
        </button>
      </div>

      <form className="login-form px-frame" onSubmit={submit} noValidate>
        <label className="field" htmlFor={`${id}-email`}>
          <span>Email</span>
          <input
            id={`${id}-email`}
            ref={inputs.email}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            {...marked('email')}
          />
        </label>
        <label className="field" htmlFor={`${id}-password`}>
          <span>Password</span>
          <input
            id={`${id}-password`}
            ref={inputs.password}
            type="password"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            minLength={signingUp ? MIN_PASSWORD : undefined}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            {...marked('password', signingUp ? `${id}-password-hint` : undefined)}
          />
          {signingUp ? (
            <small id={`${id}-password-hint`} className="field-hint">
              At least {MIN_PASSWORD} characters.
            </small>
          ) : null}
        </label>
        {signingUp ? (
          <label className="field" htmlFor={`${id}-handle`}>
            <span>Handle</span>
            <input
              id={`${id}-handle`}
              ref={inputs.handle}
              type="text"
              autoComplete="username"
              autoCapitalize="off"
              spellCheck={false}
              required
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              {...marked('handle', `${id}-handle-hint`)}
              aria-invalid={handleHint || faultField === 'handle' ? true : undefined}
            />
            <small id={`${id}-handle-hint`} className="field-hint">
              {handleHint || `Shown on the leaderboard. ${HANDLE_RULE}.`}
            </small>
          </label>
        ) : null}

        <button type="submit" className="btn" aria-disabled={busy || undefined}>
          {busy ? 'One moment' : signingUp ? 'Create account' : 'Sign in'}
        </button>
        {!signingUp ? (
          <button type="button" className="btn btn--ghost" aria-disabled={busy || undefined} onClick={magicLink}>
            Email me a sign-in link
          </button>
        ) : null}
      </form>

      {/* Errors interrupt; other news waits its turn. Both regions are always there, so
          screen readers are listening before anything is written into them. */}
      <p id={`${id}-error`} className="login-note login-note--error" role="alert">
        {note?.kind === 'error' ? note.text : ''}
      </p>
      <p className="login-note" role="status">
        {note?.kind === 'info' ? note.text : ''}
      </p>

      <button type="button" className="btn btn--ghost" onClick={onBack}>
        Back
      </button>
    </main>
  );
}
