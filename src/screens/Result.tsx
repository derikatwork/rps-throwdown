import type { MatchResult } from '../game/engine';
import type { RosterEntry } from '../fighters/rig';
import { PixelFighter } from '../pixel/PixelArt';
import { StageBox } from './StageBox';
import { useFocusHeading } from './useFocusHeading';

type ResultProps = Readonly<{
  result: MatchResult;
  player: RosterEntry;
  opponent: RosterEntry;
  opponentHandle: string;
  onRematch: () => void;
  onSelect: () => void;
  onTitle: () => void;
}>;

export function Result({ result, player, opponent, opponentHandle, onRematch, onSelect, onTitle }: ResultProps) {
  const heading = useFocusHeading<HTMLHeadingElement>();
  const won = result.result === 'win';
  const winner = won ? player : opponent;
  return (
    // After a perfect win the screen fades in from the finisher, the badge beside the score.
    <main className="screen result" data-result={result.result} {...(result.perfect ? { 'data-perfect': 'true' } : {})}>
      <header className="screen-head">
        <p className="eyebrow">
          {player.fighter.name} vs {opponent.fighter.name} (CPU · {opponentHandle})
        </p>
        <h1 className="screen-title result-title" ref={heading} tabIndex={-1}>
          {won ? 'Victory' : 'Defeat'}
        </h1>
        <div className="result-scoreline">
          {/* Rounds won and lost: the prototype showed remaining health here by mistake. */}
          <p className="result-score" aria-label={`Rounds: you ${result.roundsWon}, ${opponentHandle} ${result.roundsLost}`}>
            {result.roundsWon}
            <span>–</span>
            {result.roundsLost}
          </p>
          {result.perfect ? <p className="result-perfect">Perfect</p> : null}
        </div>
      </header>
      <StageBox entry={winner} className="result-stage">
        <PixelFighter entry={winner} state="win" label={`${winner.fighter.name} wins`} />
      </StageBox>
      <div className="result-actions">
        <button type="button" className="btn" onClick={onRematch}>
          Rematch
        </button>
        <button type="button" className="btn btn--ghost" onClick={onSelect}>
          Change fighter
        </button>
        <button type="button" className="btn btn--ghost" onClick={onTitle}>
          Title
        </button>
      </div>
    </main>
  );
}
