import { describe, expect, it } from 'vitest';
import { MAX_HEALTH } from './engine';
import { canPick, shownMoves, startRounds, step, type RoundEvent, type RoundState } from './round';
import type { Move } from './types';

const run = (state: RoundState, ...events: RoundEvent[]) => events.reduce(step, state);

/** One whole exchange from the intro: the player throws `mine`, the opponent `theirs`. */
function exchange(state: RoundState, mine: Move, theirs: Move): RoundState {
  return run(state, { type: 'begin' }, { type: 'pick', move: mine }, { type: 'opponentReady' }, { type: 'throw', opponent: theirs }, { type: 'revealed' });
}

describe('round flow', () => {
  it('starts in the intro with nothing picked', () => {
    const s = startRounds();
    expect(s).toMatchObject({ phase: 'intro', pick: null, opponentReady: false, last: null, throws: 0 });
    expect(canPick(s)).toBe(false);
  });

  it('ignores picks before the round starts (the prototype accepted them)', () => {
    const s = startRounds();
    expect(step(s, { type: 'pick', move: 'guard' })).toBe(s);
    expect(step(s, { type: 'timeout', move: 'guard' })).toBe(s);
    expect(step(s, { type: 'opponentReady' })).toBe(s);
  });

  it('locks the first pick and ignores any later one', () => {
    const s = run(startRounds(), { type: 'begin' }, { type: 'pick', move: 'guard' });
    expect(s.pick).toBe('guard');
    expect(canPick(s)).toBe(false);
    expect(step(s, { type: 'pick', move: 'strike' })).toBe(s);
    expect(step(s, { type: 'timeout', move: 'strike' })).toBe(s);
  });

  it('waits for both sides, in either order, before pumping', () => {
    const begun = step(startRounds(), { type: 'begin' });
    const playerFirst = run(begun, { type: 'pick', move: 'strike' });
    expect(playerFirst.phase).toBe('picking');
    expect(step(playerFirst, { type: 'opponentReady' }).phase).toBe('pumping');
    const botFirst = run(begun, { type: 'opponentReady' });
    expect(botFirst.phase).toBe('picking');
    expect(step(botFirst, { type: 'pick', move: 'strike' }).phase).toBe('pumping');
  });

  it('marks a timed-out pick as automatic', () => {
    const s = run(startRounds(), { type: 'begin' }, { type: 'timeout', move: 'grapple' }, { type: 'opponentReady' }, { type: 'throw', opponent: 'guard' });
    expect(s.last).toMatchObject({ player: 'grapple', opponent: 'guard', outcome: 'win', playerAuto: true });
  });

  it('waits for a late answer after the pump, then throws (ranked matches)', () => {
    const pumping = run(startRounds(), { type: 'begin' }, { type: 'pick', move: 'strike' }, { type: 'opponentReady' });
    const waiting = step(pumping, { type: 'stall' });
    expect(waiting.phase).toBe('awaiting');
    expect(shownMoves(waiting)).toEqual({ player: null, opponent: null });
    expect(canPick(waiting)).toBe(false);
    expect(step(waiting, { type: 'stall' })).toBe(waiting);
    expect(step(waiting, { type: 'pick', move: 'guard' })).toBe(waiting);
    const thrown = step(waiting, { type: 'throw', opponent: 'grapple' });
    expect(thrown).toMatchObject({ phase: 'reveal', throws: 1, last: { player: 'strike', opponent: 'grapple', outcome: 'win' } });
  });

  it('only stalls while pumping', () => {
    const begun = step(startRounds(), { type: 'begin' });
    expect(step(startRounds(), { type: 'stall' }).phase).toBe('intro');
    expect(step(begun, { type: 'stall' })).toBe(begun);
  });

  it('picks up a match part-way, counting the throws already made', () => {
    const played = exchange(exchange(startRounds(), 'guard', 'guard'), 'strike', 'grapple');
    const resumed = startRounds(played.match);
    expect(resumed).toMatchObject({ phase: 'intro', throws: 2, pick: null });
    expect(resumed.match.history).toHaveLength(2);
  });

  it('resolves each exchange exactly once', () => {
    const pumping = run(startRounds(), { type: 'begin' }, { type: 'pick', move: 'strike' }, { type: 'opponentReady' });
    const thrown = step(pumping, { type: 'throw', opponent: 'grapple' });
    expect(thrown.match.history).toHaveLength(1);
    expect(step(thrown, { type: 'throw', opponent: 'grapple' })).toBe(thrown);
    expect(thrown.throws).toBe(1);
  });

  it('replays a tie with no damage and the same round number', () => {
    const s = exchange(startRounds(), 'guard', 'guard');
    expect(s.phase).toBe('intro');
    expect(s.match).toMatchObject({ round: 1, playerHealth: MAX_HEALTH, opponentHealth: MAX_HEALTH });
    expect(s.throws).toBe(1);
  });

  it('goes through the impact after a decisive exchange, then to the next round', () => {
    const s = exchange(startRounds(), 'strike', 'grapple');
    expect(s.phase).toBe('impact');
    expect(s.match.opponentHealth).toBe(MAX_HEALTH - 1);
    const next = step(s, { type: 'impactDone' });
    expect(next.phase).toBe('intro');
    expect(next.match.round).toBe(2);
  });

  it('ends a 3–0 in the finisher, and ignores anything after that', () => {
    let s = startRounds();
    for (let i = 0; i < 3; i++) s = step(exchange(s, 'strike', 'grapple'), { type: 'impactDone' });
    expect(s.phase).toBe('finisher');
    expect(s.match.status).toBe('won');
    for (const e of [{ type: 'begin' }, { type: 'pick', move: 'guard' }, { type: 'impactDone' }, { type: 'revealed' }] as RoundEvent[]) expect(step(s, e)).toBe(s);
  });

  // SPEC milestone 6: a finisher fires on a perfect win and never on a 3–1 or 3–2.
  it.each([
    ['3–0', [['strike', 'grapple'], ['strike', 'grapple'], ['strike', 'grapple']], 'finisher'],
    ['3–0 with ties', [['strike', 'strike'], ['strike', 'grapple'], ['guard', 'guard'], ['strike', 'grapple'], ['strike', 'grapple']], 'finisher'],
    ['3–1', [['strike', 'guard'], ['strike', 'grapple'], ['strike', 'grapple'], ['strike', 'grapple']], 'over'],
    ['3–2', [['strike', 'guard'], ['strike', 'grapple'], ['strike', 'guard'], ['strike', 'grapple'], ['strike', 'grapple']], 'over'],
    ['0–3', [['strike', 'guard'], ['strike', 'guard'], ['strike', 'guard']], 'over'],
    ['2–3', [['strike', 'grapple'], ['strike', 'guard'], ['strike', 'grapple'], ['strike', 'guard'], ['strike', 'guard']], 'over'],
  ] as Array<[string, Array<[Move, Move]>, string]>)('ends a %s in %s', (_, script, phase) => {
    let s = startRounds();
    for (const [mine, theirs] of script) {
      s = exchange(s, mine, theirs);
      if (s.phase === 'impact') s = step(s, { type: 'impactDone' });
    }
    expect(s.match.status).not.toBe('playing');
    expect(s.phase).toBe(phase);
  });

  it('plays a full best-of-five with ties and both sides scoring', () => {
    let s = startRounds();
    const script: Array<[Move, Move]> = [
      ['strike', 'strike'], // tie
      ['strike', 'grapple'], // win 1-0
      ['guard', 'grapple'], // loss 1-1
      ['grapple', 'grapple'], // tie
      ['grapple', 'guard'], // win 2-1
      ['guard', 'strike'], // win 3-1
    ];
    for (const [mine, theirs] of script) {
      s = exchange(s, mine, theirs);
      if (s.phase === 'impact') s = step(s, { type: 'impactDone' });
    }
    expect(s.phase).toBe('over');
    expect(s.match).toMatchObject({ status: 'won', playerHealth: 2, opponentHealth: 0 });
    expect(s.throws).toBe(6);
  });
});

describe('what the screen may show (review R4)', () => {
  it('shows closed fists for both sides until the throw, at every step', () => {
    const states: RoundState[] = [];
    let s = startRounds();
    const events: RoundEvent[] = [{ type: 'begin' }, { type: 'opponentReady' }, { type: 'pick', move: 'guard' }];
    for (const e of events) {
      s = step(s, e);
      states.push(s);
    }
    expect(s.phase).toBe('pumping');
    for (const before of [startRounds(), ...states]) expect(shownMoves(before)).toEqual({ player: null, opponent: null });
  });

  it('reveals both moves from the throw until the next round begins', () => {
    const thrown = run(startRounds(), { type: 'begin' }, { type: 'pick', move: 'guard' }, { type: 'opponentReady' }, { type: 'throw', opponent: 'strike' });
    expect(shownMoves(thrown)).toEqual({ player: 'guard', opponent: 'strike' });
    const impact = step(thrown, { type: 'revealed' });
    expect(shownMoves(impact)).toEqual({ player: 'guard', opponent: 'strike' });
    const nextIntro = step(impact, { type: 'impactDone' });
    expect(shownMoves(nextIntro)).toEqual({ player: null, opponent: null });
  });

  it('never stores the opponent move before the throw', () => {
    const s = run(startRounds(), { type: 'begin' }, { type: 'opponentReady' });
    expect(Object.keys(s).sort()).toEqual(['auto', 'last', 'match', 'opponentReady', 'phase', 'pick', 'throws']);
    expect(s.last).toBeNull();
  });
});
