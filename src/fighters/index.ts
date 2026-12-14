// The roster: all eight fighters, starters first, in the spec's order.
import type { RosterEntry } from './rig';
import { ana, anaArt } from './ana';
import { dmitri, dmitriArt } from './dmitri';
import { jiwoo, jiwooArt } from './jiwoo';
import { meilin, meilinArt } from './meilin';
import { nok, nokArt } from './nok';
import { ravi, raviArt } from './ravi';
import { rei, reiArt } from './rei';
import { tetsuya, tetsuyaArt } from './tetsuya';

export const ROSTER: readonly RosterEntry[] = Object.freeze([
  Object.freeze({ fighter: rei, art: reiArt }),
  Object.freeze({ fighter: nok, art: nokArt }),
  Object.freeze({ fighter: jiwoo, art: jiwooArt }),
  Object.freeze({ fighter: ana, art: anaArt }),
  Object.freeze({ fighter: meilin, art: meilinArt }),
  Object.freeze({ fighter: dmitri, art: dmitriArt }),
  Object.freeze({ fighter: tetsuya, art: tetsuyaArt }),
  Object.freeze({ fighter: ravi, art: raviArt }),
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
