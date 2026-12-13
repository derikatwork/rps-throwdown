import { describe, expect, it } from 'vitest';
import { pickOne, randomInt, seededRng } from './rng';

describe('seeded rng', () => {
  it('replays the same sequence for the same seed', () => {
    const a = seededRng(42), b = seededRng(42);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });

  it('gives different sequences for different seeds', () => {
    const a = seededRng(1), b = seededRng(2);
    expect([a(), a(), a()]).not.toEqual([b(), b(), b()]);
  });

  it('stays in [0, 1)', () => {
    const r = seededRng(7);
    for (let i = 0; i < 10000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('randomInt includes both ends', () => {
    const r = seededRng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(randomInt(r, 1, 4));
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });

  it('pickOne refuses an empty list', () => {
    expect(() => pickOne(seededRng(1), [])).toThrow();
  });
});
