import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadEnv } from 'vite';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { findSecretKeys } from './src/lib/keys.ts';

/**
 * Content-Security-Policy for the built app (review R5). Everything the game loads is its own:
 * scripts, styles and self-hosted fonts. The one outside address it may talk to is the
 * Supabase project in VITE_SUPABASE_URL, for sign-in, the player's own rows and the play
 * function. frame-ancestors only works as an HTTP header, so it belongs in the hosting config.
 */
export function contentSecurityPolicy(supabaseUrl?: string): string {
  const connect = ["'self'"];
  if (supabaseUrl) connect.push(new URL(supabaseUrl).origin);
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${connect.join(' ')}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
}

/**
 * Headers for every page the game serves (review SEC-4, milestone 8's R3). frame-ancestors and
 * X-Frame-Options stop another site framing the game, where a visitor could be tricked into
 * clicking through the account page; nosniff stops a browser reading a file as another type.
 * Browsers ignore frame-ancestors in a <meta> policy, so it has to be a header. A header policy
 * adds to the page's own rather than replacing it, so this one says nothing else.
 *
 * The dev server and vite preview send these. So do the static-host configs, public/_headers
 * (Netlify) and vercel.json; src/headers.test.ts checks that they match this list.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
};

/**
 * Addresses the game answers at besides `/`, each served index.html (milestone 8's Q6). The
 * dev server and vite preview do that for any path; a static host needs a rule for each, in
 * public/_redirects and vercel.json.
 */
export const APP_ROUTES = ['/account'] as const;

/** Build only: the dev server needs inline scripts and styles for hot reloading. */
function cspPlugin(supabaseUrl?: string): Plugin {
  return {
    name: 'rps-content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(supabaseUrl) }, injectTo: 'head-prepend' },
    ],
  };
}

/**
 * Build only: fail the build if any output file holds a secret Supabase key (SPEC.md, "Hard
 * rules"). Only the anon or publishable key may ship; a secret one bypasses row-level security.
 */
function secretKeyGuard(): Plugin {
  return {
    name: 'rps-secret-key-guard',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const [file, item] of Object.entries(bundle)) {
        const text = item.type === 'chunk' ? item.code : typeof item.source === 'string' ? item.source : new TextDecoder().decode(item.source);
        const at = findSecretKeys(text);
        if (at.length > 0) this.error(`${file} holds a secret Supabase key (at offset ${at.join(', ')}). Only the anon or publishable key may ship.`);
      }
    },
  };
}

/**
 * The licence of every font the game ships. The SIL Open Font License lets the fonts ship only
 * with their copyright notice and licence (OFL 1.1, condition 2), so each built font goes out
 * with its package's own LICENSE file, taken from the installed version (review RA-12).
 */
export function fontLicences(): { fileName: string; source: string }[] {
  const require = createRequire(import.meta.url);
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { dependencies: Record<string, string> };
  return Object.keys(pkg.dependencies)
    .filter((name) => name.startsWith('@fontsource/'))
    .map((name) => ({
      fileName: `licenses/${name.slice('@fontsource/'.length)}-OFL.txt`,
      source: readFileSync(require.resolve(`${name}/LICENSE`), 'utf8'),
    }));
}

/** Build only: put the font licences in the build, next to the fonts. */
function fontLicencePlugin(): Plugin {
  return {
    name: 'rps-font-licences',
    apply: 'build',
    generateBundle() {
      for (const { fileName, source } of fontLicences()) this.emitFile({ type: 'asset', fileName, source });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), cspPlugin(env.VITE_SUPABASE_URL || undefined), fontLicencePlugin(), secretKeyGuard()],
    server: { headers: { ...SECURITY_HEADERS } },
    preview: { headers: { ...SECURITY_HEADERS } },
    build: {
      // Most of the bundle is the generated pixel art in src/pixel/data: eight fighters and eight
      // stages, about 245 kB raw and 56 kB gzipped, which the select screen shows all at once.
      // Supabase's auth and REST clients add about 140 kB raw and 35 kB gzipped (milestone 7).
      // The limit sits just above today's size, so a jump still warns. 765 since the locked
      // silhouettes' rim (review ART-6) took the bundle to 760.0 kB.
      chunkSizeWarningLimit: 765,
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{ts,tsx}'],
      // `npm run coverage` (review QA-10). The generated pixel data is left out: it is data,
      // not code, and src/pixel/roster.test.ts checks it whole.
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/**/*.test.{ts,tsx}', 'src/pixel/data/**', 'src/**/*.d.ts'],
        reporter: ['text-summary', 'text'],
        reportsDirectory: 'coverage',
      },
    },
  };
});
