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

  // The roster table in SPEC.md: name, art, home stage, special, finisher, unlock rule,
  // and the CPU personality from the personality table.
  const SPEC = [
    ['rei', 'Rei Tamura', 'Shotokan Karate', 'hall-of-the-shrine', 'Rising Sun', 'shockwave', 'Thousand Fists', { kind: 'starter', winsIfNotChosen: 2 }, 'striker'],
    ['nok', 'Nok Chaiyo', 'Muay Thai', 'rooftop-stadium', 'Eight Limbs', 'burst', 'Ruin of the Ram', { kind: 'starter', winsIfNotChosen: 3 }, 'striker'],
    ['jiwoo', 'Ji-woo Han', 'Taekwondo', 'neon-district', 'Thunder Axe', 'arc', 'Storm of Nine', { kind: 'starter', winsIfNotChosen: 4 }, 'striker'],
    ['ana', 'Ana Beatriz Vilar', 'Capoeira', 'beach-at-sundown', 'Ginga Reversal', 'arc', 'Wheel of the Moon', { kind: 'totalWins', n: 5 }, 'evasive'],
    ['meilin', 'Mei Lin Fok', 'Wing Chun', 'harbour-loft', 'Chain Punch', 'rapid', 'Centerline Collapse', { kind: 'perfectWins', n: 1 }, 'structure'],
    ['dmitri', 'Dmitri Volkov', 'Judo', 'tatami-hall', 'Tenchi Throw', 'slam', 'Mountain Falls', { kind: 'winStreak', n: 3 }, 'grappler'],
    ['tetsuya', 'Ozeki Tetsuya', 'Sumo', 'the-dohyo', 'Tsuppari Wall', 'ground', 'Immovable', { kind: 'finishersLanded', n: 5 }, 'pressure'],
    ['ravi', 'Ravi Menon', 'Kalaripayattu', 'backwater-temple', 'Serpent Strike', 'lunge', 'Coil of the Serpent', { kind: 'beatAll' }, 'grappler'],
  ] as const;

  it('has all eight fighters from the spec, starters first', () => {
    expect(ROSTER.map((e) => e.fighter.id)).toEqual(SPEC.map((row) => row[0]));
    expect(ROSTER.filter((e) => e.fighter.unlock.kind === 'starter').map((e) => e.fighter.id)).toEqual(['rei', 'nok', 'jiwoo']);
  });

  it.each(SPEC)('%s matches the spec', (id, name, art, stageId, special, kind, finisher, unlock, personality) => {
    const f = entryById(id).fighter;
    expect([f.name, f.art, f.stageId]).toEqual([name, art, stageId]);
    expect([f.special.label, f.special.kind, f.finisher.label]).toEqual([special, kind, finisher]);
    expect(f.unlock).toEqual(unlock);
    expect(f.personality).toBe(personality);
  });

  it('gives every fighter a short name from their full name, for the HUD on a phone', () => {
    expect(ROSTER.map((e) => e.fighter.shortName)).toEqual(['Rei', 'Nok', 'Ji-woo', 'Ana', 'Mei Lin', 'Dmitri', 'Tetsuya', 'Ravi']);
    for (const { fighter } of ROSTER) expect(fighter.name.split(' ')).toEqual(expect.arrayContaining(fighter.shortName.split(' ')));
  });

  it('gives every fighter a different home stage and a different look', () => {
    expect(new Set(ROSTER.map((e) => e.fighter.stageId)).size).toBe(ROSTER.length);
    expect(new Set(ROSTER.map((e) => JSON.stringify(e.fighter.palette))).size).toBe(ROSTER.length);
  });
});
