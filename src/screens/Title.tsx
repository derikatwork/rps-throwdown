import { useFocusHeading } from './useFocusHeading';

export function Title({ onPlay }: { onPlay: () => void }) {
  const heading = useFocusHeading<HTMLHeadingElement>();
  return (
    <main className="title">
      <p className="eyebrow">A rock-paper-scissors fighting game</p>
      <h1 className="logo" ref={heading} tabIndex={-1}>
        <span className="l1">Rock Paper</span>
        <span className="l1">Scissors</span>
        <span className="l2">Throwdown</span>
      </h1>
      <p className="title-note">
        Rock beats scissors, scissors beats paper, paper beats rock. <b>First to three wins.</b>
      </p>
      <button type="button" className="btn" onClick={onPlay}>
        Play
      </button>
    </main>
  );
}
