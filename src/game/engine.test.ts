import { describe, expect, it } from 'vitest';
import {
  MAX_HEALTH,
  autoMove,
  createMatch,
  isPerfect,
  matchResult,
  playExchange,
  playRound,
  simulateMatch,
  type MatchState,
  type SyncOpponent,
} from './engine';
import { seededRng } from './rng';
import { MOVES, type Exchange, type Move } from './types';

// Shorthand: W = player wins, L = player loses, T = tie.
const PLAY: Record<'W' | 'L' | 'T', [Move, Move]> = {
  W: ['strike', 'grapple'],
  L: ['strike', 'guard'],
  T: ['strike', 'strike'],
};
function play(sequence: string, from: MatchState = createMatch()): MatchState {
  let s = from;
  for (const c of sequence) {
    const [p, o] = PLAY[c as 'W' | 'L' | 'T'];
    s = playExchange(s, p, o);
  }
  return s;
}

describe('a new match', () => {
  it('starts at round 1 with full health on both sides', () => {
    const s = createMatch();
    expect(s).toMatchObject({ round: 1, playerHealth: 3, opponentHealth: 3, status: 'playing' });
    expect(s.history).toEqual([]);
  });
});

describe('round scoring', () => {
  it('a won round shatters one of the opponent’s segments and advances the round', () => {
    const s = play('W');
    expect(s).toMatchObject({ round: 2, playerHealth: 3, opponentHealth: 2, status: 'playing' });
  });

  it('a lost round shatters one of the player’s segments and advances the round', () => {
    const s = play('L');
    expect(s).toMatchObject({ round: 2, playerHealth: 2, opponentHealth: 3, status: 'playing' });
  });

  it('records every exchange with its outcome, oldest first', () => {
    const s = play('WLT');
    expect(s.history.map((e) => e.outcome)).toEqual(['win', 'loss', 'tie']);
  });

  it('first to three wins the match', () => {
    expect(play('WWW').status).toBe('won');
    expect(play('LLL').status).toBe('lost');
  });

  it('is best of five: 3–2 takes all five rounds', () => {
    const s = play('WLWLW');
    expect(s.status).toBe('won');
    expect(s.round).toBe(5);
    expect(matchResult(s)).toMatchObject({ roundsWon: 3, roundsLost: 2 });
  });

  it('keeps the round counter on the final round once the match ends', () => {
    expect(play('WWW').round).toBe(3);
  });

  it('refuses to play on after the match is over', () => {
    expect(() => play('W', play('WWW'))).toThrow(/over/);
  });

  it('never mutates the previous state', () => {
    const before = play('W');
    const snapshot = JSON.stringify(before);
    play('LTW', before);
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(Object.isFrozen(before)).toBe(true);
    expect(Object.isFrozen(before.history)).toBe(true);
  });
});

describe('ties', () => {
  it('do no damage and do not advance the round counter', () => {
    const s = play('WT');
    expect(s).toMatchObject({ round: 2, playerHealth: 3, opponentHealth: 2 });
  });

  it('are replayed: a run of ties leaves the round where it was', () => {
    const s = play('LTTTT');
    expect(s).toMatchObject({ round: 2, playerHealth: 2, opponentHealth: 3, status: 'playing' });
    expect(s.history).toHaveLength(5);
  });

  it('happen for every matching pair of moves', () => {
    for (const m of MOVES) expect(playExchange(createMatch(), m, m).history[0]?.outcome).toBe('tie');
  });
});

describe('the perfect-score condition', () => {
  it('a 3–0 win is perfect and lands the finisher', () => {
    const s = play('WWW');
    expect(isPerfect(s)).toBe(true);
    expect(matchResult(s)).toEqual({ result: 'win', roundsWon: 3, roundsLost: 0, perfect: true, finisherLanded: true });
  });

  it('ties do not break a perfect', () => {
    const s = play('TWTTWTW');
    expect(s.playerHealth).toBe(MAX_HEALTH);
    expect(isPerfect(s)).toBe(true);
  });

  it('a 3–1 win is not perfect', () => {
    const s = play('WLWW');
    expect(s.status).toBe('won');
    expect(isPerfect(s)).toBe(false);
    expect(matchResult(s)).toMatchObject({ perfect: false, finisherLanded: false });
  });

  it('a 3–2 win is not perfect', () => {
    expect(isPerfect(play('LLWWW'))).toBe(false);
  });

  it('a loss is never perfect, even 0–3', () => {
    expect(isPerfect(play('LLL'))).toBe(false);
  });

  it('a match still being played has no result yet', () => {
    expect(isPerfect(play('WW'))).toBe(false);
    expect(() => matchResult(play('WW'))).toThrow(/still/);
  });
});

describe('the pick timer', () => {
  it('throws a random move for the player and marks it as automatic', () => {
    const rng = seededRng(5);
    const seen = new Set<Move>();
    for (let i = 0; i < 100; i++) seen.add(autoMove(rng));
    expect(seen).toEqual(new Set(MOVES));

    const s = playExchange(createMatch(), autoMove(seededRng(5)), 'guard', { playerAuto: true });
    expect(s.history[0]?.playerAuto).toBe(true);
    expect(play('W').history[0]?.playerAuto).toBe(false);
  });
});

describe('the round loop', () => {
  it('asks the opponent first, from completed exchanges only, then takes the player’s pick', () => {
    const calls: string[] = [];
    const seenLengths: number[] = [];
    const opponent: SyncOpponent = {
      chooseMove(history: readonly Exchange[]) {
        calls.push('opponent');
        seenLengths.push(history.length);
        return 'guard';
      },
    };
    let s = createMatch();
    for (let i = 0; i < 3; i++) {
      s = playRound(s, opponent, () => {
        calls.push('player');
        return 'grapple';
      });
    }
    expect(calls).toEqual(['opponent', 'player', 'opponent', 'player', 'opponent', 'player']);
    expect(seenLengths).toEqual([0, 1, 2]);
  });

  it('simulates a whole match to a result', () => {
    const s = simulateMatch({ chooseMove: () => 'grapple' }, () => 'strike');
    expect(s.status).toBe('won');
    expect(isPerfect(s)).toBe(true);
  });

  it('gives up instead of looping forever on endless ties', () => {
    expect(() => simulateMatch({ chooseMove: () => 'strike' }, () => 'strike', 50)).toThrow(/No result/);
  });
});
