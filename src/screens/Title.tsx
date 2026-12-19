import { useEffect, useRef } from 'react';
import { HAND_POSES } from '../fighters/rig';
import { HandIcon } from '../pixel/PixelArt';

/** The account line at the top of the title screen. Absent when the build has no accounts. */
export type TitleAccount =
  | { readonly kind: 'loading' }
  | { readonly kind: 'guest'; readonly onSignIn: () => void; readonly onSignUp: () => void }
  | { readonly kind: 'signedIn'; readonly handle: string; readonly onAccount: () => void; readonly onSignOut: () => void }
  | { readonly kind: 'error'; readonly message: string; readonly onRetry: () => void; readonly onSignOut: () => void };

/** A ranked match left mid-way, to pick up again. */
export type TitleResume = Readonly<{ opponentHandle: string; onResume: () => void }>;

type Props = Readonly<{
  onPlay: () => void;
  account?: TitleAccount;
  resume?: TitleResume;
  /** One-off news, such as a match that timed out and counted as a loss. */
  notice?: string;
  /** Set while unlock cards play over the title: it is out of reach until they close. */
  held?: boolean;
}>;

export function Title({ onPlay, account, resume, notice, held = false }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Focus the logo once nothing holds the screen: at once, or as the last card closes.
  useEffect(() => {
    if (!held) heading.current?.focus({ preventScroll: true });
  }, [held]);
  return (
    <main className="title" inert={held}>
      {account ? <AccountBar account={account} /> : null}
      <div className="title-hands" aria-hidden="true">
        {HAND_POSES.map((pose) => (
          <HandIcon key={pose} pose={pose} />
        ))}
      </div>
      <p className="eyebrow">A rock-paper-scissors fighting game</p>
      <h1 className="logo" ref={heading} tabIndex={-1}>
        <span className="l1">Rock Paper</span>
        <span className="l1">Scissors</span>
        <span className="l2">Throwdown</span>
      </h1>
      <p className="title-note">
        Rock beats scissors, scissors beats paper, paper beats rock. <b>First to three wins.</b>
      </p>
      {notice ? (
        <p className="title-notice" role="status">
          {notice}
        </p>
      ) : null}
      {resume ? (
        <div className="title-resume">
          <button type="button" className="btn" onClick={resume.onResume}>
            Resume match
          </button>
          <p className="title-resume-note">
            Your match against {resume.opponentHandle} is still on. Starting a new one counts it as a loss.
          </p>
        </div>
      ) : null}
      <button type="button" className={resume ? 'btn btn--ghost' : 'btn'} onClick={onPlay}>
        Play
      </button>
    </main>
  );
}

function AccountBar({ account }: { account: TitleAccount }) {
  return (
    <nav className="title-bar" aria-label="Account">
      {account.kind === 'loading' ? <p className="title-bar-who">Loading your account</p> : null}
      {account.kind === 'guest' ? (
        <>
          <p className="title-bar-who">Playing as a guest</p>
          <button type="button" className="btn btn--ghost btn--small" onClick={account.onSignIn}>
            Sign in
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={account.onSignUp}>
            Sign up
          </button>
        </>
      ) : null}
      {account.kind === 'signedIn' ? (
        <>
          <p className="title-bar-who">
            Signed in as <b>{account.handle}</b>
          </p>
          <button type="button" className="btn btn--ghost btn--small" onClick={account.onAccount}>
            Account
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={account.onSignOut}>
            Sign out
          </button>
        </>
      ) : null}
      {account.kind === 'error' ? (
        <>
          <p className="title-bar-who" role="alert">
            {account.message}
          </p>
          <button type="button" className="btn btn--ghost btn--small" onClick={account.onRetry}>
            Try again
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={account.onSignOut}>
            Sign out
          </button>
        </>
      ) : null}
    </nav>
  );
}
