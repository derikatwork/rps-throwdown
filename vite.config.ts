import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Content-Security-Policy for the built app (review R5). Everything the game loads is its own:
 * scripts, styles and self-hosted fonts. Milestone 7 adds the Supabase URL to connect-src.
 * frame-ancestors only works as an HTTP header, so it belongs in the hosting config.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

/** Build only: the dev server needs inline scripts and styles for hot reloading. */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'rps-content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
  build: {
    // Most of the bundle is the generated pixel art in src/pixel/data: eight fighters and eight
    // stages, about 245 kB raw and 56 kB gzipped, which the select screen shows all at once.
    // The limit sits just above today's size, so a jump still warns.
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{ts,tsx}'],
  },
});
