// Every page the game serves carries the framing and sniffing headers, and a static host
// serves the game at /account (milestone 8 review: SEC-4, R3 and Q6). The dev server and
// vite preview take their headers from vite.config.ts; the host configs are written out by
// hand, so this checks that they say the same.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import config, { APP_ROUTES, SECURITY_HEADERS } from '../vite.config';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');
const lines = (file: string) =>
  read(file)
    .split('\n')
    .map((line) => line.replace(/#.*/, '').trimEnd())
    .filter((line) => line.trim() !== '');

/** Netlify's _headers: a path at the start of a line, then its headers indented under it. */
function netlifyHeaders(): Record<string, Record<string, string>> {
  const byPath: Record<string, Record<string, string>> = {};
  let headers: Record<string, string> | undefined;
  for (const line of lines('public/_headers')) {
    if (!/^\s/.test(line)) {
      headers = byPath[line.trim()] = {};
      continue;
    }
    if (!headers) throw new Error(`public/_headers: a header before any path: ${line}`);
    const at = line.indexOf(':');
    headers[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return byPath;
}

interface Vercel {
  outputDirectory: string;
  rewrites: { source: string; destination: string }[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
}
const vercel = JSON.parse(read('vercel.json')) as Vercel;

describe('security headers', () => {
  it('stop framing and sniffing, and add nothing else to the page’s own policy', () => {
    expect(SECURITY_HEADERS).toEqual({
      'Content-Security-Policy': "frame-ancestors 'none'",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
    });
  });

  it('are sent by the dev server and by vite preview', () => {
    const resolved = typeof config === 'function' ? config({ mode: 'test', command: 'serve' }) : config;
    if (resolved instanceof Promise) throw new Error('vite.config.ts should not be async');
    expect(resolved.server?.headers).toEqual(SECURITY_HEADERS);
    expect(resolved.preview?.headers).toEqual(SECURITY_HEADERS);
  });

  it('are the same in Netlify’s _headers, for every path', () => {
    expect(netlifyHeaders()).toEqual({ '/*': SECURITY_HEADERS });
  });

  it('are the same in vercel.json, for every path', () => {
    const [every, ...others] = vercel.headers;
    expect(others).toEqual([]);
    expect(every?.source).toBe('/(.*)');
    expect(Object.fromEntries((every?.headers ?? []).map(({ key, value }) => [key, value]))).toEqual(SECURITY_HEADERS);
  });
});

describe('the game’s own addresses', () => {
  it('are served index.html by Netlify', () => {
    expect(lines('public/_redirects').map((line) => line.trim().split(/\s+/))).toEqual(
      APP_ROUTES.map((route) => [route, '/index.html', '200']),
    );
  });

  it('are served index.html by Vercel, from the build Vite writes', () => {
    expect(vercel.rewrites).toEqual(APP_ROUTES.map((source) => ({ source, destination: '/index.html' })));
    expect(vercel.outputDirectory).toBe('dist');
  });

  it('include every address the app pushes', () => {
    // App.tsx builds the account address from the base path; the routes above are that list.
    const app = read('src/App.tsx');
    const pushed = [...app.matchAll(/const \w+_PATH = `\$\{HOME_PATH\}([a-z-]+)`/g)].map((m) => `/${m[1]}`);
    expect(pushed).toEqual([...APP_ROUTES]);
  });
});
