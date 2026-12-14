// Fighter records: the data the engine and screens read instead of hardcoding names.
import { describe, expect, it } from 'vitest';
import { PERSONALITIES, assertFairPersonality } from '../game/bots';
import type { SpecialKind } from '../game/fighter';
import { ROSTER, entryById, findEntry } from './index';

const HEX = /^#[0-9a-f]{6}$/i;
const KINDS: readonly SpecialKind[] = ['shockwave', 'burst', 'arc', 'rapid', 'slam', 'ground', 'lunge'];

describe('roster', () => {
  it('has unique ids and looks fighters up by id', () => {
    const ids = ROSTER.map((e) => e.fighter.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(entryById(id).fighter.id).toBe(id);
    expect(() => entryById('nobody')).toThrow();
  });

  it('looks up ids from outside the code without throwing (review R6)', () => {
    expect(findEntry('nok')?.fighter.name).toBe('Nok Chaiyo');
    for (const bad of ['nobody', '', 'REI', 'rei ', '__proto__', 'constructor']) expect(findEntry(bad)).toBeUndefined();
  });

  it.each(ROSTER.map((e) => [e.fighter.id, e.fighter] as const))('%s has a valid record', (_id, f) => {
    expect(f.name.trim()).not.toBe('');
    expect(f.art.trim()).not.toBe('');
    expect(f.stageId).toMatch(/^[a-z]+(-[a-z]+)*$/);
    for (const colour of Object.values(f.palette)) expect(colour).toMatch(HEX);
    expect(new Set(Object.values(f.palette)).size).toBe(4);
    expect(KINDS).toContain(f.special.kind);
    expect(f.special.color).toMatch(HEX);
    expect(f.finisher.label.trim()).not.toBe('');
    expect(f.finisher.durationMs).toBeGreaterThan(0);
    expect(Object.keys(PERSONALITIES)).toContain(f.personality);
    expect(() => assertFairPersonality(PERSONALITIES[f.personality])).not.toThrow();
    expect(Object.isFrozen(f)).toBe(true);
  });

  it('matches the spec for the first two starters', () => {
    const rei = entryById('rei').fighter;
    const nok = entryById('nok').fighter;
    expect([rei.name, rei.art, rei.stageId]).toEqual(['Rei Tamura', 'Shotokan Karate', 'hall-of-the-shrine']);
    expect([nok.name, nok.art, nok.stageId]).toEqual(['Nok Chaiyo', 'Muay Thai', 'rooftop-stadium']);
    expect([rei.special.label, rei.special.kind, rei.finisher.label]).toEqual(['Rising Sun', 'shockwave', 'Thousand Fists']);
    expect([nok.special.label, nok.special.kind, nok.finisher.label]).toEqual(['Eight Limbs', 'burst', 'Ruin of the Ram']);
    // "Rei, Nok and Ji-woo unlock after 2 wins, 3 wins and 4 wins respectively if not chosen first."
    expect(rei.unlock).toEqual({ kind: 'starter', winsIfNotChosen: 2 });
    expect(nok.unlock).toEqual({ kind: 'starter', winsIfNotChosen: 3 });
    // Striking arts lead with attacks.
    expect(rei.personality).toBe('striker');
    expect(nok.personality).toBe('striker');
  });
});
