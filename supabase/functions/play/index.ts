// The play Edge Function's entry point on Deno. Its logic is src/server/play.ts, shared
// with the tests; the bot, the engine and the roster are src/game, shared with the
// browser. This file only reads the environment and serves.
//
// The service-role key is read here, in the function's own environment, and used only
// for the database calls in src/server/play.ts. It never reaches the browser.
import { createPlayHandler } from '../../../src/server/play.ts';

/** The service key: the older service-role JWT, or the newer secret key. */
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    const parsed = JSON.parse(keys) as Record<string, string>;
    const key = parsed.default ?? Object.values(parsed)[0];
    if (key) return key;
  }
  throw new Error('The play function needs SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEYS');
}

const url = Deno.env.get('SUPABASE_URL');
if (!url) throw new Error('The play function needs SUPABASE_URL');

Deno.serve(createPlayHandler({ url, serviceKey: serviceKey() }));
