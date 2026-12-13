// Guard rails from SPEC.md: game logic is pure TypeScript with no React, and it
// never calls Math.random directly (randomness is always an injected, seeded rng).
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = dirname(fileURLToPath(import.meta.url));
const sources = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

describe('src/game purity', () => {
  it('has source files to check', () => {
    expect(sources).toEqual(expect.arrayContaining(['engine.ts', 'resolve.ts', 'bots.ts', 'rng.ts', 'types.ts']));
  });

  it.each(sources)('%s imports no React and touches no DOM', (file) => {
    const code = readFileSync(join(dir, file), 'utf8');
    expect(code).not.toMatch(/from ['"]react/);
    expect(code).not.toMatch(/\b(document|window)\./);
  });

  it.each(sources)('%s never calls Math.random', (file) => {
    expect(readFileSync(join(dir, file), 'utf8')).not.toMatch(/Math\.random\s*\(/);
  });
});
