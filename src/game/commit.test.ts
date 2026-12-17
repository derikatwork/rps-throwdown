import { describe, expect, it } from 'vitest';
import { commitment, randomNonce, verifyCommitment } from './commit';
import { MOVES } from './types';
import { cryptoRng } from './rng';

const MATCH = '6f1c3a52-6c0e-4f0b-9a55-2a8f0c4b7d11';

describe('commitments', () => {
  it('verifies the move and nonce that were sealed', async () => {
    const nonce = randomNonce();
    const seal = await commitment(MATCH, 3, 'guard', nonce);
    expect(seal).toMatch(/^[0-9a-f]{64}$/);
    expect(await verifyCommitment(seal, MATCH, 3, 'guard', nonce)).toBe(true);
  });

  it('fails if the move is swapped after the seal', async () => {
    const nonce = randomNonce();
    const seal = await commitment(MATCH, 1, 'strike', nonce);
    for (const other of MOVES.filter((m) => m !== 'strike')) expect(await verifyCommitment(seal, MATCH, 1, other, nonce)).toBe(false);
  });

  it('binds the seal to its match, its throw number and its nonce', async () => {
    const nonce = randomNonce();
    const seal = await commitment(MATCH, 2, 'grapple', nonce);
    expect(await verifyCommitment(seal, MATCH, 3, 'grapple', nonce)).toBe(false);
    expect(await verifyCommitment(seal, MATCH.replace('6f', '7f'), 2, 'grapple', nonce)).toBe(false);
    expect(await verifyCommitment(seal, MATCH, 2, 'grapple', randomNonce())).toBe(false);
  });

  it('draws fresh 128-bit nonces', () => {
    const seen = new Set(Array.from({ length: 200 }, randomNonce));
    expect(seen.size).toBe(200);
    for (const n of seen) expect(n).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('cryptoRng', () => {
  it('stays in [0, 1) and spreads across it', () => {
    const rng = cryptoRng();
    const draws = Array.from({ length: 5000 }, rng);
    expect(Math.min(...draws)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...draws)).toBeLessThan(1);
    const low = draws.filter((d) => d < 0.5).length / draws.length;
    expect(low).toBeGreaterThan(0.45);
    expect(low).toBeLessThan(0.55);
  });
});
