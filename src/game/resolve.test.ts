import { describe, expect, it } from 'vitest';
import { BEATS, counterTo, resolve } from './resolve';
import { MOVES, type Move, type Outcome } from './types';

describe('resolve', () => {
  const table: Array<[Move, Move, Outcome]> = [
    ['strike', 'strike', 'tie'],
    ['strike', 'guard', 'loss'],
    ['strike', 'grapple', 'win'],
    ['guard', 'strike', 'win'],
    ['guard', 'guard', 'tie'],
    ['guard', 'grapple', 'loss'],
    ['grapple', 'strike', 'loss'],
    ['grapple', 'guard', 'win'],
    ['grapple', 'grapple', 'tie'],
  ];

  it.each(table)('%s against %s is a %s', (mine, theirs, expected) => {
    expect(resolve(mine, theirs)).toBe(expected);
  });

  it('covers all nine combinations exactly once', () => {
    const pairs = new Set(table.map(([a, b]) => `${a}/${b}`));
    expect(pairs.size).toBe(9);
    for (const a of MOVES) for (const b of MOVES) expect(pairs.has(`${a}/${b}`)).toBe(true);
  });

  it('is symmetric: a win one way is a loss the other', () => {
    const flip: Record<Outcome, Outcome> = { win: 'loss', loss: 'win', tie: 'tie' };
    for (const a of MOVES) for (const b of MOVES) expect(resolve(b, a)).toBe(flip[resolve(a, b)]);
  });

  it('follows the spec: strike beats grapple, grapple beats guard, guard beats strike', () => {
    expect(BEATS).toEqual({ strike: 'grapple', grapple: 'guard', guard: 'strike' });
  });

  it('counterTo returns the move that beats the given one', () => {
    for (const m of MOVES) expect(resolve(counterTo(m), m)).toBe('win');
  });
});
