// Every font the game ships goes out with its copyright notice and licence, and is recorded
// in ASSETS.md (review RA-12). The game's own art is code in this repo (SPEC.md), so the
// fonts are the only third-party assets in the build.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fontLicences } from '../vite.config';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
const fonts = Object.keys(pkg.dependencies).filter((name) => name.startsWith('@fontsource/'));

describe('font licences', () => {
  it('ships each font with its own OFL notice and licence text', () => {
    expect(fonts.length).toBeGreaterThan(0);
    const files = fontLicences();
    expect(files.map((f) => f.fileName)).toEqual(fonts.map((name) => `licenses/${name.replace('@fontsource/', '')}-OFL.txt`));
    for (const { source } of files) {
      expect(source).toMatch(/^Copyright .+ Project Authors/);
      expect(source).toContain('SIL OPEN FONT LICENSE Version 1.1');
    }
  });

  it('records each font, its version and licence in ASSETS.md', () => {
    const assets = readFileSync(join(root, 'ASSETS.md'), 'utf8');
    for (const name of fonts) {
      const installed = (JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')) as { version: string; license: string });
      expect(installed.license).toBe('OFL-1.1');
      expect(assets).toContain(`\`${name}\``);
      expect(assets).toContain(`licenses/${name.replace('@fontsource/', '')}-OFL.txt`);
    }
  });
});
