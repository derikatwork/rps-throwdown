// The local Supabase stack the account tests run against (npx supabase start). Its URL
// and publishable key come from .env.e2e, the same file the e2e build reads, so the tests
// and the game always talk to the same place.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function readEnvFile(path: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) env[m[1]!] = m[2]!;
  }
  return env;
}

const env = readEnvFile(join(root, '.env.e2e'));

export const STACK = Object.freeze({
  url: env.VITE_SUPABASE_URL ?? '',
  publishableKey: env.VITE_SUPABASE_ANON_KEY ?? '',
  /** Where the stack's test mail server shows sign-in emails. */
  mailUrl: 'http://127.0.0.1:54324',
});

/**
 * Whether the stack is up and takes .env.e2e's key. A stack that is up but refuses the
 * key is an error, not a skip: the tests would fail in confusing ways.
 */
export async function stackUp(): Promise<boolean> {
  let res: Response;
  try {
    res = await fetch(`${STACK.url}/auth/v1/settings`, { headers: { apikey: STACK.publishableKey }, signal: AbortSignal.timeout(3000) });
  } catch {
    return false;
  }
  if (res.status === 401) throw new Error(`The Supabase stack at ${STACK.url} refused the key in .env.e2e. Is it this project's stack?`);
  return res.ok;
}

/** In CI the stack must be up; on a laptop without it, the account tests are skipped. */
export const STACK_REQUIRED = Boolean(process.env.CI);
export const STACK_DOWN_REASON = 'The local Supabase stack is not running: start it with `npx supabase start`.';
