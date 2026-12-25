/**
 * Inner Atlas, phase 2 (TASK-0027): a reader's affirmation progress in their account, one row per reader. The notes
 * (actions, reflections, wins) are sealed with the field key when it is set. Until the migration has run, every call
 * reports "not available" and the page keeps saving on the device.
 */
import { logger } from '../../lib/logger.js';
import { bookatlasDb } from '../db/supabaseClient.js';
import { sealJson, unsealJson } from '../payments/fieldCrypto.js';
import { sanitize, type Entry, type InnerAtlasData } from './sanitize.js';

let warned = false;
const tableMissing = (error: { message?: string; code?: string }) =>
  error.code === '42P01' || error.code === 'PGRST205' || /bookatlas_inner_atlas|does not exist|schema cache/i.test(error.message ?? '');
/** True when the table has not been created yet; any other database error (a timeout, say) is thrown so the page retries. */
const missing = (error: { message?: string; code?: string } | null) => {
  if (!error) return false;
  if (!tableMissing(error)) throw new Error(`[inner-atlas] ${error.message ?? 'database error'}`);
  if (!warned) { warned = true; logger.warn({ err: error }, '[inner-atlas] Not saved to accounts; has migrations-2026-12-26-inner-atlas.sql run?'); }
  return true;
};

type Row = { deck: string; repeat_count: number; levels: unknown; ratings: unknown; entries: unknown; updated_at: string };

export async function readInnerAtlas(userId: string): Promise<{ available: boolean; data: InnerAtlasData | null; updatedAt: string | null }> {
  if (!bookatlasDb) return { available: false, data: null, updatedAt: null };
  const { data, error } = await bookatlasDb.from('inner_atlas').select('deck,repeat_count,levels,ratings,entries,updated_at').eq('user_id', userId).maybeSingle();
  if (missing(error)) return { available: false, data: null, updatedAt: null };
  if (!data) return { available: true, data: null, updatedAt: null };
  const row = data as Row;
  const entries = unsealJson<Entry[]>(row.entries as Entry[] | string | null) ?? [];
  return { available: true, data: sanitize({ deck: row.deck, repeat: row.repeat_count, levels: row.levels, ratings: row.ratings, entries }), updatedAt: row.updated_at };
}

export async function saveInnerAtlas(userId: string, body: unknown): Promise<{ available: boolean; updatedAt: string | null }> {
  if (!bookatlasDb) return { available: false, updatedAt: null };
  const d = sanitize(body);
  const updatedAt = new Date().toISOString();
  const { error } = await bookatlasDb.from('inner_atlas').upsert({
    user_id: userId, deck: d.deck, repeat_count: d.repeat, levels: d.levels, ratings: d.ratings, entries: sealJson(d.entries), updated_at: updatedAt,
  }, { onConflict: 'user_id' });
  if (missing(error)) return { available: false, updatedAt: null };
  return { available: true, updatedAt };
}

/** For "Download my data": the reader's Inner Atlas, notes opened. */
export async function exportInnerAtlas(userId: string) {
  const r = await readInnerAtlas(userId).catch(() => null);
  return r?.data ?? null;
}

/** For "Delete my account": removes the row; a missing table means there is nothing to remove. */
export async function eraseInnerAtlas(userId: string) {
  if (!bookatlasDb) return;
  const { error } = await bookatlasDb.from('inner_atlas').delete().eq('user_id', userId);
  if (error && !tableMissing(error)) throw new Error(error.message);
}
