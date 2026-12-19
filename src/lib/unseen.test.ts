import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cardSeen, oweCards, unseenCards } from './unseen';

/** The part of Storage the store uses, over a Map. */
function fakeStorage() {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, String(v)),
    removeItem: (k: string) => void items.delete(k),
    clear: () => items.clear(),
  };
}

describe('unseen unlock cards (review QA-6)', () => {
  beforeEach(() => vi.stubGlobal('window', { localStorage: fakeStorage() }));
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the cards a match owes until each is closed', () => {
    oweCards('u1', ['nok', 'meilin', 'dmitri']);
    expect(unseenCards('u1', ['rei', 'nok', 'meilin', 'dmitri'])).toEqual(['nok', 'meilin', 'dmitri']);
    cardSeen('u1', 'nok');
    expect(unseenCards('u1', ['rei', 'nok', 'meilin', 'dmitri'])).toEqual(['meilin', 'dmitri']);
    cardSeen('u1', 'meilin');
    cardSeen('u1', 'dmitri');
    expect(unseenCards('u1', ['rei', 'nok', 'meilin', 'dmitri'])).toEqual([]);
    expect(window.localStorage.length).toBe(0);
  });

  it('keeps each player apart, and never repeats a card', () => {
    oweCards('u1', ['nok']);
    oweCards('u1', ['nok', 'ravi']);
    oweCards('u2', ['jiwoo']);
    expect(unseenCards('u1', ['nok', 'ravi', 'jiwoo'])).toEqual(['nok', 'ravi']);
    expect(unseenCards('u2', ['nok', 'ravi', 'jiwoo'])).toEqual(['jiwoo']);
  });

  it('plays only fighters the player owns, and ignores anything else in storage', () => {
    window.localStorage.setItem('rps-throwdown:unseen:u1', JSON.stringify(['nok', 'not-a-fighter', 7, 'ravi']));
    expect(unseenCards('u1', ['rei', 'nok'])).toEqual(['nok']);
    window.localStorage.setItem('rps-throwdown:unseen:u1', '{garbled');
    expect(unseenCards('u1', ['rei', 'nok'])).toEqual([]);
  });

  it('carries on when storage is blocked', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('SecurityError');
        },
        setItem: () => {
          throw new Error('SecurityError');
        },
        removeItem: () => {
          throw new Error('SecurityError');
        },
      },
    });
    expect(() => oweCards('u1', ['nok'])).not.toThrow();
    expect(unseenCards('u1', ['nok'])).toEqual([]);
  });
});
