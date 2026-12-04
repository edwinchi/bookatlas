/**
 * Order confirmation email (owner request 2026-12-04). EU consumer law (Consumer Rights Directive art. 8(7)) asks
 * the seller to confirm a distance contract on a durable medium, and for digital content to confirm the buyer's
 * consent to immediate access and the loss of the 14-day withdrawal right. Sent through Resend in the buyer's site
 * language, once per checkout (Resend's idempotency key), and never blocks the purchase: the book is already unlocked.
 */
import { st, translator, type ServerLang } from '@workspace/bookatlas-catalog/server-text';
import { logger } from '../../lib/logger.js';
import { invoiceNumber, sellerDetails, type Invoice } from './invoices.js';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const LOCALE: Record<ServerLang, string> = { en: 'en-GB', nl: 'nl-NL', fr: 'fr-FR' };

/** The email in the buyer's language: subject, plain text and HTML. */
export function orderConfirmationEmail(invoice: Invoice, lang: ServerLang, appUrl: string) {
  const t = translator(lang);
  const seller = sellerDetails();
  const money = (cents: number) => new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency: invoice.currency.toUpperCase() }).format(cents / 100);
  const date = (iso: string) => new Date(iso).toLocaleString(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
  const number = invoiceNumber(invoice);
  const library = `${appUrl}/user-portal`;
  const refunds = `${appUrl}/refunds`;
  const rate = `${(invoice.vat_rate_bp / 100).toLocaleString(LOCALE[lang])}%`;

  const subject = t(st('Your BooksAtlas order {number}'), { number });
  const greeting = invoice.buyer_name ? t(st('Thank you for your order, {name}.'), { name: invoice.buyer_name }) : t(st('Thank you for your order.'));
  const ready = t(st('Your eBooks are in your library on BooksAtlas and open in the reader on any device.'));
  const total = invoice.amount_vat > 0
    ? t(st('Total {total}, including {vat} VAT ({rate}).'), { total: money(invoice.amount_gross), vat: money(invoice.amount_vat), rate })
    : t(st('Total {total}. No VAT: you are outside the EU.'), { total: money(invoice.amount_gross) });
  const waiver = invoice.withdrawal_waiver_at
    ? t(st('On {date} you asked for immediate access to your eBooks and confirmed that you then lose the 14-day right of withdrawal. A faulty book is always refunded: {link}'), { date: date(invoice.withdrawal_waiver_at), link: refunds })
    : t(st('You may withdraw from this purchase within 14 days without giving a reason: {link}'), { link: refunds });
  const invoiceLine = t(st('Your invoice {number} is under “Orders & invoices” at the top of the store: {link}'), { number, link: `${appUrl}/` });
  const sellerLine = [seller.name, seller.address.replace('The Netherlands', t(st('The Netherlands'))).replace(/\n/g, ', '), t(st('Chamber of Commerce (KvK) {kvk}'), { kvk: seller.kvk }), t(st('VAT {vatId}'), { vatId: seller.vatId }), seller.email].join(' · ');
  const keep = t(st('This email confirms your purchase. Please keep it for your records.'));
  const open = t(st('Open my library'));
  const seller_ = t(st('Seller'));

  const text = [greeting, '', ready, `${open}: ${library}`, '',
    ...invoice.lines.map((l) => `- ${l.title}: ${money(l.gross)}`), '', total, '', waiver, '', invoiceLine, '', `${seller_}: ${sellerLine}`, '', keep].join('\n');

  const rows = invoice.lines.map((l) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e2e8f0">${esc(l.title)}</td><td style="padding:6px 0;border-bottom:1px solid #e2e8f0;text-align:right;white-space:nowrap">${esc(money(l.gross))}</td></tr>`).join('');
  const linked = (s: string, url: string) => esc(s).replace(esc(url), `<a href="${esc(url)}" style="color:#4f46e5">${esc(url)}</a>`);
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<div style="max-width:560px;margin:auto;padding:24px 16px">
<p style="font-size:20px;font-weight:bold;margin:0 0 4px">BooksAtlas</p>
<p style="color:#64748b;font-size:12px;margin:0 0 20px">${esc(subject)}</p>
<div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:20px">
<p style="margin:0 0 8px;font-size:16px;font-weight:bold">${esc(greeting)}</p>
<p style="margin:0 0 16px;line-height:1.5">${esc(ready)}</p>
<p style="margin:0 0 20px"><a href="${esc(library)}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-weight:bold;padding:10px 18px;border-radius:8px">${esc(open)}</a></p>
<table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">${rows}</table>
<p style="margin:12px 0 0;font-weight:bold">${esc(total)}</p>
<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#334155">${linked(waiver, refunds)}</p>
<p style="margin:12px 0 0;font-size:13px;line-height:1.5;color:#334155">${linked(invoiceLine, library)}</p>
</div>
<p style="margin:16px 0 4px;font-size:11px;color:#64748b">${esc(seller_)}: ${esc(sellerLine)}</p>
<p style="margin:0;font-size:11px;color:#64748b">${esc(keep)}</p>
</div></body></html>`;
  return { subject, text, html };
}

/** Sends the confirmation once per checkout. Never throws; returns whether Resend accepted it. */
export async function sendOrderConfirmation(invoice: Invoice, lang: ServerLang, appUrl: string): Promise<boolean> {
  const from = process.env.EMAIL_FROM?.trim();
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!invoice.buyer_email || !from || !apiKey) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `order-confirmation/${invoice.checkout_session_id}` },
      body: JSON.stringify({ from, to: [invoice.buyer_email], ...orderConfirmationEmail(invoice, lang, appUrl) }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) logger.warn({ status: res.status, event: 'payments.confirmation_rejected', invoice: invoice.seq }, 'Order confirmation rejected by Resend');
    return res.ok;
  } catch (err) {
    logger.warn({ err, event: 'payments.confirmation_failed', invoice: invoice.seq }, 'Order confirmation could not be sent');
    return false;
  }
}
