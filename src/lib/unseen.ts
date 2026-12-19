// NEW CHALLENGER cards a player hasn't closed yet (review QA-6). The server records an
// unlock as the match ends; the cards play on the result screen. If the tab reloads or
// closes first, the cards left over play on the title next time, in this browser.
import { isFighterId, type FighterId } from '../game/roster';

const keyFor = (userId: string) => `rps-throwdown:unseen:${userId}`;

function read(userId: string): FighterId[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(keyFor(userId)) ?? '[]');
    return Array.isArray(raw) ? [...new Set(raw.filter(isFighterId))] : [];
  } catch {
    return []; // storage blocked or garbled: nothing to replay
  }
}

function write(userId: string, ids: readonly FighterId[]): void {
  try {
    if (ids.length === 0) window.localStorage.removeItem(keyFor(userId));
    else window.localStorage.setItem(keyFor(userId), JSON.stringify(ids));
  } catch {
    // storage blocked: the cards just won't replay
  }
}

/** The cards still to play for this player, of the fighters they own. */
export function unseenCards(userId: string, owned: readonly string[]): FighterId[] {
  return read(userId).filter((id) => owned.includes(id));
}

/** Fighters a match just unlocked: their cards are owed until closed. */
export function oweCards(userId: string, ids: readonly string[]): void {
  write(userId, [...new Set([...read(userId), ...ids.filter(isFighterId)])]);
}

/** A card the player closed. */
export function cardSeen(userId: string, id: string): void {
  write(userId, read(userId).filter((x) => x !== id));
}
