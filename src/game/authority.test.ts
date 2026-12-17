// LocalAuthority: the browser-run opponent behind the RoundAuthority seam, for guests,
// unranked matches and the tests. It must commit to a move when the throw opens, before
// the pick, as the server does.
import { describe, expect, it } from 'vitest';
import { LocalAuthority } from './authority';
import type { Exchange, Move } from './types';

const tie: Exchange = { player: 'guard', opponent: 'guard', outcome: 'tie', playerAuto: false };

describe('LocalAuthority', () => {
  it('is never ranked', () => {
    expect(new LocalAuthority({ chooseMove: () => 'guard' }, () => 0).ranked).toBe(false);
  });

  it('chooses the move when the throw opens, before it sees the pick', async () => {
    const seen: (readonly Exchange[])[] = [];
    const authority = new LocalAuthority(
      {
        chooseMove: (history) => {
          seen.push(history);
          return 'grapple';
        },
      },
      () => 0,
    );
    await authority.open([]);
    expect(seen).toEqual([[]]);
    expect(await authority.play(1, 'strike', false)).toEqual({ opponent: 'grapple' });
    expect(seen).toHaveLength(1);
  });

  it('gives the same answer when asked again for the same throw', async () => {
    let calls = 0;
    const authority = new LocalAuthority({ chooseMove: (): Move => (calls++ === 0 ? 'strike' : 'guard') }, () => 0);
    await authority.open([]);
    const first = authority.play(1, 'guard', false);
    expect(authority.play(1, 'strike', false)).toBe(first);
    expect(await first).toEqual({ opponent: 'strike' });
  });

  it('refuses a throw that was never opened, or opened for another number', async () => {
    const authority = new LocalAuthority({ chooseMove: () => 'guard' }, () => 0);
    await expect(authority.play(1, 'strike', false)).rejects.toThrow(/never opened/);
    await authority.open([tie]);
    await expect(authority.play(1, 'strike', false)).rejects.toThrow(/never opened/);
    expect(await authority.play(2, 'strike', false)).toEqual({ opponent: 'guard' });
    // Each opening serves one throw.
    await expect(authority.play(3, 'strike', false)).rejects.toThrow(/never opened/);
  });

  it('still throws something when the opponent fails', async () => {
    const authority = new LocalAuthority(
      {
        chooseMove: () => {
          throw new Error('bot crashed');
        },
      },
      () => 0.99,
    );
    await authority.open([]);
    const { opponent } = await authority.play(1, 'strike', false);
    expect(['strike', 'guard', 'grapple']).toContain(opponent);
  });

  it("uses the opponent's thinking time, or none", () => {
    expect(new LocalAuthority({ chooseMove: () => 'guard', thinkingDelayMs: () => 420 }, () => 0).thinkingDelayMs()).toBe(420);
    expect(new LocalAuthority({ chooseMove: () => 'guard' }, () => 0).thinkingDelayMs()).toBe(0);
  });
});
