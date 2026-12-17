// The account page checks every row it reads before drawing it (as profile.ts does):
// unknown fighters and malformed values are dropped or zeroed, never drawn.
import { describe, expect, it } from 'vitest';
import { toRecent, toRecords } from './account';
import { toStats } from './profile';

const match = {
  seq: 41,
  played_at: '2026-12-17T10:00:00Z',
  fighter_id: 'rei',
  opponent_fighter_id: 'ana',
  opponent_handle: 'IronCrane_47',
  result: 'win',
  rounds_won: 3,
  rounds_lost: 0,
  perfect: true,
  forfeit: false,
};

describe('toRecords', () => {
  it('keeps known fighters and whole, non-negative counts', () => {
    expect(
      toRecords([
        { fighter_id: 'rei', played: 4, won: 3, perfects: 1 },
        { fighter_id: 'ghost', played: 9, won: 9, perfects: 9 },
        { fighter_id: 'nok', played: -2, won: 1.5, perfects: '7' },
        null,
      ]),
    ).toEqual([
      { fighterId: 'rei', played: 4, won: 3, perfects: 1 },
      { fighterId: 'nok', played: 0, won: 0, perfects: 0 },
    ]);
    expect(toRecords(null)).toEqual([]);
    expect(toRecords({ fighter_id: 'rei' })).toEqual([]);
  });
});

describe('toRecent', () => {
  it('reads a match', () => {
    expect(toRecent([match])).toEqual([
      {
        seq: 41,
        playedAt: '2026-12-17T10:00:00Z',
        fighterId: 'rei',
        opponentId: 'ana',
        opponentHandle: 'IronCrane_47',
        result: 'win',
        roundsWon: 3,
        roundsLost: 0,
        perfect: true,
        forfeit: false,
      },
    ]);
  });

  it('drops a match with an unknown fighter, an unknown result or a missing date or handle', () => {
    for (const bad of [{ fighter_id: 'ghost' }, { opponent_fighter_id: '<img>' }, { result: 'draw' }, { played_at: null }, { opponent_handle: 7 }]) {
      expect(toRecent([{ ...match, ...bad }])).toEqual([]);
    }
    expect(toRecent('nope')).toEqual([]);
  });

  it('counts a perfect or a forfeit only when the row says true', () => {
    const [m] = toRecent([{ ...match, perfect: 'yes', forfeit: 1 }]);
    expect(m).toMatchObject({ perfect: false, forfeit: false });
  });
});

describe('toStats', () => {
  it('gives a player with no row a blank record', () => {
    expect(toStats(null)).toEqual({ wins: 0, losses: 0, perfects: 0, finishers: 0, bestStreak: 0, currentStreak: 0, fightersBeaten: 0 });
  });

  it('reads the row and zeroes anything that is not a count', () => {
    expect(toStats({ wins: 5, losses: 2, perfects: 1, finishers: 1, best_streak: 3, current_streak: -1, fighters_beaten: 'x' })).toEqual({
      wins: 5,
      losses: 2,
      perfects: 1,
      finishers: 1,
      bestStreak: 3,
      currentStreak: 0,
      fightersBeaten: 0,
    });
  });
});
