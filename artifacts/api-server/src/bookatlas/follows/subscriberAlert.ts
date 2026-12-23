import type { Book } from '@workspace/bookatlas-catalog/types';
import { st, translator } from '@workspace/bookatlas-catalog/server-text';
import { logger } from '../../lib/logger.js';
import { bookatlasDb } from '../db/supabaseClient.js';
import { eligibleReader, sendingAllowed, unsubscribeToken } from '../publishing/campaigns.js';
import type { MailLang } from '../reader/service.js';
import { emailConfigured } from './service.js';

/**
 * New-book alerts for subscribers (owner request 2026-12-23): when an author publishes a new book, every reader who
 * switched on "New books on BooksAtlas" gets one e-mail about it. Only rows that pass eligibleReader (a real,
 * explicit opt-in: not demo data, not suppressed, consent time and source recorded) are used, so generated test rows
 * are never mailed. Outside BOOKATLAS_EMAIL_MODE=live only the approved test inboxes receive it. Readers who follow
 * the author already get the follower e-mail and are skipped. Every e-mail has a one-click unsubscribe link.
 */
export interface AlertRow {
  email: string; tags?: unknown; status?: string; is_demo?: boolean; suppressed?: boolean;
  marketing_consent_at?: string | null; marketing_consent_source?: string | null;
}

/** The tag that records the language a reader chose when they opted in. */
export const langTag = (lang: MailLang) => `lang:${lang}`;
export function rowLang(tags: unknown): MailLang {
  const list = Array.isArray(tags) ? tags : [];
  return list.includes('lang:nl') ? 'nl' : list.includes('lang:fr') ? 'fr' : 'en';
}

/** Who gets the alert: eligible, allowed in this e-mail mode, not already told as a follower, each address once. */
export function alertRecipients(rows: AlertRow[], skip: Set<string>, allowed: (email: string) => boolean = sendingAllowed) {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const email = r.email?.toLowerCase();
    if (!email || seen.has(email) || skip.has(email) || !eligibleReader(r) || !allowed(email)) return false;
    seen.add(email);
    return true;
  });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function subscriberEmail(book: Book, email: string, appUrl: string, lang: MailLang = 'en') {
  const t = translator(lang);
  const link = `${appUrl}/books/${encodeURIComponent(book.id)}`;
  const unsubscribe = `${appUrl}/api/reader-unsubscribe?token=${unsubscribeToken(email)}`;
  const blurb = book.synopsis.replace(/\s+/g, ' ').trim().slice(0, 400);
  const cover = book.coverImage ? (book.coverImage.startsWith('/') ? appUrl + book.coverImage.replace(/\.jpg$/, '-w360.jpg') : book.coverImage) : '';
  return {
    to: [email],
    subject: t(st('New on BooksAtlas: {title} by {author}'), { title: book.title, author: book.author }),
    html: `<!doctype html><html lang="${lang}"><body style="font-family:Arial,sans-serif;color:#0f172a;max-width:560px;margin:auto;padding:16px">
<p style="color:#64748b;font-size:12px">${esc(t(st('A new book was just published on BooksAtlas.')))}</p>
<h1 style="font-size:20px;margin:8px 0">${esc(book.title)}</h1>
<p style="margin:0 0 12px;color:#334155">${esc(t(st('By {author}'), { author: book.author }))}</p>
${cover ? `<p><a href="${link}"><img src="${esc(cover)}" alt="${esc(t(st('Cover of {title}'), { title: book.title }))}" width="180" style="border-radius:8px"></a></p>` : ''}
<p style="line-height:1.5">${esc(blurb)}${book.synopsis.length > 400 ? '…' : ''}</p>
<p><a href="${link}" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(t(st('Read a free preview')))}</a></p>
<p style="color:#94a3b8;font-size:11px;margin-top:24px">${esc(t(st('You switched on new-book e-mails on BooksAtlas · Atlantean Globals Services, Zwolle, the Netherlands.')))} <a href="${unsubscribe}" style="color:#94a3b8">${esc(t(st('Stop these e-mails')))}</a>.</p>
</body></html>`,
    headers: { 'List-Unsubscribe': `<${unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
}

/** Tell every opted-in subscriber about a newly published book (batches of 100 through Resend); never throws. */
export async function announceToSubscribers(book: Book, appUrl: string, followerEmails: string[] = []) {
  if (!bookatlasDb) return { sent: 0, eligible: 0 };
  const read = await bookatlasDb.from('subscribers')
    .select('email,tags,status,is_demo,suppressed,marketing_consent_at,marketing_consent_source')
    .eq('status', 'subscribed').eq('is_demo', false).eq('suppressed', false)
    .not('marketing_consent_at', 'is', null).limit(50_000);
  if (read.error) { logger.warn({ event: 'subscribers.alert_failed', book: book.id }, 'New-book alert: subscribers could not be read'); return { sent: 0, eligible: 0 }; }
  const recipients = alertRecipients(read.data as AlertRow[], new Set(followerEmails.map((e) => e.toLowerCase())));
  if (!recipients.length) return { sent: 0, eligible: 0 };
  if (!emailConfigured() || !process.env.SESSION_SECRET) {
    logger.warn({ event: 'subscribers.email_unconfigured', book: book.id, eligible: recipients.length }, 'New-book alerts not sent: RESEND_API_KEY, EMAIL_FROM or SESSION_SECRET is not set');
    return { sent: 0, eligible: recipients.length };
  }
  let sent = 0;
  const done: string[] = [];
  for (let i = 0; i < recipients.length; i += 100) {
    const group = recipients.slice(i, i + 100);
    const batch = group.map((r) => ({ from: process.env.EMAIL_FROM!.trim(), ...subscriberEmail(book, r.email.toLowerCase(), appUrl, rowLang(r.tags)) }));
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`, 'Content-Type': 'application/json', 'Idempotency-Key': `new-book-${book.id}-${i}` },
      body: JSON.stringify(batch),
    }).catch((err) => { logger.warn({ err, event: 'subscribers.email_failed' }, 'New-book alert batch failed'); return null; });
    if (res?.ok) { sent += batch.length; done.push(...group.map((r) => r.email)); }
    else if (res) logger.warn({ status: res.status, event: 'subscribers.email_failed' }, 'New-book alert batch rejected');
  }
  if (done.length) await bookatlasDb.from('subscribers').update({ last_email_sent_at: Date.now() }).in('email', done).then(() => undefined, () => undefined);
  logger.info({ event: 'subscribers.announced', book: book.id, eligible: recipients.length, sent }, 'Subscribers told about a new book');
  return { sent, eligible: recipients.length };
}
