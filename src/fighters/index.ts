// The roster. Milestone 4 adds the remaining six fighters here.
import type { RosterEntry } from './rig';
import { nok, nokArt } from './nok';
import { rei, reiArt } from './rei';

export const ROSTER: readonly RosterEntry[] = Object.freeze([
  Object.freeze({ fighter: rei, art: reiArt }),
  Object.freeze({ fighter: nok, art: nokArt }),
]);

export function entryById(id: string): RosterEntry {
  const entry = ROSTER.find((e) => e.fighter.id === id);
  if (!entry) throw new Error(`No fighter with id "${id}"`);
  return entry;
}
