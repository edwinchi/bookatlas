import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { logger } from '../../lib/logger';
import { bookatlasTable, type BookatlasTable } from './tables.js';
import { resolveSupabaseConfig } from './config.js';

// Server-side only. Never import this module from client code or expose
// SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY to the browser — both bypass RLS.
const config = resolveSupabaseConfig(process.env);
export const isDbConfigured = config.isConfigured;

/**
 * The database gateway now and then refuses a request with "JWT issued at future" (PGRST303) when its clock runs a
 * little behind ours (seen in the live logs on 2026-11-28, on search and on the subscriber load at start-up). The request
 * was refused before it ran, so sending it once more a moment later is safe, also for writes.
 */
export function withClockSkewRetry(base: typeof fetch, waitMs = 400): typeof fetch {
  return async (input, init) => {
    const res = await base(input, init);
    if (res.status !== 401) return res;
    const text = await res.clone().text().catch(() => '');
    if (!/PGRST303|issued at future/i.test(text)) return res;
    await new Promise((r) => setTimeout(r, waitMs));
    return base(input, init);
  };
}

export const supabase: SupabaseClient | null = isDbConfigured
  ? createClient(config.url as string, config.key as string, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: withClockSkewRetry(fetch) },
  })
  : null;

const persistenceClient = supabase;
/** Database functions the app may call (catalogue category counts, TASK-0005). */
const BOOKATLAS_FUNCTIONS = new Set(['bookatlas_catalog_facets', 'bookatlas_refresh_catalog_facets', 'bookatlas_count_social_visit']);
/** Scoped repository surface; raw shared-project table names are not accepted. */
export const bookatlasDb = persistenceClient ? {
  from: (table: BookatlasTable) => persistenceClient.from(bookatlasTable(table)),
  rpc: (fn: string, args?: Record<string, unknown>) => {
    if (!BOOKATLAS_FUNCTIONS.has(fn)) throw new Error('Unknown BooksAtlas function');
    return args ? persistenceClient.rpc(fn, args) : persistenceClient.rpc(fn);
  },
} : null;

if (isDbConfigured) {
  logger.info('[db] Supabase persistence enabled');
} else {
  logger.warn({ keyVariable: config.keyVariable },
    '[db] Supabase connection settings are incomplete or invalid — running in-memory only, data resets on restart');
}
