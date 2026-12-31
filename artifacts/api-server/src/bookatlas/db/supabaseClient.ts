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

/**
 * A database query gets at most `ms` to answer (2026-12-29). On 2026-12-28 the database stopped answering for over
 * three hours; every request then hung until Vercel cut it off at 60 seconds, so the whole site seemed to load forever.
 * With a limit the request fails fast with "temporarily unavailable" and the edge serves its last good copy.
 * Only table and function calls (/rest/v1/) are limited: file storage moves large files and keeps its own pace.
 */
export const DB_TIMEOUT_MS = Number(process.env.BOOKATLAS_DB_TIMEOUT_MS) > 0 ? Number(process.env.BOOKATLAS_DB_TIMEOUT_MS) : 8_000;
export function withTimeout(base: typeof fetch, ms = DB_TIMEOUT_MS): typeof fetch {
  return (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes('/rest/v1/')) return base(input, init);
    const limit = AbortSignal.timeout(ms);
    return base(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit });
  };
}

/**
 * A read whose connection dropped, or that the gateway refused for a moment, is sent once more (2026-12-31). A read that
 * ran into the time limit is not: the database library used to repeat those three times, so a visitor waited 39 seconds
 * and a struggling database got four times the work. Writes are never repeated here.
 */
export function withOneRetry(base: typeof fetch, waitMs = 300): typeof fetch {
  return async (input, init) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return base(input, init);
    try {
      const res = await base(input, init);
      if (res.status !== 503 && res.status !== 520) return res;
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      if (name === 'TimeoutError' || name === 'AbortError' || init?.signal?.aborted) throw err;
    }
    await new Promise((r) => setTimeout(r, waitMs));
    return base(input, init);
  };
}

/**
 * Reads every row of a query, page by page (2026-12-29). The database answers at most 1000 rows per request and
 * silently drops the rest, whatever `.limit()` asks for; totals of invoices, payouts or VAT would then undercount.
 * The query must have a stable order (end it with a unique column). `max` stops runaway reads.
 */
export async function readAllPages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, max = 200_000, size = 1000): Promise<{ data: T[]; error: unknown }> {
  const rows: T[] = [];
  for (let from = 0; from < max; from += size) {
    const r = await page(from, Math.min(from + size, max) - 1);
    if (r.error) return { data: rows, error: r.error };
    rows.push(...(r.data ?? []));
    if (!r.data || r.data.length < size) break;
  }
  return { data: rows, error: null };
}

export const supabase: SupabaseClient | null = isDbConfigured
  ? createClient(config.url as string, config.key as string, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    db: { retry: false },
    global: { fetch: withClockSkewRetry(withOneRetry(withTimeout(fetch))) },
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
