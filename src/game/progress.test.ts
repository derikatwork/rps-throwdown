import { describe, expect, it } from 'vitest';
import { ROSTER_IDS, ROSTER_RULES } from './roster';
import { BEAT_ALL, NO_STATS, unlockCondition, unlockProgress, winRate, type PlayerStats } from './progress';

const stats = (s: Partial<PlayerStats>): PlayerStats => ({ ...NO_STATS, ...s });

describe('unlockCondition', () => {
  it('says what each fighter asks for, in plain language', () => {
    const said = Object.fromEntries(ROSTER_IDS.map((id) => [id, unlockCondition(ROSTER_RULES[id].unlock)]));
    expect(said).toEqual({
      rei: 'Win 2 matches',
      nok: 'Win 3 matches',
      jiwoo: 'Win 4 matches',
      ana: 'Win 5 matches',
      meilin: 'Win a perfect match (no round lost)',
      dmitri: 'Win 3 matches in a row',
      tetsuya: 'Land 5 finishers',
      ravi: 'Beat every other fighter at least once',
    });
  });

  it('reads well at other counts', () => {
    expect(unlockCondition({ kind: 'totalWins', n: 1 })).toBe('Win a match');
    expect(unlockCondition({ kind: 'perfectWins', n: 2 })).toBe('Win 2 perfect matches (no round lost)');
    expect(unlockCondition({ kind: 'finishersLanded', n: 1 })).toBe('Land a finisher');
  });
});

describe('unlockProgress', () => {
  it('counts toward each countable condition', () => {
    const s = stats({ wins: 2, perfects: 1, finishers: 1, bestStreak: 2, currentStreak: 1, fightersBeaten: 3 });
    const text = (id: (typeof ROSTER_IDS)[number]) => unlockProgress(ROSTER_RULES[id].unlock, s)?.text ?? null;
    expect(text('nok')).toBe('2 of 3 wins');
    expect(text('ana')).toBe('2 of 5 wins');
    expect(text('meilin')).toBeNull(); // one perfect win: nothing to count
    expect(text('dmitri')).toBe('1 of 3 in a row'); // the run now, not the best run
    expect(text('tetsuya')).toBe('1 of 5 finishers');
    expect(text('ravi')).toBe(`3 of ${BEAT_ALL} fighters beaten`);
  });

  it('never shows more than the condition needs, or less than nothing', () => {
    expect(unlockProgress({ kind: 'totalWins', n: 5 }, stats({ wins: 9 }))).toEqual({ have: 5, need: 5, text: '5 of 5 wins' });
    expect(unlockProgress({ kind: 'totalWins', n: 5 }, stats({ wins: -1 }))?.have).toBe(0);
  });

  it('starts from nothing for a player with no matches', () => {
    expect(unlockProgress({ kind: 'starter', winsIfNotChosen: 2 }, NO_STATS)?.text).toBe('0 of 2 wins');
    expect(unlockProgress({ kind: 'totalWins', n: 1 }, NO_STATS)?.text).toBe('0 of 1 win');
    expect(unlockProgress({ kind: 'beatAll' }, NO_STATS)?.text).toBe('0 of 7 fighters beaten');
  });

  it('beating every other fighter means every fighter but your own', () => {
    expect(BEAT_ALL).toBe(7);
  });
});

describe('winRate', () => {
  it('is a whole percentage, and absent before the first match', () => {
    expect(winRate(NO_STATS)).toBeNull();
    expect(winRate(stats({ wins: 2, losses: 1 }))).toBe(67);
    expect(winRate(stats({ wins: 0, losses: 4 }))).toBe(0);
    expect(winRate(stats({ wins: 5, losses: 0 }))).toBe(100);
  });

  it('shows 100% only with no losses and 0% only with no wins (review QA-3)', () => {
    expect(winRate(stats({ wins: 999, losses: 1 }))).toBe(99);
    expect(winRate(stats({ wins: 1, losses: 999 }))).toBe(1);
    expect(winRate(stats({ wins: 199, losses: 1 }))).toBe(99);
    expect(winRate(stats({ wins: 1, losses: 1 }))).toBe(50);
  });
});
