// The browser's Supabase client. It gets the project URL and the public anon (or
// publishable) key from the build's environment and nothing else: the service-role key
// lives only in the play Edge Function's environment (SPEC.md, "Hard rules"), and
// the build fails if a secret key ever reaches the bundle (src/lib/keys.ts).
//
// Without both variables the game runs as before, guests only, with no account
// screens: `backend` is null and `accountsEnabled` false.
//
// The client is Supabase's own auth and REST libraries, wired the way supabase-js wires
// them. The full supabase-js would also bring realtime, storage and functions clients
// the game never uses: about twice the size.
import { GoTrueClient } from '@supabase/auth-js';
import { PostgrestClient } from '@supabase/postgrest-js';
import { isSecretKey } from './keys';

export type SupabaseEnv = Readonly<{ url: string; anonKey: string }>;

/** The project's URL and public key, if this build has them and they look right. */
export function readSupabaseEnv(env: Record<string, string | boolean | undefined>): SupabaseEnv | null {
  const url = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim().replace(/\/+$/, '') : '';
  const anonKey = typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';
  if (!url || !anonKey) return null;
  if (!/^https?:\/\/[^/\s]+$/.test(url)) throw new Error('VITE_SUPABASE_URL must be the project URL, such as https://abcd.supabase.co');
  if (isSecretKey(anonKey)) throw new Error('VITE_SUPABASE_ANON_KEY holds a secret key. Only the anon or publishable key may ship to the browser.');
  return Object.freeze({ url, anonKey });
}

export type Backend = Readonly<{
  /** Sign-up, sign-in and the session, kept in localStorage and refreshed automatically. */
  auth: GoTrueClient;
  /** The REST API, as the signed-in player: row-level security decides what it sees. */
  rest: PostgrestClient;
  url: string;
  anonKey: string;
}>;

export function createBackend(env: SupabaseEnv): Backend {
  const auth = new GoTrueClient({
    url: `${env.url}/auth/v1`,
    headers: { apikey: env.anonKey, Authorization: `Bearer ${env.anonKey}` },
    storageKey: `sb-${new URL(env.url).hostname.split('.')[0]}-auth-token`,
    autoRefreshToken: true,
    persistSession: true,
    // Magic links come back to the game with a one-time code in the query string.
    detectSessionInUrl: true,
    flowType: 'pkce',
  });
  // Every REST call carries the player's session token, or the public key when signed out.
  const sessionFetch: typeof fetch = async (input, init) => {
    const { data } = await auth.getSession();
    const headers = new Headers(init?.headers);
    if (!headers.has('apikey')) headers.set('apikey', env.anonKey);
    if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${data.session?.access_token ?? env.anonKey}`);
    return fetch(input, { ...init, headers });
  };
  const rest = new PostgrestClient(`${env.url}/rest/v1`, { fetch: sessionFetch });
  return Object.freeze({ auth, rest, url: env.url, anonKey: env.anonKey });
}

export const supabaseEnv = readSupabaseEnv(import.meta.env);

export const backend: Backend | null = supabaseEnv ? createBackend(supabaseEnv) : null;

export const accountsEnabled = backend !== null;
