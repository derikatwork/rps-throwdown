// Helpers for the database tests (npm run test:db). They talk to the local stack the way
// a browser can: the public REST API and the play function, with the publishable key and
// a player's session token. The service role and direct SQL appear only where a test
// needs to set something up that no player could.
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { STACK } from '../e2e/stack.ts';

export const URL = STACK.url;
export const KEY = STACK.publishableKey;

/** The local stack's database container, named after project_id in supabase/config.jsonc. */
const DB_CONTAINER = 'supabase_db_rps-throwdown';

let serviceKeyCache: string | null = null;

/** Why a failed command failed: its own error output when it has some. */
export function commandFailure(e: unknown): string {
  const stderr = (e as { stderr?: unknown } | null)?.stderr;
  const text = typeof stderr === 'string' ? stderr : Buffer.isBuffer(stderr) ? stderr.toString('utf8') : '';
  return text.trim() || (e instanceof Error ? e.message : String(e));
}

/**
 * The stack's service-role key: from the environment, or asked of the Supabase CLI. Also
 * used by scripts/screenshots/run.mjs. A failure says why (review RA-2): the CLI needs
 * Docker to see the stack, so it fails anywhere Docker can't.
 */
export function serviceKey(cwd?: string): string {
  if (serviceKeyCache) return serviceKeyCache;
  const fromEnv = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (fromEnv) return (serviceKeyCache = fromEnv);
  let status: string;
  try {
    status = execFileSync('npx', ['supabase', 'status', '-o', 'env'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    throw new Error(
      `Couldn't get the local stack's service-role key from \`npx supabase status\`: ${commandFailure(e)}. ` +
        'Set SUPABASE_SERVICE_ROLE_KEY, or run where Docker can see the stack.',
    );
  }
  const line = status.split('\n').find((l) => l.startsWith('SERVICE_ROLE_KEY='));
  if (!line) throw new Error('`npx supabase status` gave no SERVICE_ROLE_KEY. Is the local stack running (npx supabase start)?');
  return (serviceKeyCache = line.slice('SERVICE_ROLE_KEY='.length).replace(/^"|"$/g, ''));
}

/**
 * Run SQL as the database owner, for set-up a player could never do (such as ageing a match).
 * As `supabase_admin`, the local stack's superuser, it can also change Supabase Auth's own
 * tables, which belong to Auth's role and not the owner.
 */
export function sql(query: string, user: 'postgres' | 'supabase_admin' = 'postgres'): string {
  return execFileSync('docker', ['exec', DB_CONTAINER, 'psql', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tAc', query], { encoding: 'utf8' }).trim();
}

/** As sql(), without waiting: for a transaction that holds a lock while a test acts. */
export async function sqlAsync(query: string): Promise<string> {
  const { stdout } = await promisify(execFile)('docker', ['exec', DB_CONTAINER, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tAc', query], { encoding: 'utf8' });
  return stdout.trim();
}

export type Reply = { status: number; body: unknown; text: string };

async function reply(res: Response): Promise<Reply> {
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, text };
}

const headers = (token: string | null, apikey = KEY) => ({
  apikey,
  'content-type': 'application/json',
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

/** The REST API as a player (with their token) or as a visitor (null). */
export async function rest(path: string, token: string | null, init: RequestInit = {}): Promise<Reply> {
  const res = await fetch(`${URL}/rest/v1/${path}`, { ...init, headers: { ...headers(token), ...(init.headers as Record<string, string> | undefined) } });
  return reply(res);
}

export const rpc = (name: string, args: Record<string, unknown>, token: string | null) =>
  rest(`rpc/${name}`, token, { method: 'POST', body: JSON.stringify(args) });

/** A database function as the play function calls it: with the service role. */
export async function asService(name: string, args: Record<string, unknown>): Promise<Reply> {
  const key = serviceKey();
  const res = await fetch(`${URL}/rest/v1/rpc/${name}`, { method: 'POST', headers: headers(key, key), body: JSON.stringify(args) });
  return reply(res);
}

/** The play Edge Function, as the browser calls it. */
export async function play(token: string | null, body: unknown): Promise<Reply> {
  const res = await fetch(`${URL}/functions/v1/play`, { method: 'POST', headers: headers(token), body: JSON.stringify(body) });
  return reply(res);
}

export type Player = Readonly<{ id: string; token: string; refreshToken: string; email: string; password: string; handle: string }>;

/** Digits that never fold into letters, so a test handle can't hit the word list. */
const SAFE = '2689';
const safeDigits = (n: number, width: number) => {
  let out = '';
  for (let i = 0; i < width; i++, n = Math.floor(n / 4)) out = SAFE[n % 4] + out;
  return out;
};
/**
 * This run's handles: a random prefix chosen once, then a counter, so two handles in one
 * run never collide, and runs collide only by a 1-in-262,144 chance (review DEV-10). Each
 * test file's accounts are deleted after it (db/cleanup.ts), so none pile up either.
 */
const RUN = safeDigits(Math.floor(Math.random() * 4 ** 9), 9);
let count = 0;
export function uniqueHandle(prefix = 'Qx'): string {
  const handle = `${prefix}_${RUN}${safeDigits(count++, 4)}`;
  if (handle.length > 16) throw new Error(`test handle prefix too long: ${prefix}`);
  return handle;
}

const created = new Set<string>();

/** Delete every account this test file made, with the service role. */
export async function deleteCreated(): Promise<void> {
  if (created.size === 0) return; // and no key needed, for a run without the stack
  const key = serviceKey();
  await Promise.all(
    [...created].map((id) => fetch(`${URL}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: headers(key, key) }).then((r) => r.body?.cancel())),
  );
  created.clear();
}

/**
 * A new account, signed in with its password. Email confirmations are on (review SEC-2),
 * so an account is made confirmed through Supabase Auth's admin API, as following the
 * emailed link would leave it; the same sign-up trigger makes its profile from the handle.
 */
export async function signUp(handle = uniqueHandle()): Promise<Player> {
  const email = `db-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = 'correct-horse-1';
  const key = serviceKey();
  const res = await fetch(`${URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: headers(key, key),
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { handle } }),
  });
  const made = await reply(res);
  const id = (made.body as { id?: string } | null)?.id;
  if (made.status !== 200 || !id) throw new Error(`sign-up failed: ${made.status} ${made.text.slice(0, 200)}`);
  created.add(id);
  const t = await authToken('password', { email, password });
  const body = t.body as { access_token?: string; refresh_token?: string };
  if (t.status !== 200 || !body.access_token || !body.refresh_token) throw new Error(`sign-in failed: ${t.status} ${t.text.slice(0, 200)}`);
  return Object.freeze({ id, token: body.access_token, refreshToken: body.refresh_token, email, password, handle });
}

/**
 * A new session for the player, signed in with a one-time code as the account page's
 * deletion does (review SEC-1). The admin API hands the code over instead of emailing it.
 */
export async function codeSession(p: Player): Promise<string> {
  const key = serviceKey();
  const link = await reply(
    await fetch(`${URL}/auth/v1/admin/generate_link`, { method: 'POST', headers: headers(key, key), body: JSON.stringify({ type: 'magiclink', email: p.email }) }),
  );
  const code = (link.body as { email_otp?: string } | null)?.email_otp;
  if (link.status !== 200 || !code) throw new Error(`generate_link failed: ${link.status} ${link.text.slice(0, 200)}`);
  const v = await reply(await fetch(`${URL}/auth/v1/verify`, { method: 'POST', headers: headers(null), body: JSON.stringify({ type: 'email', email: p.email, token: code }) }));
  const token = (v.body as { access_token?: string } | null)?.access_token;
  if (v.status !== 200 || !token) throw new Error(`verify failed: ${v.status} ${v.text.slice(0, 200)}`);
  return token;
}

/** The session id inside an access token. */
export const sessionOf = (token: string): string => (JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as { session_id: string }).session_id;

/** Sign up and pick a starter. */
export async function player(starter: 'rei' | 'nok' | 'jiwoo' = 'rei'): Promise<Player> {
  const p = await signUp();
  const r = await rpc('choose_starter', { p_fighter: starter }, p.token);
  if (r.status >= 300) throw new Error(`choose_starter failed: ${r.status} ${r.text}`);
  return p;
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** The database error message PostgREST passes on, such as 'starter_already_chosen'. */
export const message = (r: Reply) => (r.body as { message?: string } | null)?.message;

/** Supabase Auth's token endpoint: a password sign-in or a refresh, as the browser would. */
export async function authToken(grant: 'password', body: { email: string; password: string }): Promise<Reply>;
export async function authToken(grant: 'refresh_token', body: { refresh_token: string }): Promise<Reply>;
export async function authToken(grant: string, body: object): Promise<Reply> {
  const res = await fetch(`${URL}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: headers(null), body: JSON.stringify(body) });
  return reply(res);
}
