// A short wait between screens: loading the account, or the server setting up a ranked
// match. If the server can't be reached, the player may play unranked instead (design
// decision D3), clearly labelled as not saved.
import { useFocusHeading } from './useFocusHeading';

type Props = Readonly<{
  title: string;
  message: string;
  /** Set when the wait ended in failure. */
  error?: string;
  onBack?: () => void;
  /** Try the failed step again (review QA-5, UX-8). */
  onRetry?: () => void;
  onUnranked?: () => void;
}>;

export function Waiting({ title, message, error, onBack, onRetry, onUnranked }: Props) {
  const heading = useFocusHeading<HTMLHeadingElement>();
  return (
    <main className="screen waiting" aria-busy={!error}>
      <header className="screen-head">
        <h1 className="screen-title" ref={heading} tabIndex={-1}>
          {title}
        </h1>
      </header>
      <p className="waiting-message" role={error ? 'alert' : 'status'}>
        {error ?? message}
      </p>
      {error ? (
        <div className="result-actions">
          {onRetry ? (
            <button type="button" className="btn" onClick={onRetry}>
              Try again
            </button>
          ) : null}
          {onUnranked ? (
            <button type="button" className="btn" onClick={onUnranked}>
              Play unranked
            </button>
          ) : null}
          {onBack ? (
            <button type="button" className="btn btn--ghost" onClick={onBack}>
              Back
            </button>
          ) : null}
        </div>
      ) : null}
      {error && onUnranked ? <p className="waiting-note">Unranked matches aren't saved and don't unlock fighters.</p> : null}
    </main>
  );
}
