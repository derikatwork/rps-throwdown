// Commitments (design decision D4). The server decides the bot's move for each throw
// before it sees the player's pick, and sends a seal of that move ahead of the pick:
// SHA-256 over the match id, the throw number, the move and a random nonce. It reveals
// the move and nonce with the result, and the browser recomputes the seal, which proves
// the bot didn't change its move after the pick arrived.
import type { Move } from './types.ts';

/** 16 random bytes as 32 hex digits. */
export function randomNonce(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export async function commitment(matchId: string, n: number, move: Move, nonce: string): Promise<string> {
  const data = new TextEncoder().encode(`${matchId}:${n}:${move}:${nonce}`);
  return toHex(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', data)));
}

/** True when `move` and `nonce` are what the seal for throw `n` promised. */
export async function verifyCommitment(seal: string, matchId: string, n: number, move: Move, nonce: string): Promise<boolean> {
  return (await commitment(matchId, n, move, nonce)) === seal;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
