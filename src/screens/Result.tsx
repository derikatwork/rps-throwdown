import { useEffect, useRef, useState } from 'react';
import type { MatchResult } from '../game/engine';
import { findEntry } from '../fighters';
import type { RosterEntry } from '../fighters/rig';
import { PixelFighter } from '../pixel/PixelArt';
import { NewChallenger } from './NewChallenger';
import { StageBox } from './StageBox';

type ResultProps = Readonly<{
  result: MatchResult;
  player: RosterEntry;
  opponent: RosterEntry;
  opponentHandle: string;
  onRematch: () => void;
  onSelect: () => void;
  onTitle: () => void;
  /** Whether the match counted: "Saved to your account" or "Unranked: not saved". */
  saveNote?: string;
  /** Fighters this match unlocked, in roster order: a NEW CHALLENGER card for each, first. */
  unlocked?: readonly string[];
  /** A guest's first win: invite them to sign up, once (SPEC.md, "Accounts and data"). */
  signUpPrompt?: Readonly<{ onSignUp: () => void; onDismiss: () => void }>;
}>;

export function Result({ result, player, opponent, opponentHandle, onRematch, onSelect, onTitle, saveNote, unlocked, signUpPrompt }: ResultProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const won = result.result === 'win';
  const winner = won ? player : opponent;
  // The unlock cards hold the screen, one fighter at a time, before anything else.
  const [cards] = useState(() => (unlocked ?? []).map((id) => findEntry(id)).filter((e): e is RosterEntry => e !== undefined));
  const [shown, setShown] = useState(0);
  const card = cards[shown];
  const holding = card !== undefined;
  // Focus the heading once nothing holds the screen: at once, or as the last card closes.
  useEffect(() => {
    if (!holding) heading.current?.focus({ preventScroll: true });
  }, [holding]);
  return (
    <>
      {/* After a perfect win the screen fades in from the finisher, the badge beside the score. */}
      <main className="screen result" data-result={result.result} {...(result.perfect ? { 'data-perfect': 'true' } : {})} inert={holding}>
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
        {saveNote ? <p className="result-save">{saveNote}</p> : null}
        {signUpPrompt ? (
          <aside className="result-prompt px-frame" aria-label="Save your wins">
            <p>Nice win. Guest wins aren't saved: sign up to keep them, climb the leaderboard and earn new fighters.</p>
            <div className="result-actions">
              <button type="button" className="btn" onClick={signUpPrompt.onSignUp}>
                Sign up
              </button>
              <button type="button" className="btn btn--ghost" onClick={signUpPrompt.onDismiss}>
                Not now
              </button>
            </div>
          </aside>
        ) : null}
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
      {card ? <NewChallenger key={card.fighter.id} entry={card} count={{ at: shown + 1, of: cards.length }} onContinue={() => setShown((n) => n + 1)} /> : null}
    </>
  );
}
