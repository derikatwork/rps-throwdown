import { useFocusHeading } from './useFocusHeading';

export function Title({ onPlay }: { onPlay: () => void }) {
  const heading = useFocusHeading<HTMLHeadingElement>();
  return (
    <main className="title">
      <p className="eyebrow">Eight arts · one throw</p>
      <h1 className="logo" ref={heading} tabIndex={-1}>
        <span className="l1">RPS</span>
        <span className="l2">Throwdown</span>
      </h1>
      <p className="title-note">
        Strike beats grapple, grapple beats guard, guard beats strike. <b>First to three wins.</b>
      </p>
      <button type="button" className="btn" onClick={onPlay}>
        Play
      </button>
    </main>
  );
}
