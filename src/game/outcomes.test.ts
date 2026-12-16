// The seeded matches e2e/finishers.spec.ts plays: replayed here against the real bot, in
// the order the arena asks it (its thinking delay, then its move, once per exchange), so
// a change to the bot or to newMatch that would change their scores fails here first.
import { describe, expect, it } from 'vitest';
import { OUTCOMES, SEED } from '../../e2e/outcomes';
import { newMatch } from '../App';
import { createMatch, isPerfect, matchResult, playExchange, roundsLost, roundsWon } from './engine';
import { startRounds, step } from './round';

describe('the seeded e2e matches', () => {
  it.each(Object.entries(OUTCOMES))('%s ends as it says', async (_, o) => {
    const m = newMatch(1, o.player, undefined, SEED);
    expect(m.opponent.fighter.id).toBe(o.opponent);
    expect(m.opponentHandle).toBe(o.handle);
    let state = createMatch();
    let rounds = startRounds();
    for (const mine of o.moves) {
      expect(state.status).toBe('playing');
      m.bot.thinkingDelayMs?.();
      const theirs = await m.bot.chooseMove(state.history);
      state = playExchange(state, mine, theirs);
      // The arena's round machine on the same throws.
      rounds = step(step(step(step(step(rounds, { type: 'begin' }), { type: 'pick', move: mine }), { type: 'opponentReady' }), { type: 'throw', opponent: theirs }), { type: 'revealed' });
      if (rounds.phase === 'impact') rounds = step(rounds, { type: 'impactDone' });
    }
    expect([roundsWon(state), roundsLost(state)]).toEqual(o.score);
    expect(isPerfect(state)).toBe(o.perfect);
    expect(matchResult(state)).toMatchObject({ result: 'win', perfect: o.perfect, finisherLanded: o.perfect });
    expect(rounds.phase).toBe(o.perfect ? 'finisher' : 'over');
  });

  it('gives a fresh match a fresh seed unless one is passed', () => {
    const a = newMatch(1, 'rei', undefined, SEED);
    const b = newMatch(2, 'rei', undefined, SEED);
    expect([a.opponent.fighter.id, a.opponentHandle]).toEqual([b.opponent.fighter.id, b.opponentHandle]);
    expect(a.rng()).toBe(b.rng());
  });
});
