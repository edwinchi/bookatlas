// All legacy repository operations now target the dedicated BooksAtlas namespace.
import { bookatlasDb as supabase } from './supabaseClient.js';
import { logger } from '../../lib/logger';
import type { Book } from '@workspace/bookatlas-catalog/types';
import type { ServerSubscriber, ServerCampaign } from '../server.js';
import { bookRow } from '../catalog/store.js';

// The readers (hydrate…, readUser, readSubscriber) throw when the database fails, so "could not read" is never taken
// for "nothing there" (2026-12-31).
// Every write here is safe to call fire-and-forget (`void repo.fn(...)`):
// each one swallows its own errors and logs them, so a Supabase outage or
// misconfiguration never breaks the in-memory-backed API response that
// already went out to the client. In-memory stays the source of truth for
// the running process; Supabase is best-effort durable persistence on top.

const CHUNK_SIZE = 500;
/** Rows per read: PostgREST's default maximum. */
const PAGE = 1000;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

type RegisteredUser = {
  email: string;
  name?: string;
  registeredAt: number;
  lastActive: number;
  readingStreak: number;
  booksRead: number;
};

// ---------- Books ----------

export async function hydrateBooksFromDb(): Promise<Book[] | null> {
  if (!supabase) return null;
  // The admin studio keeps the most recent titles in memory; the storefront queries the catalogue (TASK-0005).
  const { data, error } = await supabase.from('books').select('data').order('updated_at', { ascending: false }).limit(HYDRATE_BOOKS);
  if (error) throw error;
  booksRead = true;
  booksComplete = (data?.length ?? 0) < HYDRATE_BOOKS;
  if (!data || data.length === 0) return null;
  return data.map((row: any) => row.data as Book);
}

export async function seedBooksInDb(books: Book[]): Promise<void> {
  if (!supabase || books.length === 0) return;
  try {
    for (const group of chunk(books, CHUNK_SIZE)) {
      // The full row: without its list view and columns a book is missing from the shop's search (found 2026-12-31).
      const { error } = await supabase.from('books').upsert(group.map(bookRow));
      if (error) throw error;
    }
  } catch (err) {
    logger.error({ err }, '[db] seedBooksInDb failed');
  }
}

export async function upsertBookInDb(book: Book): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase
      .from('books')
      .upsert(bookRow(book));
    if (error) throw error;
  } catch (err) {
    logger.error({ err }, '[db] upsertBookInDb failed');
  }
}

export async function deleteBookFromDb(id: string): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.from('books').delete().eq('id', id);
    if (error) throw error;
  } catch (err) {
    logger.error({ err }, '[db] deleteBookFromDb failed');
  }
}

/**
 * True once this server instance has read the books from the database (2026-12-29). Until then its in-memory list holds
 * only the demo seed, and writing that list over the whole table would erase the real catalogue (possible when the
 * database is slow at start-up, as on 2026-12-28).
 */
let booksRead = false;
/** False when the table holds more books than this instance reads: the in-memory list is then only the newest part. */
let booksComplete = false;
const HYDRATE_BOOKS = 1000;
export const booksLoaded = () => (booksRead && booksComplete) || !supabase;

export async function replaceAllBooksInDb(books: Book[]): Promise<void> {
  if (!supabase) return;
  if (!booksRead || !booksComplete) {
    logger.error({ count: books.length, booksRead, booksComplete }, '[db] replaceAllBooksInDb refused: this instance does not hold the whole catalogue');
    return;
  }
  try {
    const { error: delError } = await supabase.from('books').delete().neq('id', '__none__');
    if (delError) throw delError;
    await seedBooksInDb(books);
  } catch (err) {
    logger.error({ err }, '[db] replaceAllBooksInDb failed');
  }
}

// ---------- Categories ----------

export async function hydrateCategoriesFromDb(): Promise<string[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('categories').select('name');
  if (error) throw error;
  if (!data || data.length === 0) return null;
  return data.map((row: any) => row.name as string);
}

export async function seedCategoriesInDb(names: string[]): Promise<void> {
  if (!supabase || names.length === 0) return;
  try {
    const { error } = await supabase.from('categories').upsert(names.map((name) => ({ name })));
    if (error) throw error;
  } catch (err) {
    logger.error({ err }, '[db] seedCategoriesInDb failed');
  }
}

export async function addCategoryToDb(name: string): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.from('categories').upsert({ name });
    if (error) throw error;
  } catch (err) {
    logger.error({ err }, '[db] addCategoryToDb failed');
  }
}

export async function removeCategoryFromDb(name: string): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.from('categories').delete().eq('name', name);
    if (error) throw error;
  } catch (err) {
    logger.error({ err }, '[db] removeCategoryFromDb failed');
  }
}

// ---------- Registered Users ----------

export async function hydrateUsersFromDb(): Promise<RegisteredUser[] | null> {
  if (!supabase) return null;
  // In pages, in a fixed order: the database answers at most 1000 rows per request, so a single read silently
  // dropped every user after the first 1000 (2026-12-29).
  const data: any[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = await supabase.from('registered_users').select('*').order('email', { ascending: true }).range(from, from + PAGE - 1);
    if (page.error) throw page.error;
    data.push(...(page.data ?? []));
    if (!page.data || page.data.length < PAGE) break;
  }
  if (data.length === 0) return null;
  return data.map(fromUserRow);
}

/** One profile by its key; null when there is none. */
export async function readUser(email: string): Promise<RegisteredUser | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('registered_users').select('*').eq('email', email).maybeSingle();
  if (error) throw error;
  return data ? fromUserRow(data) : null;
}

export async function seedUsersInDb(users: RegisteredUser[]): Promise<void> {
  if (!supabase || users.length === 0) return;
  try {
    const { error } = await supabase.from('registered_users').upsert(users.map(toUserRow));
    if (error) throw error;
  } catch (err) {
    logger.error({ err }, '[db] seedUsersInDb failed');
  }
}

export async function upsertUserInDb(user: RegisteredUser): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.from('registered_users').upsert(toUserRow(user));
    if (error) throw error;
  } catch (err) {
    logger.error({ err }, '[db] upsertUserInDb failed');
  }
}

function fromUserRow(row: any): RegisteredUser {
  return {
    email: row.email,
    name: row.name ?? undefined,
    registeredAt: Number(row.registered_at),
    lastActive: Number(row.last_active),
    readingStreak: row.reading_streak,
    booksRead: row.books_read,
  };
}

function toUserRow(u: RegisteredUser) {
  return {
    email: u.email,
    name: u.name ?? null,
    registered_at: u.registeredAt,
    last_active: u.lastActive,
    reading_streak: u.readingStreak,
    books_read: u.booksRead,
  };
}

// ---------- Subscribers ----------

function toSubscriberRow(s: ServerSubscriber) {
  return {
    email: s.email,
    name: s.name ?? null,
    tier: s.tier ?? null,
    status: s.status,
    subscribed_at: s.subscribedAt,
    unsubscribed_at: s.unsubscribedAt ?? null,
    tags: s.tags,
    source: s.source,
    unsubscribe_token: s.unsubscribeToken,
    emails_received_count: s.emailsReceivedCount,
    last_email_sent_at: s.lastEmailSentAt ?? null,
    last_opened_at: s.lastOpenedAt ?? null,
    last_clicked_at: s.lastClickedAt ?? null,
    bounce_reason: s.bounceReason ?? null,
    reading_interests: s.readingInterests ?? null,
    user_discount_code: s.userDiscountCode ?? null,
    reading_streak_days: s.readingStreakDays ?? null,
    pages_read_total: s.pagesReadTotal ?? null,
  };
}

function fromSubscriberRow(row: any): ServerSubscriber {
  return {
    email: row.email,
    name: row.name ?? undefined,
    tier: row.tier ?? undefined,
    status: row.status,
    subscribedAt: Number(row.subscribed_at),
    unsubscribedAt: row.unsubscribed_at != null ? Number(row.unsubscribed_at) : undefined,
    tags: row.tags ?? [],
    source: row.source,
    unsubscribeToken: row.unsubscribe_token,
    emailsReceivedCount: row.emails_received_count,
    lastEmailSentAt: row.last_email_sent_at != null ? Number(row.last_email_sent_at) : undefined,
    lastOpenedAt: row.last_opened_at != null ? Number(row.last_opened_at) : undefined,
    lastClickedAt: row.last_clicked_at != null ? Number(row.last_clicked_at) : undefined,
    bounceReason: row.bounce_reason ?? undefined,
    readingInterests: row.reading_interests ?? undefined,
    userDiscountCode: row.user_discount_code ?? undefined,
    readingStreakDays: row.reading_streak_days ?? undefined,
    pagesReadTotal: row.pages_read_total ?? undefined,
  };
}

export async function hydrateSubscribersFromDb(): Promise<Map<string, ServerSubscriber> | null> {
  if (!supabase) return null;
  const map = new Map<string, ServerSubscriber>();
  const pageSize = 1000;
  let from = 0;
  for (;;) {
    // A fixed order keeps the pages from skipping or repeating rows (2026-12-29).
    const { data, error } = await supabase.from('subscribers').select('*').order('email', { ascending: true }).range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    for (const row of data) map.set(row.email, fromSubscriberRow(row));
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return map.size > 0 ? map : null;
}

/** One subscriber by its key; null when there is none. */
export async function readSubscriber(email: string): Promise<ServerSubscriber | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('subscribers').select('*').eq('email', email).maybeSingle();
  if (error) throw error;
  return data ? fromSubscriberRow(data) : null;
}

export async function seedSubscribersInDb(subs: ServerSubscriber[]): Promise<void> {
  return bulkUpsertSubscribersInDb(subs);
}

/** False when the record could not be saved. */
export async function upsertSubscriberInDb(sub: ServerSubscriber): Promise<boolean> {
  if (!supabase) return true;
  try {
    const { error } = await supabase.from('subscribers').upsert(toSubscriberRow(sub));
    if (error) throw error;
    return true;
  } catch (err) {
    logger.error({ err }, '[db] upsertSubscriberInDb failed');
    return false;
  }
}

export async function bulkUpsertSubscribersInDb(subs: ServerSubscriber[]): Promise<void> {
  if (!supabase || subs.length === 0) return;
  try {
    for (const group of chunk(subs, CHUNK_SIZE)) {
      const { error } = await supabase.from('subscribers').upsert(group.map(toSubscriberRow));
      if (error) throw error;
    }
  } catch (err) {
    logger.error({ err }, '[db] bulkUpsertSubscribersInDb failed');
  }
}

export async function deleteSubscriberFromDb(email: string): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.from('subscribers').delete().eq('email', email);
    if (error) throw error;
  } catch (err) {
    logger.error({ err }, '[db] deleteSubscriberFromDb failed');
  }
}

export async function bulkDeleteSubscribersFromDb(emails: string[]): Promise<void> {
  if (!supabase || emails.length === 0) return;
  try {
    for (const group of chunk(emails, CHUNK_SIZE)) {
      const { error } = await supabase.from('subscribers').delete().in('email', group);
      if (error) throw error;
    }
  } catch (err) {
    logger.error({ err }, '[db] bulkDeleteSubscribersFromDb failed');
  }
}

// ---------- Campaigns ----------

export async function hydrateCampaignsFromDb(): Promise<ServerCampaign[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('campaigns').select('data').order('sent_at', { ascending: false });
  if (error) throw error;
  if (!data || data.length === 0) return null;
  return data.map((row: any) => row.data as ServerCampaign);
}

export async function seedCampaignsInDb(campaigns: ServerCampaign[]): Promise<void> {
  if (!supabase || campaigns.length === 0) return;
  try {
    const { error } = await supabase.from('campaigns').upsert(campaigns.map((c) => ({ id: c.id, sent_at: c.sentAt, data: c })));
    if (error) throw error;
  } catch (err) {
    logger.error({ err }, '[db] seedCampaignsInDb failed');
  }
}

export async function addCampaignToDb(campaign: ServerCampaign): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.from('campaigns').upsert({ id: campaign.id, sent_at: campaign.sentAt, data: campaign });
    if (error) throw error;
  } catch (err) {
    logger.error({ err }, '[db] addCampaignToDb failed');
  }
}
