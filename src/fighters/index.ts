// The roster. Milestone 4 adds the remaining six fighters here.
import type { RosterEntry } from './rig';
import { nok, nokArt } from './nok';
import { rei, reiArt } from './rei';

export const ROSTER: readonly RosterEntry[] = Object.freeze([
  Object.freeze({ fighter: rei, art: reiArt }),
  Object.freeze({ fighter: nok, art: nokArt }),
]);

/**
 * Look up a fighter by an id that came from outside the code: the database, a URL or
 * storage. Returns undefined for an unknown id instead of throwing (review R6).
 */
export function findEntry(id: string): RosterEntry | undefined {
  return ROSTER.find((e) => e.fighter.id === id);
}

/** Look up a fighter by an id written in the code. Throws on an unknown id, which is a bug. */
export function entryById(id: string): RosterEntry {
  const entry = findEntry(id);
  if (!entry) throw new Error(`No fighter with id "${id}"`);
  return entry;
}
