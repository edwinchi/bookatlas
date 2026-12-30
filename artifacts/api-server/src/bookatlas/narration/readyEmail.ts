/**
 * "Your audiobook is ready" (owner request 2026-12-30): the moment a book's first narration is finished, its author
 * gets one email, in their site language, with a button that opens the audiobook's price box on the Publish page.
 * A finished audiobook is included with the eBook until the author prices it, so an unpriced one earns nothing extra.
 * A service message about the author's own order: sent once per narration, never for a book recorded again, for one
 * that already has a price, or for the free classics (which have no author account). It never blocks the narration.
 */
import { st, translator, type ServerLang } from '@workspace/bookatlas-catalog/server-text';
import { MIN_AUDIO_PRICE } from '@workspace/bookatlas-catalog/publishing';
import type { Book } from '@workspace/bookatlas-catalog/types';
import { logger } from '../../lib/logger.js';
import { submissionForBook } from '../ebookPrep/submissions.js';
import { AUTHOR_SHARE } from '../payments/authorSales.js';
import { sellerDetails } from '../payments/invoices.js';
import { langOf } from '../reader/service.js';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const LOCALE: Record<ServerLang, string> = { en: 'en-GB', nl: 'nl-NL', fr: 'fr-FR' };
/** The suggested add-on price runs from the lowest allowed price to this (the price box suggests about €2–5 too). */
const SUGGESTED_MAX = 4.99;
const RETRY_AFTER_MS = 1_200;

let appUrl = 'https://booksatlas.app';
export function setReadyEmailUrl(url: string) { appUrl = url.replace(/\/+$/, ''); }

/** The address that opens the price box of this book's audiobook (after signing in, if need be). */
export const audioPriceLink = (bookId: string, base = appUrl) => `${base}/user-portal?view=publish&audiobook=${encodeURIComponent(bookId)}`;

/** `price`: the eBook's own price; a free eBook has readers rather than buyers. */
export function audiobookReadyEmail(book: { id: string; title: string; seconds: number; price: number }, lang: ServerLang, base = appUrl) {
  const t = translator(lang);
  const money = (euros: number) => new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency: 'EUR' }).format(euros);
  const minutes = Math.max(1, Math.round(book.seconds / 60));
  const length = minutes < 60 ? t(st('{n} min'), { n: minutes }) : t(st('{h} h {m} min'), { h: Math.floor(minutes / 60), m: minutes % 60 });
  const link = audioPriceLink(book.id, base);
  const share = `${Math.round(AUTHOR_SHARE * 100)}${lang === 'fr' ? '\u202f' : ''}%`;

  const subject = t(st('Your audiobook is ready: {title}'), { title: book.title });
  const ready = t(st('The audiobook of “{title}” is finished ({length}) and live on BooksAtlas.'), { title: book.title, length });
  const now = t(st('Until you set a price, it is included with your eBook at no extra charge. With a price, readers add it to the eBook and you keep {share} of every audiobook sale, excluding VAT.'), { share });
  const suggestion = t(st('Our suggestion: between {low} and {high}. You can change it at any time.'), { low: money(MIN_AUDIO_PRICE), high: money(SUGGESTED_MAX) });
  const button = t(st('Set your audiobook price'));
  const keep = book.price > 0
    ? t(st('Readers who bought your eBook before you set a price keep the whole audiobook. Would you rather keep it included? Then you do not need to do anything.'))
    : t(st('Your eBook is free: once you set a price, readers hear a free preview and pay for the whole audiobook. Would you rather keep it included? Then you do not need to do anything.'));
  const why = t(st('You receive this email once, because the audiobook of your book is finished.'));
  const seller = sellerDetails();
  const company = ['BooksAtlas', seller.name, seller.address.replace('The Netherlands', t(st('The Netherlands'))).replace(/\n/g, ', '), t(st('Chamber of Commerce (KvK) {kvk}'), { kvk: seller.kvk }), seller.email].join(' · ');

  const text = [ready, '', now, suggestion, '', button, link, '', keep, '', why, company].join('\n');
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<div style="max-width:560px;margin:auto;padding:24px 16px">
<p style="font-size:20px;font-weight:bold;margin:0 0 16px">BooksAtlas</p>
<div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:20px">
<h1 style="margin:0 0 12px;font-size:18px;line-height:1.4">${esc(ready)}</h1>
<p style="margin:0 0 12px;font-size:15px;line-height:1.5">${esc(now)}</p>
<p style="margin:0 0 20px;font-size:15px;line-height:1.5">${esc(suggestion)}</p>
<p style="margin:0 0 20px"><a href="${esc(link)}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${esc(button)}</a></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#334155">${esc(keep)}</p>
</div>
<p style="margin:16px 0 4px;font-size:12px;color:#64748b">${esc(why)}</p>
<p style="margin:0;font-size:12px;color:#64748b">${esc(company)}</p>
</div></body></html>`;
  return { subject, text, html };
}

/**
 * Tell the author. `book` is the store's record just listed as an audiobook; `recordedBefore`: an earlier narration of
 * this book was already finished. Never throws; returns whether the email was accepted.
 */
export async function sendAudiobookReady(n: { id: string; seconds: number }, book: Pick<Book, 'id' | 'title' | 'price' | 'audioPrice'> | null, recordedBefore: boolean): Promise<boolean> {
  const from = process.env.EMAIL_FROM?.trim();
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!book || recordedBefore || (book.audioPrice ?? 0) > 0) return false;
  try {
    const submission = await submissionForBook(book.id);
    const to = submission?.data.ownerEmail?.trim();
    if (!submission || !to?.includes('@')) return false; // also: a deleted account
    if (!from || !apiKey) {
      logger.warn({ event: 'narration.ready_email_unconfigured', narration: n.id }, 'Audiobook-ready email not sent: RESEND_API_KEY and EMAIL_FROM are not set');
      return false;
    }
    const body = JSON.stringify({ from, to: [to], reply_to: sellerDetails().email, ...audiobookReadyEmail({ id: book.id, title: book.title, seconds: n.seconds, price: book.price }, await langOf(submission.owner_id)) });
    // One retry: Resend's idempotency key makes sure a repeated request never becomes a second email.
    for (let attempt = 1; ; attempt += 1) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `audiobook-ready/${n.id}` },
        body, signal: AbortSignal.timeout(5_000),
      }).catch((err) => { if (attempt === 2) throw err; return null; });
      // 409: this narration's email was already accepted (a first try that timed out, or the daily catch-up).
      if (res?.status === 409) return true;
      if (res?.ok) { logger.info({ event: 'narration.ready_email_sent', narration: n.id, book: book.id }, 'Author told that the audiobook is ready'); return true; }
      if (attempt === 2 || (res && res.status < 500 && res.status !== 429)) {
        logger.warn({ status: res?.status, event: 'narration.ready_email_rejected', narration: n.id }, 'Audiobook-ready email rejected by Resend');
        return false;
      }
      await new Promise((r) => setTimeout(r, RETRY_AFTER_MS));
    }
  } catch (err) {
    logger.warn({ err, event: 'narration.ready_email_failed', narration: n.id }, 'Audiobook-ready email could not be sent');
    return false;
  }
}
