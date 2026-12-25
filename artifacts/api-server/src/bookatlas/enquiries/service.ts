import { randomUUID } from 'node:crypto';
import { isNarratorVoice } from '@workspace/bookatlas-catalog/voices';
import { getObject, listObjects, putObject, removeObject } from '../ebookPrep/store.js';

/**
 * Book enquiries (owner request 2026-11-18): "Start my book" and the other contact buttons were mailto links,
 * which do nothing on a computer or phone without an email app. Visitors now send the form on the site; each
 * enquiry is a small JSON file in the private book storage (no new table), and administrators answer by email.
 * Retention: enquiries are deleted 12 months after they arrive (see the privacy notice).
 */
export class EnquiryError extends Error { constructor(message: string, readonly status = 400) { super(message); } }

export const ENQUIRY_FORMATS = ['ebook', 'paperback', 'hardcover', 'audiobook'] as const;
// 'copyright': a rights holder reports a book (notice and action, EU Digital Services Act art. 16).
// 'translation': an author asks for a quote to translate their book (owner request 2026-12-24); the team replies by email.
export const ENQUIRY_TOPICS = ['start', 'print', 'premium', 'ebook', 'audiobook', 'question', 'help', 'copyright', 'translation', 'review', 'launch'] as const;
/** Early-access launch packages (owner request 2026-12-25): reserved, not yet sold. */
export const LAUNCH_TIERS = ['silver', 'gold'] as const;
/** Languages an author can ask a translation into. */
export const ENQUIRY_LANGUAGES = ['en', 'nl', 'fr', 'de', 'es', 'pt', 'other'] as const;
export type EnquiryTopic = typeof ENQUIRY_TOPICS[number];

export interface Enquiry {
  id: string; createdAt: string; topic: EnquiryTopic;
  name: string; email: string; title: string; formats: string[];
  trimSize: string; paper: string; pages: number | null; message: string;
  /** Translation enquiries: the languages asked for (absent on older enquiries). */
  languages?: string[];
  /** Audiobook requests: the narrator voice chosen from the samples, and whether characters get their own voices. */
  voice?: string; characterVoices?: boolean; tier?: 'standard' | 'complete';
  /** The ad campaign (utm_campaign) the visitor arrived from, if any. */
  campaign?: string;
  /** 'nl-launch': the Dutch launch bundle (Standard audiobook in Dutch + print-ready package). */
  bundle?: 'nl-launch';
  /** Reviews: whether the author lets BooksAtlas publish the review with their first name and book title. */
  consent?: boolean;
  /** Reviews the owner chose to show on the site (only possible with consent). */
  featured?: boolean;
  /** Early-access reservations: the package chosen. */
  launchTier?: 'silver' | 'gold';
  status: 'new' | 'answered'; answeredAt: string | null; answeredBy: string | null;
}

const FOLDER = 'enquiries';
const key = (id: string) => `${FOLDER}/${id}.json`;
const EMAIL = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,}$/i;
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);

/** The id starts with the time, so listing by name is newest first. */
const newId = () => `${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-${randomUUID().slice(0, 8)}`;
const ID = /^\d{14}-[0-9a-f]{8}$/;

export async function submitEnquiry(body: Record<string, unknown>): Promise<{ id: string; enquiry?: Enquiry }> {
  // A field people never see: bots fill it in. Pretend it worked.
  if (clean(body.website, 200)) return { id: 'received' };
  const launch = body.topic === 'launch';
  // A reservation needs only an email address; the name and note are optional.
  const name = clean(body.name, 120) || (launch ? 'Author' : '');
  const email = clean(body.email, 254).toLowerCase();
  const launchTier = launch && (LAUNCH_TIERS as readonly string[]).includes(String(body.launchTier)) ? String(body.launchTier) as typeof LAUNCH_TIERS[number] : null;
  if (launch && !launchTier) throw new EnquiryError('Please choose a package.');
  const message = clean(body.message, 4000) || (launch ? `Early access: ${launchTier} launch package` : '');
  if (!name) throw new EnquiryError('Please enter your name.');
  if (!EMAIL.test(email)) throw new EnquiryError('Please enter an email address we can reply to.');
  if (message.length < 10) throw new EnquiryError('Please tell us a little about your book or question (at least 10 characters).');
  const topic = (ENQUIRY_TOPICS as readonly string[]).includes(String(body.topic)) ? body.topic as EnquiryTopic : 'start';
  const formats = Array.isArray(body.formats) ? body.formats.map(String).filter((f) => (ENQUIRY_FORMATS as readonly string[]).includes(f)) : [];
  const languages = topic === 'translation' && Array.isArray(body.languages) ? [...new Set(body.languages.map(String).filter((l) => (ENQUIRY_LANGUAGES as readonly string[]).includes(l)))] : [];
  const pagesNum = Number(body.pages);
  const enquiry: Enquiry = {
    id: newId(), createdAt: new Date().toISOString(), topic, name, email,
    title: clean(body.title, 200), formats: [...new Set(formats)], trimSize: clean(body.trimSize, 40), paper: clean(body.paper, 40),
    pages: Number.isInteger(pagesNum) && pagesNum > 0 && pagesNum < 5000 ? pagesNum : null, message,
    ...(topic === 'translation' ? { languages } : {}),
    ...(topic === 'audiobook' && isNarratorVoice(body.voice) ? { voice: body.voice } : {}),
    ...(topic === 'audiobook' ? { tier: body.tier === 'complete' ? 'complete' as const : 'standard' as const, characterVoices: body.characterVoices === true || body.tier === 'complete' } : {}),
    ...(topic === 'review' ? { consent: body.consent === true } : {}),
    ...(launchTier ? { launchTier } : {}),
    ...(topic === 'audiobook' && body.bundle === 'nl-launch' ? { bundle: 'nl-launch' as const } : {}),
    ...(/^[\w-]{1,60}$/.test(String(body.campaign ?? '')) ? { campaign: String(body.campaign) } : {}),
    status: 'new', answeredAt: null, answeredBy: null,
  };
  await putObject(key(enquiry.id), new TextEncoder().encode(JSON.stringify(enquiry)), 'application/json');
  return { id: enquiry.id, enquiry };
}

async function read(id: string): Promise<Enquiry> {
  if (!ID.test(id)) throw new EnquiryError('Enquiry not found.', 404);
  try { return JSON.parse(new TextDecoder().decode(await getObject(key(id)))) as Enquiry; } catch { throw new EnquiryError('Enquiry not found.', 404); }
}

export async function listEnquiries(): Promise<Enquiry[]> {
  const keys = await listObjects(FOLDER, 200);
  const all = await Promise.all(keys.map((k) => read(k.slice(FOLDER.length + 1, -'.json'.length)).catch(() => null)));
  return all.filter((e): e is Enquiry => !!e);
}

export async function setAnswered(id: string, answered: boolean, by: string): Promise<Enquiry> {
  const e = await read(id);
  const next: Enquiry = { ...e, status: answered ? 'answered' : 'new', answeredAt: answered ? new Date().toISOString() : null, answeredBy: answered ? by : null };
  await putObject(key(id), new TextEncoder().encode(JSON.stringify(next)), 'application/json');
  return next;
}

/** Shows or hides a review on the site. Only a review the author allowed to be published can be shown. */
export async function setFeatured(id: string, featured: boolean): Promise<Enquiry> {
  const e = await read(id);
  if (e.topic !== 'review') throw new EnquiryError('Only reviews can be shown on the site.', 400);
  if (featured && !e.consent) throw new EnquiryError('This author did not allow the review to be published.', 400);
  const next: Enquiry = { ...e, featured };
  await putObject(key(id), new TextEncoder().encode(JSON.stringify(next)), 'application/json');
  reviewCache = null;
  return next;
}

export interface PublicReview { id: string; firstName: string; title: string; text: string; at: string }
/** What the site may show of a review: first name, book title and the words, nothing else (consent text 2026-12-25). */
export const publicReview = (e: Enquiry): PublicReview => ({ id: e.id, firstName: e.name.trim().split(/\s+/)[0] ?? '', title: e.title, text: e.message, at: e.createdAt });
export const showable = (e: Enquiry) => e.topic === 'review' && e.consent === true && e.featured === true;

let reviewCache: { at: number; reviews: PublicReview[] } | null = null;
/** The reviews shown on the site, newest first, cached for five minutes. */
export async function featuredReviews(now = Date.now()): Promise<PublicReview[]> {
  if (reviewCache && now - reviewCache.at < 300_000) return reviewCache.reviews;
  const reviews = (await listEnquiries()).filter(showable).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12).map(publicReview);
  reviewCache = { at: now, reviews };
  return reviews;
}

/** Retention: 12 months after the enquiry arrived, except reviews shown on the site with the author's consent, which
 * stay until the author asks to remove them (then the owner hides or deletes them). */
export async function purgeOldEnquiries(now = Date.now()) {
  const year = 365 * 86_400_000;
  for (const e of await listEnquiries()) {
    const age = now - Date.parse(e.createdAt);
    if (age > year && !showable(e)) await removeObject(key(e.id)).catch(() => undefined);
  }
}
