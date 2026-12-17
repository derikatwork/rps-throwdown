// The checks that keep a secret Supabase key out of the browser: the client refuses one
// at start-up, and the build refuses a bundle that holds one.
import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from '../../vite.config';
import { findSecretKeys, isSecretKey } from './keys';
import { readSupabaseEnv } from './supabase';

// Made-up keys in the shape of the real ones, built here so no secret-shaped string sits
// in the repository. The signatures are not real.
const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (claims: object) => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(claims)}.not-a-signature`;
const SERVICE_JWT = jwt({ role: 'service_role', iss: 'supabase' });
const ANON_JWT = jwt({ role: 'anon', iss: 'supabase' });
const SECRET = ['sb', 'secret', 'made-up-for-this-test-0123'].join('_');
const PUBLISHABLE = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';

describe('isSecretKey', () => {
  it('knows a secret key and a service-role JWT', () => {
    expect(isSecretKey(SECRET)).toBe(true);
    expect(isSecretKey(SERVICE_JWT)).toBe(true);
  });

  it('lets the public keys through', () => {
    expect(isSecretKey(PUBLISHABLE)).toBe(false);
    expect(isSecretKey(ANON_JWT)).toBe(false);
    expect(isSecretKey('not.a-jwt.at-all')).toBe(false);
    expect(isSecretKey('')).toBe(false);
  });
});

describe('findSecretKeys', () => {
  it('finds secret keys in built code, by offset only', () => {
    const code = `const a="${PUBLISHABLE}",b="${ANON_JWT}",c="${SECRET}";fetch(x,{headers:{apikey:"${SERVICE_JWT}"}})`;
    const found = findSecretKeys(code);
    expect(found).toEqual([code.indexOf(SECRET), code.indexOf(SERVICE_JWT)]);
  });

  it("ignores the bare prefix the client's own check carries", () => {
    expect(findSecretKeys(`if(k.startsWith("sb_secret_"))return!0;`)).toEqual([]);
  });
});

describe('readSupabaseEnv', () => {
  const env = (url?: string, key?: string) => ({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key });

  it('turns accounts off without both values', () => {
    expect(readSupabaseEnv({})).toBeNull();
    expect(readSupabaseEnv(env('https://abcd.supabase.co'))).toBeNull();
    expect(readSupabaseEnv(env(undefined, PUBLISHABLE))).toBeNull();
    expect(readSupabaseEnv(env('  ', ' '))).toBeNull();
  });

  it('takes the project URL and a public key, trimmed', () => {
    expect(readSupabaseEnv(env(' https://abcd.supabase.co/ ', ` ${PUBLISHABLE} `))).toEqual({ url: 'https://abcd.supabase.co', anonKey: PUBLISHABLE });
    expect(readSupabaseEnv(env('http://127.0.0.1:54321', ANON_JWT))).toEqual({ url: 'http://127.0.0.1:54321', anonKey: ANON_JWT });
  });

  it('refuses a secret key and a URL with a path', () => {
    expect(() => readSupabaseEnv(env('https://abcd.supabase.co', SECRET))).toThrow(/secret key/);
    expect(() => readSupabaseEnv(env('https://abcd.supabase.co', SERVICE_JWT))).toThrow(/secret key/);
    expect(() => readSupabaseEnv(env('https://abcd.supabase.co/rest/v1', PUBLISHABLE))).toThrow(/project URL/);
    expect(() => readSupabaseEnv(env('abcd.supabase.co', PUBLISHABLE))).toThrow(/project URL/);
  });
});

describe('contentSecurityPolicy', () => {
  const directive = (csp: string, name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `));

  it('lets the game talk only to itself without a project', () => {
    expect(directive(contentSecurityPolicy(), 'connect-src')).toBe("connect-src 'self'");
  });

  it("adds the project's origin, and nothing else, for connections", () => {
    const csp = contentSecurityPolicy('https://abcd.supabase.co');
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://abcd.supabase.co");
    expect(directive(csp, 'script-src')).toBe("script-src 'self'");
    expect(csp).not.toContain('unsafe');
    expect(csp).toContain("object-src 'none'");
  });
});
