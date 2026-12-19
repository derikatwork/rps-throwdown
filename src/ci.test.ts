// CI runs the end-to-end tests on the runner, with the browser in Playwright's container
// image. Its browsers only work with the matching @playwright/test release, so the two
// versions must agree. CI and `npm run e2e:ci` run the same script, so a local pass is a
// CI pass (review RA-1).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { devDependencies: Record<string, string> };
const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
const script = readFileSync(join(root, 'scripts/e2e-ci.sh'), 'utf8');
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
    expect(script).not.toMatch(/playwright install|--with-deps|install-deps|apt-get/);
  });

  it('runs the end-to-end tests through the same script as npm run e2e:ci', () => {
    const scripts = (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts;
    expect(scripts['e2e:ci']).toBe('scripts/e2e-ci.sh');
    expect(steps).toMatch(/^\s*run: scripts\/e2e-ci\.sh\s*$/m);
    expect(steps).not.toMatch(/npm run e2e\b(?!:)/);
  });

  it('gives the script the image for the pinned version when CI names none', () => {
    expect(script).toContain("require('./package.json').devDependencies['@playwright/test']");
    expect(script).toContain('mcr.microsoft.com/playwright:v${version}-noble');
  });
});

describe('secret scan (review RA-9)', () => {
  const scan = readFileSync(join(root, 'scripts/secret-scan.sh'), 'utf8');
  const hook = readFileSync(join(root, 'scripts/hooks/pre-commit'), 'utf8');
  const config = readFileSync(join(root, '.gitleaks.toml'), 'utf8');
  /** The secrets job, from its key to the next job's. */
  const job = /^ {2}secrets:\n([\s\S]*?)(?=^ {2}\S|(?![\s\S]))/m.exec(steps)?.[1] ?? '';

  it('runs in CI over the whole history, through the same script as npm run secrets', () => {
    const scripts = (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts;
    expect(scripts.secrets).toBe('scripts/secret-scan.sh');
    expect(job).toMatch(/^\s*(?:- )?run: scripts\/secret-scan\.sh\s*$/m);
    // A shallow clone would scan only the last commit.
    expect(job).toMatch(/fetch-depth: 0/);
    expect(scan).toContain('--log-opts="--all"');
  });

  it('scans only the staged changes before a commit, once the hook is on', () => {
    expect(hook).toContain('scripts/secret-scan.sh" --staged');
    expect(scan).toMatch(/--staged[\s\S]*git --pre-commit --staged/);
    expect((JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts.hooks).toBe('git config core.hooksPath scripts/hooks');
  });

  it('keeps the default rules and allows only Supabase publishable keys', () => {
    expect(config).toMatch(/useDefault = true/);
    const allowed = [...config.matchAll(/'''(.+?)'''/g)].map((m) => new RegExp(m[1]!));
    expect(allowed).toHaveLength(1);
    expect(allowed[0]!.test('sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH')).toBe(true);
    expect(allowed[0]!.test('sb_secret_0123456789abcdefghijkl')).toBe(false);
    expect(allowed[0]!.test('x sb_publishable_abc')).toBe(false);
    expect(config).not.toMatch(/^\s*paths\s*=/m);
  });
});

describe('database checks (review DB-2, DB-6)', () => {
  const scripts = (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts;

  it('run in CI: the tests, the rollbacks and the restore drill', () => {
    expect(scripts['test:rollback']).toBe('scripts/rollback-check.sh');
    expect(scripts['test:restore']).toBe('scripts/restore-check.sh');
    const order = ['test:db', 'test:rollback', 'test:restore'].map((name) => steps.search(new RegExp(`run: npm run ${name}\\s*$`, 'm')));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('give every migration a rollback with the same name', () => {
    const names = (dir: string) => readdirSync(join(root, dir)).filter((f) => f.endsWith('.sql')).sort();
    expect(names('supabase/rollbacks')).toEqual(names('supabase/migrations'));
  });
});
