import { randomUUID } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { STUDIO_SPEECH_MODEL, narrationDirection } from '@workspace/bookatlas-catalog/voices';
import type { Book } from '@workspace/bookatlas-catalog/types';
import { FREE_CLASSICS_GENRE, OLD_CLASSIC_AUDIO_PRICE, classicAudioPriceFor } from '@workspace/bookatlas-catalog';
import type { Identity } from '../../auth/policy.js';
import { logger } from '../../lib/logger.js';
import { bookatlasDb } from '../db/supabaseClient.js';
import { bookContent } from '../ebookPrep/service.js';
import { previewChapters } from '../ebookPrep/content.js';
import { submissionForBook } from '../ebookPrep/submissions.js';
import { getObject, putObject } from '../ebookPrep/store.js';
import { issueInvoice } from '../payments/invoices.js';
import { PaymentError } from '../payments/purchases.js';
import { createNarrationCheckout, refundPayment, setNarrationPaidHandler } from '../payments/checkout.js';
import { pcm16ToMp3, pcmSeconds, toPcm16 } from './mp3.js';
import { MAX_AUDIO_PRICE, MIN_AUDIO_PRICE, forgetAudioAccess, narratedFields } from './edition.js';
import { isLocalNarration, localVoiceLabel } from './localVoices.js';
import { sendAudiobookReady } from './readyEmail.js';

/** Shown to the author (translated by the routes); fixed text so it has a Dutch and French. fees.test.ts keeps the floor. */
export const AUDIO_PRICE_ERROR = `Enter 0 to include the audiobook with the eBook, or a price from €${MIN_AUDIO_PRICE.toFixed(2)} to €${MAX_AUDIO_PRICE}.`;
import { speakableLanguage } from '@workspace/bookatlas-catalog/speakable';
import {
  NARRATION_VOICES, inPreview, narrationEstimate, narrationPrice, planSegments, segmentText, wordCount,
  type Chapter, type NarrationVoice, type Segment,
} from './plan.js';

/**
 * Natural audiobook narration (TASK-0008). Orders are paid by the author, approved by an administrator, then
 * narrated one segment per step (each step fits a 60-second serverless request). Spending is bounded by the
 * approved estimate; a lease keeps two steps from narrating the same book at once.
 */

export type NarrationStatus = 'awaiting_payment' | 'paid' | 'approved' | 'running' | 'done' | 'failed' | 'declined' | 'refunded';
export interface SegmentState extends Segment { seconds?: number; bytes?: number; attempts?: number; provider?: 'chirp-free' | 'gemini' | 'kokoro-local'; kokoroVoice?: string; quotaHits?: number }
export interface Narration {
  id: string; book_id: string; owner_id: string; title: string; voice: NarrationVoice; status: NarrationStatus;
  price_cents: number; words: number; estimate_micros: number; spent_micros: number;
  segments: SegmentState[]; done: number; total: number; seconds: number;
  checkout_session_id: string | null; payment_intent_id: string | null;
  lease_token: string | null; lease_until: string | null; error: string | null;
  decided_by: string | null; decided_at: string | null; created_at: string; updated_at: string;
}

export class NarrationError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const ACTIVE: NarrationStatus[] = ['awaiting_payment', 'paid', 'approved', 'running', 'done'];
const LEASE_MS = 90_000;
const MAX_ATTEMPTS = 3;
const SAMPLE_TEXT = 'Welcome to your audiobook on BooksAtlas. This is how your book will sound, read in full, chapter by chapter, with every paragraph highlighted as you listen.';

// ---------------------------------------------------------------------------------------------- storage

const memory = new Map<string, Narration>();
const db = () => bookatlasDb;

async function insert(n: Narration) {
  if (!db()) { memory.set(n.id, structuredClone(n)); return; }
  const r = await db()!.from('narrations').insert(n);
  if (r.error) throw new NarrationError('The order could not be saved.', 503);
}
/** Exported for tests. */
export async function update(id: string, patch: Partial<Narration>) {
  const next = { ...patch, updated_at: new Date().toISOString() };
  if (!db()) { const n = memory.get(id); if (n) memory.set(id, { ...n, ...structuredClone(next) }); }
  else {
    const r = await db()!.from('narrations').update(next).eq('id', id);
    if (r.error) throw new NarrationError('The narration could not be updated.', 503);
  }
  // A just-finished narration is heard and can be priced at once: "not finished yet" may still be remembered.
  if (patch.status === 'done') forgetFinished();
}
export async function getNarration(id: string): Promise<Narration | null> {
  if (!db()) return structuredClone(memory.get(id) ?? null);
  const r = await db()!.from('narrations').select('*').eq('id', id).maybeSingle();
  if (r.error) throw new NarrationError('The narration could not be read.', 503);
  return r.data as Narration | null;
}
/**
 * Light reads (2026-12-23, after the database outage of 2026-12-22): a narration's part list holds one entry per part
 * (1933 for THE COMING LIGHT), so lists and status checks read only these columns and the part list is fetched for
 * the one narration that needs it.
 */
const LIGHT_COLUMNS = 'id,book_id,owner_id,title,voice,status,price_cents,words,estimate_micros,spent_micros,done,total,seconds,checkout_session_id,payment_intent_id,lease_token,lease_until,error,decided_by,decided_at,created_at,updated_at';
export type NarrationRow = Omit<Narration, 'segments'>;
const withoutSegments = ({ segments: _segments, ...row }: Narration): NarrationRow => row;
/** One narration without its part list. */
export async function getNarrationRow(id: string): Promise<NarrationRow | null> {
  if (!db()) { const n = memory.get(id); return n ? withoutSegments(structuredClone(n)) : null; }
  const r = await db()!.from('narrations').select(LIGHT_COLUMNS).eq('id', id).maybeSingle();
  if (r.error) throw new NarrationError('The narration could not be read.', 503);
  return r.data as unknown as NarrationRow | null;
}
async function forBook(bookId: string): Promise<NarrationRow[]> {
  if (!db()) return [...memory.values()].filter((n) => n.book_id === bookId).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((n) => withoutSegments(structuredClone(n)));
  const r = await db()!.from('narrations').select(LIGHT_COLUMNS).eq('book_id', bookId).order('created_at', { ascending: false }).limit(20);
  if (r.error) throw new NarrationError('The narration could not be read.', 503);
  return r.data as unknown as NarrationRow[];
}
/** The order that matters for a book: a finished or paid one before an abandoned unpaid one. */
const PRIORITY: NarrationStatus[] = ['running', 'approved', 'paid', 'done', 'failed', 'awaiting_payment'];
async function latestForBook(bookId: string): Promise<NarrationRow | null> {
  const all = await forBook(bookId);
  for (const status of PRIORITY) { const n = all.find((x) => x.status === status); if (n) return n; }
  return null;
}
/**
 * The finished narration readers hear, with its part list. Kept for a minute per server instance: every reader who
 * opens the audiobook needs it, and a finished narration only changes when a newer one replaces it.
 */
const FINISHED_TTL_MS = 60_000;
const finishedCache = new Map<string, { at: number; n: Narration | null }>();
export function forgetFinished(bookId?: string) { if (bookId) finishedCache.delete(bookId); else finishedCache.clear(); }
async function finishedForBook(bookId: string): Promise<Narration | null> {
  const hit = finishedCache.get(bookId);
  if (hit && Date.now() - hit.at < FINISHED_TTL_MS) return hit.n ? structuredClone(hit.n) : null;
  const row = (await forBook(bookId)).find((n) => n.status === 'done');
  const n = row ? await getNarration(row.id) : null;
  if (finishedCache.size > 20) finishedCache.delete(finishedCache.keys().next().value!);
  finishedCache.set(bookId, { at: Date.now(), n });
  return n ? structuredClone(n) : null;
}
/** Open narrations with the provider of their first part (the narrator's list): no part lists are read. */
export async function listWithFirstPart(statuses: NarrationStatus[]): Promise<(NarrationRow & { first_provider: string | null })[]> {
  if (!db()) return [...memory.values()].filter((n) => statuses.includes(n.status)).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((n) => ({ ...withoutSegments(structuredClone(n)), first_provider: n.segments[0]?.provider ?? null }));
  const r = await db()!.from('narrations').select(`${LIGHT_COLUMNS},first_provider:segments->0->>provider`).in('status', statuses).order('created_at', { ascending: false }).limit(200);
  if (r.error) throw new NarrationError('Narrations could not be read.', 503);
  return r.data as unknown as (NarrationRow & { first_provider: string | null })[];
}
export async function listNarrations(statuses?: NarrationStatus[]): Promise<Narration[]> {
  if (!db()) return [...memory.values()].filter((n) => !statuses || statuses.includes(n.status)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  let q = db()!.from('narrations').select('id,book_id,owner_id,title,voice,status,price_cents,words,estimate_micros,spent_micros,done,total,seconds,error,created_at,updated_at,decided_at').order('created_at', { ascending: false }).limit(200);
  if (statuses) q = q.in('status', statuses);
  const r = await q;
  if (r.error) throw new NarrationError('Narrations could not be read.', 503);
  return r.data as unknown as Narration[];
}

/** Claim the right to narrate the next segment; false when another step holds a live lease. */
async function claim(n: Narration): Promise<string | null> {
  const token = randomUUID();
  const now = new Date();
  const until = new Date(now.getTime() + LEASE_MS).toISOString();
  if (!db()) {
    const cur = memory.get(n.id);
    if (!cur || (cur.lease_until && Date.parse(cur.lease_until) > now.getTime())) return null;
    memory.set(n.id, { ...cur, lease_token: token, lease_until: until });
    return token;
  }
  const r = await db()!.from('narrations').update({ lease_token: token, lease_until: until })
    .eq('id', n.id).in('status', ['approved', 'running']).or(`lease_until.is.null,lease_until.lt.${now.toISOString()}`).select('id');
  if (r.error) throw new NarrationError('The narration could not be claimed.', 503);
  return (r.data ?? []).length ? token : null;
}

// ---------------------------------------------------------------------------------------------- voice

export interface NarrationProvider {
  speak(text: string, voice: NarrationVoice, maxOutputTokens: number): Promise<{ audio: Uint8Array; mimeType: string }>;
}
let providerOverride: NarrationProvider | null = null;
export function setNarrationProvider(p: NarrationProvider | null) { providerOverride = p; }

function provider(): NarrationProvider {
  if (providerOverride) return providerOverride;
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new NarrationError('Natural narration is not configured yet (no Gemini key).', 503);
  const ai = new GoogleGenAI({ apiKey: key, httpOptions: { timeout: 50_000 } });
  return {
    async speak(text, voice, maxOutputTokens) {
      const response = await ai.models.generateContent({
        model: STUDIO_SPEECH_MODEL,
        contents: [{ role: 'user', parts: [{ text, speechMetadata: { style: narrationDirection(voice) } } as never] }],
        config: { responseModalities: ['AUDIO'], maxOutputTokens, speechConfig: { voiceConfig: { voice } } as never },
      });
      const part = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (!part?.inlineData?.data || !part.inlineData.mimeType) throw new NarrationError('Gemini returned no audio.', 503);
      return { audio: new Uint8Array(Buffer.from(part.inlineData.data, 'base64')), mimeType: part.inlineData.mimeType };
    },
  };
}

const outputTokensFor = (chars: number) => Math.ceil((chars / 6 / 2.5) * 25 * 1.6) + 512;
const costMicros = (seconds: number, chars: number) => Math.ceil(seconds * 25 * 18 + (chars / 4) * 1);

// ------------------------------------------------------------------------- free tier: Google Cloud TTS Chirp 3 HD

/**
 * Owner request 2026-11-15: use free tiers where possible. Google Cloud Text-to-Speech gives 1,000,000 Chirp 3 HD
 * characters a month free; the same Sulafat and Charon voices exist there. Each month the first ~950,000
 * characters (a margin below the free tier) are narrated with Chirp at no cost, then paid Gemini takes over.
 * Google Cloud terms: customer content is not used to train Google's models.
 */
export const CHIRP_FREE_CHARS = 950_000;
const CHIRP_LOCALES: Record<string, string> = { English: 'en-US', Dutch: 'nl-NL', French: 'fr-FR', German: 'de-DE', Spanish: 'es-ES', Portuguese: 'pt-BR' };
const usageKey = (month: string) => `narrations/usage/${month}.json`;
const thisMonth = () => new Date().toISOString().slice(0, 7);

export async function chirpCharsUsed(month = thisMonth()): Promise<number> {
  try { return Number(JSON.parse(new TextDecoder().decode(await getObject(usageKey(month)))).chars) || 0; } catch { return 0; }
}
async function addChirpChars(chars: number, month = thisMonth()) {
  const used = await chirpCharsUsed(month);
  await putObject(usageKey(month), new TextEncoder().encode(JSON.stringify({ chars: used + chars, updatedAt: new Date().toISOString() })), 'application/json');
}

export interface FreeTierProvider {
  speak(text: string, voice: NarrationVoice, locale: string): Promise<{ audio: Uint8Array; mimeType: string }>;
}
let freeOverride: FreeTierProvider | null | undefined;
export function setFreeTierProvider(p: FreeTierProvider | null | undefined) { freeOverride = p; }

function freeTier(): FreeTierProvider | null {
  if (freeOverride !== undefined) return freeOverride;
  const key = process.env.GOOGLE_TTS_API_KEY?.trim();
  if (!key) return null;
  return {
    async speak(text, voice, locale) {
      const res = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ input: { text }, voice: { languageCode: locale, name: `${locale}-Chirp3-HD-${voice}` }, audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24_000 } }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) throw new NarrationError(`Chirp returned ${res.status}.`, 503);
      const data = await res.json() as { audioContent?: string };
      if (!data.audioContent) throw new NarrationError('Chirp returned no audio.', 503);
      return { audio: new Uint8Array(Buffer.from(data.audioContent, 'base64')), mimeType: 'audio/wav' };
    },
  };
}

/** A short audio sample (narration/samples.ts) in the Sulafat voice: free Chirp when configured, else Gemini. */
export async function narrateSample(text: string, language = 'English') {
  return (await speakToMp3(text, 'Sulafat', language)).mp3;
}

/** Free Chirp while this month's free characters last and the language is supported; paid Gemini otherwise. */
async function speakToMp3(text: string, voice: NarrationVoice, language = 'English') {
  const locale = CHIRP_LOCALES[language];
  const free = freeTier();
  if (free && locale && (await chirpCharsUsed()) + text.length <= CHIRP_FREE_CHARS) {
    try {
      const { audio, mimeType } = await free.speak(text, voice, locale);
      const { pcm, sampleRate } = toPcm16(audio, mimeType);
      const seconds = pcmSeconds(pcm, sampleRate);
      if (seconds >= 0.5) {
        await addChirpChars(text.length);
        return { mp3: pcm16ToMp3(pcm, sampleRate), seconds, provider: 'chirp-free' as const };
      }
    } catch (err) {
      logger.warn({ err, event: 'narration.free_tier_failed' }, 'Free Chirp narration failed; using Gemini');
    }
  }
  const { audio, mimeType } = await provider().speak(text, voice, outputTokensFor(text.length));
  const { pcm, sampleRate } = toPcm16(audio, mimeType);
  const seconds = pcmSeconds(pcm, sampleRate);
  if (seconds < 0.5) throw new NarrationError('Gemini returned an empty recording.', 503);
  return { mp3: pcm16ToMp3(pcm, sampleRate), seconds, provider: 'gemini' as const };
}
const languages = new Map<string, string>();
export async function bookLanguage(bookId: string) {
  if (!languages.has(bookId)) languages.set(bookId, (await submissionForBook(bookId))?.data.intake.language ?? 'English');
  return languages.get(bookId)!;
}

// ---------------------------------------------------------------------------------------------- catalogue

/** The store's catalogue (registered at start-up): a finished narration lists the book as an audiobook. */
export interface NarrationCatalog { get(id: string): Promise<Book | null>; save(book: Book): Promise<void> }
let catalogAccess: NarrationCatalog | null = null;
export function setNarrationCatalog(c: NarrationCatalog | null) { catalogAccess = c; }

/**
 * Narrated free classics still at the old flat €2.49 get their length price (owner request 2026-12-30), from their
 * listening time. Run when the catalogue loads; returns the books and the ones that changed (to be saved once).
 */
export function withClassicPrices<B extends Pick<Book, 'genres' | 'audioPrice' | 'audioDurationMinutes'>>(books: B[]): { books: B[]; changed: B[] } {
  const changed: B[] = [];
  const out = books.map((b) => {
    if (!b.genres?.includes(FREE_CLASSICS_GENRE) || b.audioPrice !== OLD_CLASSIC_AUDIO_PRICE || !((b.audioDurationMinutes ?? 0) > 0)) return b;
    const next = { ...b, audioPrice: classicAudioPriceFor(null, b.audioDurationMinutes) };
    changed.push(next);
    return next;
  });
  return { books: out, changed };
}

async function listNarrated(n: Pick<Narration, 'book_id' | 'voice' | 'seconds'> & Partial<Pick<Narration, 'segments' | 'words'>>) {
  if (!catalogAccess) return null;
  const book = await catalogAccess.get(n.book_id);
  if (!book) return null;
  const fields = narratedFields(n, n.segments ? localVoiceLabel(n as Pick<Narration, 'segments'>) : null);
  if (book.format === fields.format && book.narrator === fields.narrator && book.audioDurationMinutes === fields.audioDurationMinutes) return book;
  // A narrated free classic is sold on its own, priced by its length (owner request 2026-12-30: from €3.69), and in its
  // audiobook bundles; the eBook stays free. A price set before is kept, unless it is the old flat €2.49.
  const oldPrice = book.audioPrice ?? 0;
  const classicPrice = book.genres?.includes(FREE_CLASSICS_GENRE) && (!(oldPrice > 0) || oldPrice === OLD_CLASSIC_AUDIO_PRICE)
    ? { audioPrice: classicAudioPriceFor(n.words, fields.audioDurationMinutes), audioPricedAt: book.audioPricedAt ?? new Date().toISOString() } : {};
  const next = { ...book, ...fields, ...classicPrice };
  await catalogAccess.save(next);
  return next;
}

/**
 * A narration just finished (in the cloud or on the owner's computer): list the audiobook in the store and, the first
 * time this book has one, email its author to set a price. Never throws.
 */
export async function markNarrated(n: Narration) {
  forgetFinished(n.book_id);
  try {
    const book = await listNarrated(n);
    if (book) await sendAudiobookReady(n, book, (await forBook(n.book_id)).some((o) => o.id !== n.id && o.status === 'done'));
    return book;
  } catch (err) {
    logger.warn({ err, event: 'narration.listing_failed', narration: n.id }, 'Audiobook listing failed');
    return null;
  }
}

// ---------------------------------------------------------------------------------------------- author

export const segKey = (id: string, n: number) => `narrations/${id}/seg-${String(n).padStart(4, '0')}.mp3`;

async function ownedPublishedBook(who: Identity, bookId: string) {
  if (!/^atlas-ebook-[0-9a-f]{8}$/.test(bookId)) throw new NarrationError('Book not found.', 404);
  const submission = await submissionForBook(bookId);
  if (!submission || (submission.owner_id !== who.id && who.role !== 'admin')) throw new NarrationError('Book not found.', 404);
  const { chapters } = await bookContent(bookId);
  return { submission, chapters: chapters as unknown as Chapter[] };
}

/** What the author sees: price, length, Gemini estimate and the current order, if any. */
export async function quote(who: Identity, bookId: string) {
  const { submission, chapters } = await ownedPublishedBook(who, bookId);
  const words = wordCount(chapters);
  const estimate = narrationEstimate(words);
  const current = await latestForBook(bookId);
  // A finished narration: the book is listed as an audiobook and the author can sell it as an add-on.
  const finished = current?.status === 'done' ? await getNarration(current.id) : null;
  const listed = finished ? await listNarrated(finished).catch((err) => { logger.warn({ err, event: 'narration.listing_failed' }, 'Audiobook listing failed'); return null; }) : null;
  return {
    bookId, title: submission.data.intake.title, words, priceCents: narrationPrice(words), hours: Math.round((estimate.seconds / 3600) * 10) / 10,
    // Owner decision 2026-11-15: administrators narrate any book at no charge; everyone else pays.
    free: who.role === 'admin',
    voices: NARRATION_VOICES, current: current && ACTIVE.includes(current.status) || current?.status === 'failed' ? summary(current) : null,
    sale: listed ? { ebookPrice: listed.price, audioPrice: listed.audioPrice ?? 0, audioPricedAt: listed.audioPricedAt ?? null } : null,
  };
}

/**
 * The author (or an administrator) sells the finished audiobook as an add-on to the eBook, or includes it (0).
 * The first time it goes on sale is kept: eBooks bought before then keep the full narration.
 */
export async function setAudioPrice(who: Identity, bookId: string, input: unknown) {
  await ownedPublishedBook(who, bookId);
  forgetFinished(bookId); // it may have finished on another server instance
  const n = await finishedForBook(bookId);
  if (!n) throw new NarrationError('The audiobook can be priced once its narration is finished.', 409);
  if (!catalogAccess) throw new NarrationError('The store is temporarily unavailable. Please retry.', 503);
  const price = Math.round(Number(input) * 100) / 100;
  if (input === null || input === '' || !Number.isFinite(price) || (price !== 0 && (price < MIN_AUDIO_PRICE || price > MAX_AUDIO_PRICE))) {
    throw new NarrationError(AUDIO_PRICE_ERROR, 422);
  }
  const book = await catalogAccess.get(bookId);
  if (!book) throw new NarrationError('The published book could not be found.', 404);
  const { audioPrice: before, audioPricedAt: since, ...rest } = book;
  const pricedAt = price > 0 ? ((before ?? 0) > 0 && since ? since : new Date().toISOString()) : undefined;
  const next: Book = { ...rest, ...narratedFields(n), ...(price > 0 ? { audioPrice: price, audioPricedAt: pricedAt } : {}) };
  await catalogAccess.save(next);
  forgetAudioAccess();
  logger.info({ event: 'audiobook.priced', book: bookId, price }, 'Audiobook add-on price set');
  return { ebookPrice: next.price, audioPrice: price, audioPricedAt: pricedAt ?? null };
}

export const summary = (n: NarrationRow) => ({
  id: n.id, bookId: n.book_id, title: n.title, voice: n.voice, status: n.status, priceCents: n.price_cents, words: n.words,
  done: n.done, total: n.total, seconds: Math.round(n.seconds), error: n.error, createdAt: n.created_at, updatedAt: n.updated_at,
});

export async function order(who: Identity, bookId: string, voice: unknown, appUrl: string) {
  if (!NARRATION_VOICES.includes(voice as NarrationVoice)) throw new NarrationError('Choose Sulafat or Charon.');
  const { submission, chapters } = await ownedPublishedBook(who, bookId);
  const current = await latestForBook(bookId);
  if (current && ['paid', 'approved', 'running', 'done'].includes(current.status)) throw new NarrationError('This book already has a narration order.', 409);
  // A paid checkout that was abandoned is replaced by the new order.
  const segments = planSegments(chapters);
  if (!segments.length) throw new NarrationError('This book has no text to narrate.', 422);
  const words = wordCount(chapters);
  const now = new Date().toISOString();
  // Owner decision 2026-11-15: an administrator's order is free (€0, no checkout, no invoice) and starts at once.
  const free = who.role === 'admin';
  if (free && !freeTier()) provider(); // fails clearly when neither the free tier nor Gemini is configured
  const n: Narration = {
    id: randomUUID(), book_id: bookId, owner_id: who.id, title: submission.data.intake.title, voice: voice as NarrationVoice,
    status: free ? 'approved' : 'awaiting_payment', price_cents: free ? 0 : narrationPrice(words), words, estimate_micros: narrationEstimate(words).micros, spent_micros: 0,
    segments, done: 0, total: segments.length, seconds: 0, checkout_session_id: null, payment_intent_id: null,
    lease_token: null, lease_until: null, error: null, decided_by: free ? who.id : null, decided_at: free ? now : null, created_at: now, updated_at: now,
  };
  await insert(n);
  if (free) {
    logger.info({ event: 'narration.admin_free', narration: n.id, book: bookId }, 'Administrator narration started at no charge');
    return { url: null, free: true as const, narration: summary(n) };
  }
  const checkout = await createNarrationCheckout(who, { narrationId: n.id, bookId, title: n.title, voice: n.voice, priceCents: n.price_cents }, appUrl);
  await update(n.id, { checkout_session_id: checkout.id });
  return { url: checkout.url };
}

/**
 * Owner request 2026-12-22: record a published book again (on the owner's computer, which claims it at once, so the
 * cloud voice never spends on it). The finished audiobook stays live until the new one's last part is uploaded;
 * readers then hear the newest finished narration (finishedForBook).
 */
/**
 * Owner request 2026-12-22: free classics (no submission) can be recorded too. Their narration goes on the list of the
 * author whose books share the queue (`ownerFrom`: other book ids; the first with a submission names the owner).
 */
async function classicForRedo(bookId: string, ownerFrom: string[]) {
  const book = catalogAccess ? await catalogAccess.get(bookId) : null;
  if (!book || !(book.genres ?? []).includes(FREE_CLASSICS_GENRE)) return null;
  for (const other of ownerFrom.filter((b) => /^atlas-ebook-[0-9a-f]{8}$/.test(b) && b !== bookId).slice(0, 20)) {
    const s = await submissionForBook(other);
    if (s) return { title: book.title, owner_id: s.owner_id };
  }
  throw new NarrationError('Put one of your own books in the same queue, so the free classic goes on your list.', 422);
}

export async function createRedo(bookId: string, ownerFrom: string[] = []): Promise<NarrationRow> {
  if (!/^atlas-ebook-[0-9a-f]{8}$/.test(bookId)) throw new NarrationError('Book not found.', 404);
  const all = await forBook(bookId);
  // A redo paused on the computer (released as 'failed') is continued, not planned again.
  const lastDone = all.findIndex((n) => n.status === 'done');
  const open = all.find((n, i) => ['approved', 'running', 'paid'].includes(n.status) || (n.status === 'failed' && n.decided_by === 'local-redo' && (lastDone < 0 || i < lastDone)));
  if (open) return open;
  const submission = await submissionForBook(bookId);
  const source = submission ? { title: submission.data.intake.title, owner_id: submission.owner_id } : await classicForRedo(bookId, ownerFrom);
  if (!source) throw new NarrationError('Book not found.', 404);
  const { chapters } = await bookContent(bookId);
  const segments = planSegments(chapters as unknown as Chapter[]);
  if (!segments.length) throw new NarrationError('This book has no text to narrate.', 422);
  const words = wordCount(chapters as unknown as Chapter[]);
  const previous = all.find((n) => n.status === 'done');
  const now = new Date().toISOString();
  const n: Narration = {
    id: randomUUID(), book_id: bookId, owner_id: previous?.owner_id ?? source.owner_id, title: source.title,
    voice: previous?.voice ?? NARRATION_VOICES[0]!, status: 'approved', price_cents: 0, words, estimate_micros: 0, spent_micros: 0,
    segments, done: 0, total: segments.length, seconds: 0, checkout_session_id: null, payment_intent_id: null,
    // A lease from the start: no cloud step or stalled-chain recovery takes it before the computer claims it.
    lease_token: 'local:redo', lease_until: new Date(Date.now() + 10 * 60_000).toISOString(),
    error: 'Being recorded again on the owner\u2019s computer; the current audiobook stays live until it is finished.',
    decided_by: 'local-redo', decided_at: now, created_at: now, updated_at: now,
  };
  await insert(n);
  logger.info({ event: 'narration.redo', narration: n.id, book: bookId, parts: n.total }, 'Audiobook redo planned');
  return n;
}

// Registered with payments: a paid narration checkout marks the order paid and issues a 21% VAT invoice.
setNarrationPaidHandler(async (paid) => {
  const n = await getNarration(paid.narrationId);
  if (!n || n.owner_id !== paid.userId) return;
  if (n.status === 'awaiting_payment') {
    await update(n.id, { status: 'paid', checkout_session_id: paid.checkoutSessionId, payment_intent_id: paid.paymentIntentId });
    logger.info({ event: 'narration.paid', narration: n.id, book: n.book_id }, 'Narration order paid');
  }
  await issueInvoice({
    checkoutSessionId: paid.checkoutSessionId, paymentIntentId: paid.paymentIntentId, userId: paid.userId, buyerEmail: paid.email,
    buyerName: paid.name, buyerCountry: paid.country, currency: paid.currency, kind: 'service', withdrawalWaiverAt: null,
    lines: [{ bookId: n.book_id, title: `Natural audiobook narration: ${n.title} (${n.voice})`, gross: paid.amountTotal || n.price_cents }],
  }).catch((err) => logger.error({ err, event: 'payments.invoice_failed', narration: n.id }, 'Narration invoice failed'));
});

// ---------------------------------------------------------------------------------------------- admin

export async function decide(admin: Identity, id: string, decision: 'approve' | 'decline' | 'resume') {
  const n = await getNarration(id);
  if (!n) throw new NarrationError('Narration not found.', 404);
  const at = new Date().toISOString();
  if (decision === 'approve') {
    if (n.status !== 'paid') throw new NarrationError('Only paid orders can be approved.', 409);
    if (!freeTier()) provider(); // fails clearly when neither the free tier nor Gemini is configured
    await update(id, { status: 'approved', decided_by: admin.id, decided_at: at, error: null });
  } else if (decision === 'resume') {
    if (n.status !== 'failed' && n.status !== 'running') throw new NarrationError('Only a stopped narration can be resumed.', 409);
    await update(id, { status: 'approved', error: null, lease_until: null, lease_token: null, segments: n.segments.map((s) => ({ ...s, attempts: 0 })) });
  } else {
    if (!['paid', 'failed'].includes(n.status)) throw new NarrationError('Only paid or failed orders can be declined.', 409);
    if (n.payment_intent_id) await refundPayment(n.payment_intent_id, 0);
    await update(id, { status: 'refunded', decided_by: admin.id, decided_at: at });
  }
  return summary((await getNarration(id))!);
}

// ---------------------------------------------------------------------------------------------- narrating

/** Narrate the next segment of one book (or of the next book waiting); returns whether work remains. */
export async function step(id?: string): Promise<{ id: string | null; more: boolean; resumeAt?: string }> {
  const candidates = id ? [await getNarration(id)].filter(Boolean) as Narration[] : (await listNarrations(['approved', 'running'])).map((n) => n);
  for (const listed of candidates) {
    const n = (id ? listed : await getNarration(listed.id))!;
    if (!['approved', 'running'].includes(n.status) || n.done >= n.total) continue;
    // Narrated on the owner's computer (Kokoro): never add a part in a second, cloud voice.
    if (isLocalNarration(n)) continue;
    const token = await claim(n);
    if (!token) continue;
    let seg = n.segments[n.done]!;
    const { chapters } = await bookContent(n.book_id);
    const language = speakableLanguage(await bookLanguage(n.book_id));
    let text = segmentText(chapters as unknown as Chapter[], seg, language);
    // The author changed the book after the order, so the plan points at paragraphs that moved or are gone.
    // Before the first part, plan again from the current text; later, stop rather than record silence or
    // skip text (2026-11-18, The Revelation Protocol).
    if (!text.trim()) {
      const fresh = planSegments(chapters as unknown as Chapter[]);
      if (n.done === 0 && fresh.length) {
        await update(n.id, { segments: fresh as Narration['segments'], total: fresh.length });
        n.segments = fresh as Narration['segments']; n.total = fresh.length;
        seg = n.segments[0]!;
        text = segmentText(chapters as unknown as Chapter[], seg, language);
      } else {
        await update(n.id, { status: 'failed', lease_until: null, lease_token: null, error: 'The book changed after this narration was planned, so the remaining parts no longer match its text. Nothing more was spent. Narrate it again from part 1 on the owner’s computer (--from-start).' });
        return { id: n.id, more: false };
      }
    }
    const budget = Math.ceil(n.estimate_micros * 1.5);
    if (n.spent_micros + costMicros(seg.chars / 15, seg.chars) > budget) {
      await update(n.id, { status: 'failed', error: 'The approved budget would be exceeded; nothing more was spent.', lease_until: null, lease_token: null });
      return { id: n.id, more: false };
    }
    try {
      const { mp3, seconds, provider: used } = await speakToMp3(text, n.voice, await bookLanguage(n.book_id));
      await putObject(segKey(n.id, n.done), mp3, 'audio/mpeg');
      const segments = n.segments.map((s, i) => (i === n.done ? { ...s, seconds: Math.round(seconds * 100) / 100, bytes: mp3.length, provider: used } : s));
      const done = n.done + 1;
      await update(n.id, {
        // Free-tier segments cost nothing; only Gemini segments count against the approved budget.
        segments, done, seconds: n.seconds + seconds, spent_micros: n.spent_micros + (used === 'gemini' ? costMicros(seconds, text.length) : 0),
        status: done >= n.total ? 'done' : 'running', lease_until: null, lease_token: null, error: null,
      });
      if (done >= n.total) {
        logger.info({ event: 'narration.done', narration: n.id, book: n.book_id }, 'Narration complete');
        await markNarrated({ ...n, segments, seconds: n.seconds + seconds });
      }
      return { id: n.id, more: done < n.total };
    } catch (err) {
      // Google's quota (e.g. the free tier's 10 speech requests a day): retrying cannot help, so pause at once
      // with a plain explanation; nothing is lost and an administrator resumes once the quota allows.
      // Owner request 2026-11-16: on the free tier, wait for Google's limit to reset and continue by itself.
      // The narration stays 'running' with its lease held until then, so nothing narrates early; the next
      // step is started by the step route (a short wait), the daily cron, or anyone opening the narration.
      const quota = quotaProblem(err);
      if (quota) {
        const hits = (seg.quotaHits ?? 0) + 1;
        const at = quotaResumeAt(err, quota.daily || hits > QUOTA_MINUTE_RETRIES);
        logger.warn({ event: 'narration.quota_exceeded', narration: n.id, segment: n.done, daily: quota.daily, resumeAt: at.toISOString() }, 'Narration waiting for the Gemini quota');
        await update(n.id, {
          status: 'running', lease_token: null, lease_until: at.toISOString(),
          segments: n.segments.map((s, i) => (i === n.done ? { ...s, quotaHits: hits } : s)),
          error: waitingMessage(quota, at, n.done, n.total),
        });
        return { id: n.id, more: false, resumeAt: at.toISOString() };
      }
      const attempts = (seg.attempts ?? 0) + 1;
      const segments = n.segments.map((s, i) => (i === n.done ? { ...s, attempts } : s));
      const failed = attempts >= MAX_ATTEMPTS;
      logger.warn({ err, event: 'narration.step_failed', narration: n.id, segment: n.done, attempts }, 'Narration step failed');
      await update(n.id, { segments, status: failed ? 'failed' : 'running', error: failed ? `Segment ${n.done + 1} failed ${attempts} times: ${err instanceof Error ? err.message.slice(0, 300) : 'error'}` : null, lease_until: null, lease_token: null });
      return { id: n.id, more: !failed };
    }
  }
  return { id: null, more: false };
}

/** Per-minute limits are retried this many times for one part before waiting for the daily reset. */
export const QUOTA_MINUTE_RETRIES = 5;

/** Google's "retry in 17h58m51.04s" as milliseconds. */
export function retryDelayMs(text: string): number | null {
  const m = /retry in (?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)s/i.exec(text);
  if (!m) return null;
  return ((Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 60 + Number(m[3])) * 1000;
}

/**
 * When to try again after a quota error: Google's own "retry in", plus a margin; otherwise a minute for a
 * per-minute limit, or 08:10 UTC for a daily one (Gemini's daily quota resets at midnight Pacific time).
 */
export function quotaResumeAt(err: unknown, daily: boolean, now = new Date()): Date {
  const text = err instanceof Error ? err.message : String(err ?? '');
  const hinted = retryDelayMs(text);
  if (hinted !== null && (!daily || hinted > 60_000)) return new Date(now.getTime() + hinted + (daily ? 5 * 60_000 : 5_000));
  if (!daily) return new Date(now.getTime() + 65_000);
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 8, 10));
  if (next.getTime() <= now.getTime()) next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

const waitingMessage = (quota: { daily: boolean }, at: Date, done: number, total: number) => {
  const when = at.toISOString().replace('T', ' ').slice(0, 16);
  return quota.daily
    ? `Waiting for Google's free daily limit to reset. Narration continues by itself at about ${when} UTC (${done} of ${total} parts recorded; nothing is lost). To finish sooner, turn on billing for the Gemini key in Google AI Studio.`
    : `Waiting a minute for Google's per-minute limit; narration continues by itself at about ${when} UTC.`;
};

/** Narrations waiting for a quota reset whose time has come, and older quota pauses from before 2026-11-16. */
export async function narrationsDue(now = Date.now()): Promise<string[]> {
  const due: string[] = [];
  for (const listed of await listNarrations(['approved', 'running', 'failed'])) {
    const n = await getNarration(listed.id);
    if (!n || n.done >= n.total || isLocalNarration(n)) continue;
    if (n.status === 'failed') {
      if (!/^Paused: .*(quota|free tier)/i.test(n.error ?? '')) continue;
      await update(n.id, { status: 'running', lease_until: null, lease_token: null });
      due.push(n.id);
    } else if (!n.lease_until || Date.parse(n.lease_until) <= now) due.push(n.id);
  }
  return due;
}

/**
 * The daily catch-up for narrations finished in the last 23 hours, in case listing the audiobook or emailing its author
 * failed at that moment. Resend remembers each narration's key for 24 hours, so nobody gets the email twice.
 */
export async function catchUpFinished(now = Date.now()): Promise<number> {
  const recent = (await listNarrations(['done'])).filter((n) => now - Date.parse(n.updated_at) < 23 * 3_600_000).slice(0, 10);
  for (const { id } of recent) { const n = await getNarration(id); if (n) await markNarrated(n); }
  return recent.length;
}

/** A Gemini "quota exceeded" (HTTP 429, RESOURCE_EXHAUSTED) as a message an administrator can act on. */
export function quotaProblem(err: unknown): { daily: boolean; message: string } | null {
  const text = err instanceof Error ? err.message : String(err ?? '');
  if (!/RESOURCE_EXHAUSTED|"code":\s*429|Quota exceeded|exceeded your current quota/i.test(text)) return null;
  const freeTier = /free_tier|FreeTier|Free Tier/i.test(text);
  const daily = /PerDay|per day/i.test(text);
  const retry = /retry in ((?:\d+h)?(?:\d+m)?\d+(?:\.\d+)?s)/i.exec(text)?.[1]?.replace(/\.\d+s$/, 's');
  return {
    daily,
    message: freeTier
      ? `Paused: the Gemini API key is on Google's free tier, which allows only a few narration requests ${daily ? 'a day' : 'a minute'}. Turn on billing for the key in Google AI Studio (aistudio.google.com → API keys → Set up billing), then press Resume. Nothing recorded so far is lost.`
      : `Paused: Gemini's ${daily ? 'daily' : 'per-minute'} quota for this API key was reached${retry ? ` (Google says retry in ${retry})` : ''}. Press Resume later, or raise the quota in Google AI Studio. Nothing recorded so far is lost.`,
  };
}

// ---------------------------------------------------------------------------------------------- samples

const samples = new Map<NarrationVoice, Promise<Uint8Array>>();
/** One short sample per voice, generated on the first request and kept in storage. */
export function voiceSample(voice: string): Promise<Uint8Array> {
  if (!NARRATION_VOICES.includes(voice as NarrationVoice)) return Promise.reject(new NarrationError('Unknown voice.', 404));
  const v = voice as NarrationVoice;
  const key = `narrations/samples/${v}-v1.mp3`;
  if (!samples.has(v)) {
    const p = getObject(key).catch(async () => {
      const { mp3 } = await speakToMp3(SAMPLE_TEXT, v);
      await putObject(key, mp3, 'audio/mpeg');
      return mp3;
    });
    p.catch(() => samples.delete(v));
    samples.set(v, p);
  }
  return samples.get(v)!;
}

// ---------------------------------------------------------------------------------------------- readers

/** The finished narration a reader may hear: everything when entitled, the preview part otherwise. */
export async function readerManifest(bookId: string, access: 'full' | 'preview') {
  const n = await finishedForBook(bookId);
  if (!n) return null;
  const { chapters } = await bookContent(bookId);
  const preview = access === 'full' ? null : previewChapters(chapters as never) as unknown as Chapter[];
  // `bytes` lets the player use one continuous stream (owner request 2026-11-26: keep playing with the phone locked).
  const segments = n.segments.map((s, i) => ({ n: i, chapter: s.chapter, from: s.from, to: s.to, seconds: s.seconds ?? 0, bytes: (s as { bytes?: number }).bytes ?? 0 }))
    .filter((s) => !preview || inPreview(n.segments[s.n]!, preview));
  return { voice: localVoiceLabel(n) ?? n.voice, seconds: Math.round(n.seconds), access, segments };
}

export async function readerSegment(bookId: string, index: number, access: 'full' | 'preview') {
  const manifest = await readerManifest(bookId, access);
  if (!manifest?.segments.some((s) => s.n === index)) throw new NarrationError(access === 'preview' ? 'Buy this book to hear the rest of it.' : 'Narration not found.', access === 'preview' ? 403 : 404);
  const n = (await finishedForBook(bookId))!;
  return getObject(segKey(n.id, index));
}

/**
 * The audiobook as one continuous stream from part `from` to the end (owner request 2026-11-26: it stopped when the
 * phone locked, because a locked phone may refuse to start the next file). The parts are constant-bitrate MP3s
 * without tags, so they join byte for byte. Phones fetch audio in byte ranges; each answer carries at most
 * `maxChunk` bytes (a Vercel response must stay under 4.5 MB) and the player simply asks for the next range.
 */
export const STREAM_CHUNK = 3_500_000;
export function streamPlan(parts: { n: number; bytes: number }[], start: number, maxChunk = STREAM_CHUNK) {
  const total = parts.reduce((t, p) => t + p.bytes, 0);
  if (start < 0 || start >= total) return { total, slices: [] as { n: number; from: number; to: number }[], end: start - 1 };
  const end = Math.min(total - 1, start + maxChunk - 1);
  const slices: { n: number; from: number; to: number }[] = [];
  let offset = 0;
  for (const p of parts) {
    const a = offset, b = offset + p.bytes - 1;
    offset += p.bytes;
    if (b < start) continue;
    if (a > end) break;
    slices.push({ n: p.n, from: Math.max(start, a) - a, to: Math.min(end, b) - a });
  }
  return { total, slices, end };
}

/** The parts the stream joins, in order: those the reader may hear, from `from`; null when a size is unknown. */
export async function readerStreamParts(bookId: string, from: number, access: 'full' | 'preview') {
  const manifest = await readerManifest(bookId, access);
  if (!manifest) throw new NarrationError('Narration not found.', 404);
  const parts = manifest.segments.filter((s) => s.n >= from);
  if (!parts.length) throw new NarrationError(access === 'preview' ? 'Buy this book to hear the rest of it.' : 'Narration not found.', access === 'preview' ? 403 : 404);
  if (parts.some((p) => !p.bytes)) return null;
  const n = (await finishedForBook(bookId))!;
  return { parts: parts.map((p) => ({ n: p.n, bytes: p.bytes })), load: (index: number) => getObject(segKey(n.id, index)) };
}

export { PaymentError };
