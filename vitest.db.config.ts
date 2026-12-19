// The database tests: npm run test:db, against the local stack (npx supabase start).
// They are kept out of `npm test` because they need the stack running.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['db/**/*.test.ts'],
    globalSetup: ['db/setup.ts'],
    setupFiles: ['db/cleanup.ts'],
    // Throws are rate-limited to one per 1.5 seconds, so a played match takes a while.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
