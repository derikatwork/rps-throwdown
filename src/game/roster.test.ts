// Three copies of the roster's rules must agree: src/game/roster.ts (what the play
// function uses), the fighter records (what the screens show) and the private.roster
// seed in the schema migration (what actually unlocks fighters).
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ROSTER } from '../fighters';
import type { UnlockRule } from './fighter';
import { ROSTER_IDS, ROSTER_RULES, STARTER_IDS, isFighterId } from './roster';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const migrations = join(root, 'supabase/migrations');
const schemaFile = readdirSync(migrations).find((f) => f.endsWith('_schema.sql'));

/** The rows of the `insert into private.roster` seed. */
function seededRoster(): { id: string; position: number; rule: string; n: number | null }[] {
  const sql = readFileSync(join(migrations, schemaFile!), 'utf8');
  const block = sql.match(/insert into private\.roster \(fighter_id, position, rule, n\) values([\s\S]*?);/);
  if (!block) throw new Error('No roster seed in the schema migration');
  return [...block[1]!.matchAll(/\('([a-z]+)', (\d+), '([A-Za-z]+)', (\d+|null)\)/g)].map((m) => ({
    id: m[1]!,
    position: Number(m[2]),
    rule: m[3]!,
    n: m[4] === 'null' ? null : Number(m[4]),
  }));
}

/** The SQL's (rule, n) for a TypeScript unlock rule. */
function asSql(rule: UnlockRule): { rule: string; n: number | null } {
  switch (rule.kind) {
    case 'starter':
      return { rule: 'starter', n: rule.winsIfNotChosen };
    case 'beatAll':
      return { rule: 'beatAll', n: null };
    default:
      return { rule: rule.kind, n: rule.n };
  }
}

describe('the roster', () => {
  it('lists the eight fighters in the same order as the screens', () => {
    expect(ROSTER.map((e) => e.fighter.id)).toEqual([...ROSTER_IDS]);
    expect(STARTER_IDS).toEqual(['rei', 'nok', 'jiwoo']);
  });

  it.each(ROSTER.map((e) => [e.fighter.id, e.fighter] as const))('%s has the same personality and unlock rule as its record', (id, f) => {
    expect(isFighterId(id)).toBe(true);
    const rules = ROSTER_RULES[id as keyof typeof ROSTER_RULES];
    expect(rules.personality).toBe(f.personality);
    expect(rules.unlock).toEqual(f.unlock);
  });

  it('makes exactly the three starters starters', () => {
    expect(ROSTER_IDS.filter((id) => ROSTER_RULES[id].unlock.kind === 'starter')).toEqual([...STARTER_IDS]);
  });

  it('matches the database seed, which is what actually grants unlocks', () => {
    const seed = seededRoster();
    expect(seed.map((r) => r.id)).toEqual([...ROSTER_IDS]);
    expect(seed.map((r) => r.position)).toEqual(ROSTER_IDS.map((_, i) => i + 1));
    for (const row of seed) {
      expect({ rule: row.rule, n: row.n }, row.id).toEqual(asSql(ROSTER_RULES[row.id as keyof typeof ROSTER_RULES].unlock));
    }
  });

  it('accepts only roster ids from outside the code', () => {
    for (const bad of ['', 'REI', 'rei ', 'nobody', '__proto__', 'constructor', 1, null, undefined, {}]) expect(isFighterId(bad)).toBe(false);
  });
});
