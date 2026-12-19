// NEW CHALLENGER cards played one at a time over a screen: the result screen after a match
// that unlocked fighters, or the title for cards a reload cut short (review QA-6).
import { useEffect, useState, type ReactNode } from 'react';
import { findEntry } from '../fighters';
import type { RosterEntry } from '../fighters/rig';
import { CHALLENGER_GUARD_MS, NewChallenger } from './NewChallenger';

export type CardQueue = Readonly<{
  /** Every card in the queue, closed or not. */
  cards: readonly RosterEntry[];
  /** Whether the screen under the cards should be out of reach (inert). */
  holding: boolean;
  /** Whether every card has been closed. */
  finished: boolean;
  /** The open card, to render after the screen. */
  overlay: ReactNode;
}>;

/** The ids are read once, when the screen opens. `onSeen` runs as each card closes. */
export function useCardQueue(ids: readonly string[] | undefined, onSeen?: (id: string) => void): CardQueue {
  const [cards] = useState(() => (ids ?? []).map((id) => findEntry(id)).filter((e): e is RosterEntry => e !== undefined));
  const [shown, setShown] = useState(0);
  const card = cards[shown];
  // The screen stays out of reach for a moment after the last card closes, so the rest of
  // a double click doesn't land on a button under it (review DEV-2).
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (!settling) return;
    const id = window.setTimeout(() => setSettling(false), CHALLENGER_GUARD_MS);
    return () => window.clearTimeout(id);
  }, [settling]);
  const next = () => {
    if (card) onSeen?.(card.fighter.id);
    if (shown + 1 >= cards.length) setSettling(true);
    setShown((n) => n + 1);
  };
  return {
    cards,
    holding: card !== undefined || settling,
    finished: card === undefined,
    overlay: card ? <NewChallenger key={card.fighter.id} entry={card} count={{ at: shown + 1, of: cards.length }} onContinue={next} /> : null,
  };
}
