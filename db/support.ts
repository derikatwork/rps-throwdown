// Helpers for the database tests (npm run test:db). They talk to the local stack the way
// a browser can: the public REST API and the play function, with the publishable key and
// a player's session token. The service role and direct SQL appear only where a test
// needs to set something up that no player could.
import { execFileSync } from 'node:child_process';
import { STACK } from '../e2e/stack.ts';

export const URL = STACK.url;
export const KEY = STACK.publishableKey;

/** The local stack's database container, named after project_id in supabase/config.jsonc. */
const DB_CONTAINER = 'supabase_db_rps-throwdown';

let serviceKeyCache: string | null = null;

/** The stack's service-role key: from the environment, or asked of the Supabase CLI. */
export function serviceKey(): string {
  if (serviceKeyCache) return serviceKeyCache;
  const fromEnv = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (fromEnv) return (serviceKeyCache = fromEnv);
  const status = execFileSync('npx', ['supabase', 'status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const line = status.split('\n').find((l) => l.startsWith('SERVICE_ROLE_KEY='));
  if (!line) throw new Error('supabase status gave no SERVICE_ROLE_KEY');
  return (serviceKeyCache = line.slice('SERVICE_ROLE_KEY='.length).replace(/^"|"$/g, ''));
}

/** Run SQL as the database owner, for set-up a player could never do (such as ageing a match). */
export function sql(query: string): string {
  return execFileSync('docker', ['exec', DB_CONTAINER, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tAc', query], { encoding: 'utf8' }).trim();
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
let count = 0;
export function uniqueHandle(prefix = 'Qx'): string {
  let digits = '';
  for (let i = 0; i < 8; i++) digits += SAFE[Math.floor(Math.random() * SAFE.length)];
  count++;
  return `${prefix}_${digits}${SAFE[count % 4]}`.slice(0, 16);
}

/** Sign up through Supabase Auth, as the game's sign-up form does. */
export async function signUp(handle = uniqueHandle()): Promise<Player> {
  const email = `db-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = 'correct-horse-1';
  const res = await fetch(`${URL}/auth/v1/signup`, {
    method: 'POST',
    headers: headers(null),
    body: JSON.stringify({ email, password, data: { handle } }),
  });
  const r = await reply(res);
  const body = r.body as { access_token?: string; refresh_token?: string; user?: { id: string } };
  if (r.status !== 200 || !body.access_token || !body.refresh_token || !body.user) throw new Error(`sign-up failed: ${r.status} ${r.text.slice(0, 200)}`);
  return Object.freeze({ id: body.user.id, token: body.access_token, refreshToken: body.refresh_token, email, password, handle });
}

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
