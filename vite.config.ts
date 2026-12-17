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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), cspPlugin(env.VITE_SUPABASE_URL || undefined), secretKeyGuard()],
    build: {
      // Most of the bundle is the generated pixel art in src/pixel/data: eight fighters and eight
      // stages, about 245 kB raw and 56 kB gzipped, which the select screen shows all at once.
      // Supabase's auth and REST clients add about 140 kB raw and 35 kB gzipped (milestone 7).
      // The limit sits just above today's size, so a jump still warns.
      chunkSizeWarningLimit: 760,
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{ts,tsx}'],
    },
  };
});
