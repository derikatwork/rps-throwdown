// Supabase keys that must never reach the browser (SPEC.md, "Hard rules"): a newer
// `sb_secret_` key, or an older JWT key whose role claim is service_role. Both bypass
// row-level security. The browser's client refuses one at start-up (src/lib/supabase.ts)
// and the build refuses a bundle that holds one (vite.config.ts). No side effects here,
// so the build config can import it.

/** True for a key that must never ship. */
export function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const payload = key.split('.')[1];
  if (!payload) return false;
  try {
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: unknown };
    return json.role === 'service_role';
  } catch {
    return false;
  }
}

/** A secret key's body is long; the bare prefix in isSecretKey above is not a key. */
const SECRET_KEY = /sb_secret_[A-Za-z0-9_-]{16,}/g;
const JWT = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;

/**
 * Where secret keys appear in some text, such as a built file, as character offsets.
 * Offsets, not the keys themselves, so a report never prints a secret.
 */
export function findSecretKeys(text: string): number[] {
  const found: number[] = [];
  for (const m of text.matchAll(SECRET_KEY)) found.push(m.index);
  for (const m of text.matchAll(JWT)) if (isSecretKey(m[0])) found.push(m.index);
  return found.sort((a, b) => a - b);
}
