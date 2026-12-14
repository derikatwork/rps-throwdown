// CI runs the end-to-end tests inside Playwright's container image. Its browsers only
// work with the matching @playwright/test release, so the two versions must agree.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { devDependencies: Record<string, string> };
const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
/** The workflow without its comments, so explanations don't trip the checks. */
const steps = ci
  .split('\n')
  .filter((line) => !line.trim().startsWith('#'))
  .join('\n');

describe('CI', () => {
  it('pins @playwright/test to an exact version', () => {
    expect(pkg.devDependencies['@playwright/test']).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('runs the end-to-end tests in the Playwright image for that version', () => {
    const images = [...steps.matchAll(/mcr\.microsoft\.com\/playwright:v([\d.]+)-/g)].map((m) => m[1]);
    expect(images).toEqual([pkg.devDependencies['@playwright/test']]);
  });

  it('never installs browsers or system packages with apt', () => {
    expect(steps).not.toMatch(/--with-deps|install-deps|apt-get/);
  });
});
