/**
 * Visits from authors' social media posts (TASK-0021). The visitor's browser reports the app named in the link
 * (`?via=author&ch=instagram`) once, then removes it from the address. Only counts are kept: per book, per app
 * and per day. Link-preview robots don't run the page's scripts, so they are not counted.
 */
import { logger } from '../../lib/logger.js';
import { bookatlasDb } from '../db/supabaseClient.js';

export const SOCIAL_CHANNELS = ['facebook', 'instagram', 'x', 'linkedin', 'tiktok', 'whatsapp', 'link', 'readers'] as const;
export type SocialChannel = (typeof SOCIAL_CHANNELS)[number];
export const BOOK_ID = /^[A-Za-z0-9_.-]{1,120}$/;
export const VISIT_DAYS = 30;

/**
 * The app a visit came from, from the link's via and ch: an author's post names its app; the author's plain share
 * link is "link"; a reader's share or quote is "readers". Anything else is not counted.
 */
export function channelOf(via: unknown, ch: unknown): SocialChannel | null {
  if (via === 'author') {
    if (ch === undefined || ch === null || ch === '') return 'link';
    return typeof ch === 'string' && (SOCIAL_CHANNELS as readonly string[]).includes(ch) && ch !== 'readers' ? (ch as SocialChannel) : null;
  }
  return via === 'share' || via === 'quote' ? 'readers' : null;
}

const utcDay = (d: Date) => d.toISOString().slice(0, 10);

// Without a database (local development and tests): counts in memory.
const memory = new Map<string, number>();
export function resetVisitMemory() { memory.clear(); }

let warned = false;
/** Counts one visit. False when it could not be stored (for example before the migration has run). */
export async function countVisit(bookId: string, channel: SocialChannel, now = new Date()): Promise<boolean> {
  if (!BOOK_ID.test(bookId)) return false;
  if (!bookatlasDb) {
    const key = `${bookId}|${channel}|${utcDay(now)}`;
    memory.set(key, (memory.get(key) ?? 0) + 1);
    return true;
  }
  const { error } = await bookatlasDb.rpc('bookatlas_count_social_visit', { p_book: bookId, p_channel: channel });
  if (error) {
    if (!warned) { warned = true; logger.warn({ err: error }, '[social] Visit not counted; has migrations-2026-12-22-social-visits.sql run?'); }
    return false;
  }
  return true;
}

export interface VisitRow { book_id: string; channel: string; day: string; visits: number }
export interface BookVisits { total: number; channels: { channel: SocialChannel; visits: number }[]; days: { day: string; visits: number }[] }

/** The last `days` days per book: the total, each app (most first) and each day (oldest first, empty days as 0). */
export function summarise(rows: VisitRow[], bookIds: string[], now = new Date(), days = VISIT_DAYS): Record<string, BookVisits> {
  const dayList = Array.from({ length: days }, (_, i) => utcDay(new Date(now.getTime() - (days - 1 - i) * 86_400_000)));
  const from = dayList[0]!;
  const out: Record<string, BookVisits> = {};
  for (const id of bookIds) {
    const mine = rows.filter((r) => r.book_id === id && r.day >= from && r.day <= dayList[days - 1]!);
    const byChannel = new Map<SocialChannel, number>();
    const byDay = new Map<string, number>();
    for (const r of mine) {
      if (!(SOCIAL_CHANNELS as readonly string[]).includes(r.channel)) continue;
      byChannel.set(r.channel as SocialChannel, (byChannel.get(r.channel as SocialChannel) ?? 0) + r.visits);
      byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.visits);
    }
    out[id] = {
      total: [...byChannel.values()].reduce((a, b) => a + b, 0),
      channels: SOCIAL_CHANNELS.map((channel) => ({ channel, visits: byChannel.get(channel) ?? 0 })).filter((c) => c.visits > 0).sort((a, b) => b.visits - a.visits),
      days: dayList.map((day) => ({ day, visits: byDay.get(day) ?? 0 })),
    };
  }
  return out;
}

/** Visits to the given books over the last 30 days, or null when they cannot be read (counting not on yet). */
export async function visitsFor(bookIds: string[], now = new Date()): Promise<Record<string, BookVisits> | null> {
  if (!bookIds.length) return {};
  const from = utcDay(new Date(now.getTime() - (VISIT_DAYS - 1) * 86_400_000));
  if (!bookatlasDb) {
    const rows: VisitRow[] = [...memory].map(([k, visits]) => { const [book_id, channel, day] = k.split('|') as [string, string, string]; return { book_id, channel, day, visits }; });
    return summarise(rows, bookIds, now);
  }
  const { data, error } = await bookatlasDb.from('social_visits').select('book_id,channel,day,visits').in('book_id', bookIds).gte('day', from).limit(20_000);
  if (error) return null;
  return summarise(data as VisitRow[], bookIds, now);
}
