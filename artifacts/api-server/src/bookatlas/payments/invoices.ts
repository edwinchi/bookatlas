import { bookatlasDb, readAllPages } from '../db/supabaseClient.js';
import { localize, st, type ServerLang } from '@workspace/bookatlas-catalog/server-text';
import { PaymentError } from './purchases.js';
import { EU_COUNTRIES, SELLER_COUNTRY, crossBorderStatus, vatForLines, type VatScheme } from './vat.js';

/** One invoice per paid Stripe Checkout session; numbers are sequential (database identity). */
export interface Invoice {
  seq: number;
  checkout_session_id: string;
  payment_intent_id: string | null;
  user_id: string;
  buyer_email: string | null;
  buyer_name: string | null;
  buyer_country: string | null;
  vat_scheme: VatScheme;
  vat_rate_bp: number;
  currency: string;
  amount_gross: number;
  amount_net: number;
  amount_vat: number;
  lines: InvoiceLine[];
  status: 'issued' | 'refunded';
  issued_at: string;
  refunded_at: string | null;
  withdrawal_waiver_at: string | null;
  refund_requested_at: string | null;
  refund_reason: string | null;
  refund_decision: 'approved' | 'declined' | null;
  refund_decided_at: string | null;
  refund_decided_by: string | null;
}

export interface InvoiceLine { bookId: string; title: string; gross: number; net: number; vat: number }

export interface InvoiceInput {
  checkoutSessionId: string;
  paymentIntentId: string | null;
  userId: string;
  buyerEmail: string | null;
  buyerName: string | null;
  buyerCountry: string | null;
  withdrawalWaiverAt?: string | null;
  /** 'service' for narration (21% VAT); e-books otherwise. */
  kind?: 'ebook' | 'service';
  currency: string;
  lines: { bookId: string; title: string; gross: number }[];
}

const memory: Invoice[] = [];
/** The in-memory store (local stack and tests); Supabase is used when configured. */
export const memoryInvoices = () => memory;
const COLUMNS = 'seq,checkout_session_id,payment_intent_id,user_id,buyer_email,buyer_name,buyer_country,vat_scheme,vat_rate_bp,currency,amount_gross,amount_net,amount_vat,lines,status,issued_at,refunded_at,withdrawal_waiver_at,refund_requested_at,refund_reason,refund_decision,refund_decided_at,refund_decided_by';

export const invoiceNumber = (invoice: Pick<Invoice, 'seq' | 'issued_at'>) =>
  `BA-${new Date(invoice.issued_at).getUTCFullYear()}-${String(invoice.seq).padStart(6, '0')}`;

/** Idempotent: the webhook and the success page both fulfil, and Stripe retries; one invoice per session. */
export async function issueInvoice(input: InvoiceInput): Promise<Invoice> {
  const vat = vatForLines(input.lines.map((l) => l.gross), input.buyerCountry, input.kind ?? 'ebook');
  const row = {
    checkout_session_id: input.checkoutSessionId, payment_intent_id: input.paymentIntentId, user_id: input.userId,
    buyer_email: input.buyerEmail, buyer_name: input.buyerName, buyer_country: vat.country,
    vat_scheme: vat.scheme, vat_rate_bp: vat.rateBp, currency: input.currency,
    amount_gross: vat.gross, amount_net: vat.net, amount_vat: vat.vat,
    lines: input.lines.map((l, i) => ({ bookId: l.bookId, title: l.title, gross: vat.lines[i]!.gross, net: vat.lines[i]!.net, vat: vat.lines[i]!.vat })),
    status: 'issued' as const, issued_at: new Date().toISOString(), refunded_at: null,
    withdrawal_waiver_at: input.withdrawalWaiverAt && !Number.isNaN(Date.parse(input.withdrawalWaiverAt)) ? input.withdrawalWaiverAt : null,
    refund_requested_at: null, refund_reason: null, refund_decision: null, refund_decided_at: null, refund_decided_by: null,
  };
  if (!bookatlasDb) {
    const existing = memory.find((i) => i.checkout_session_id === input.checkoutSessionId);
    if (existing) return existing;
    const invoice = { ...row, seq: memory.length + 1 };
    memory.push(invoice);
    return invoice;
  }
  const inserted = await bookatlasDb.from('invoices').upsert(row, { onConflict: 'checkout_session_id', ignoreDuplicates: true });
  if (inserted.error) throw new PaymentError('The invoice could not be saved.', 503);
  const found = await bookatlasDb.from('invoices').select(COLUMNS).eq('checkout_session_id', input.checkoutSessionId).single();
  if (found.error || !found.data) throw new PaymentError('The invoice could not be read.', 503);
  return found.data as unknown as Invoice;
}

/** A full refund marks the invoice refunded; the record itself is kept (7-year fiscal retention). */
export async function markInvoiceRefunded(paymentIntentId: string) {
  const at = new Date().toISOString();
  if (!bookatlasDb) {
    for (const i of memory) if (i.payment_intent_id === paymentIntentId) { i.status = 'refunded'; i.refunded_at = at; }
    return;
  }
  const result = await bookatlasDb.from('invoices').update({ status: 'refunded', refunded_at: at }).eq('payment_intent_id', paymentIntentId);
  if (result.error) throw new PaymentError('The invoice refund could not be saved.', 503);
}

export async function invoicesOf(userId: string): Promise<Invoice[]> {
  if (!bookatlasDb) return memory.filter((i) => i.user_id === userId).sort((a, b) => b.seq - a.seq);
  const result = await bookatlasDb.from('invoices').select(COLUMNS).eq('user_id', userId).order('seq', { ascending: false });
  if (result.error) throw new PaymentError('Your invoices could not be read.', 503);
  return result.data as unknown as Invoice[];
}

export async function invoiceForUser(userId: string, seq: number): Promise<Invoice> {
  const invoice = !bookatlasDb
    ? memory.find((i) => i.seq === seq)
    : await bookatlasDb.from('invoices').select(COLUMNS).eq('seq', seq).maybeSingle().then((r) => {
      if (r.error) throw new PaymentError('The invoice could not be read.', 503);
      return r.data as unknown as Invoice | null;
    });
  // Someone else's invoice is reported as missing, never as forbidden.
  if (!invoice || invoice.user_id !== userId) throw new PaymentError('Unknown invoice.', 404);
  return invoice;
}

/**
 * Refund policy (owner request 2026-11-14): a buyer may ask for a refund within 14 days of purchase, with a
 * reason. An administrator decides, so "buy, read, refund" can be declined: the whole book opens at once,
 * and the buyer agreed at checkout that the 14-day withdrawal right ends when access starts.
 */
export const REFUND_WINDOW_DAYS = 14;
export const refundableUntil = (invoice: Pick<Invoice, 'issued_at'>) =>
  new Date(new Date(invoice.issued_at).getTime() + REFUND_WINDOW_DAYS * 86_400_000).toISOString();

export function refundState(invoice: Invoice, now = new Date()) {
  if (invoice.status === 'refunded') return 'refunded' as const;
  if (invoice.refund_decision === 'declined') return 'declined' as const;
  if (invoice.refund_requested_at) return 'requested' as const;
  return now.toISOString() <= refundableUntil(invoice) ? 'available' as const : 'expired' as const;
}

async function updateInvoice(seq: number, patch: Partial<Invoice>) {
  if (!bookatlasDb) { Object.assign(memory.find((i) => i.seq === seq)!, patch); return; }
  const result = await bookatlasDb.from('invoices').update(patch).eq('seq', seq);
  if (result.error) throw new PaymentError('The refund request could not be saved.', 503);
}

export async function requestRefund(userId: string, seq: number, reason: unknown) {
  const invoice = await invoiceForUser(userId, seq);
  const text = typeof reason === 'string' ? reason.trim() : '';
  if (text.length > 1000 || (invoice.withdrawal_waiver_at && text.length < 10)) throw new PaymentError('Please tell us in a sentence or two (10 to 1000 characters) why you want a refund.');
  const state = refundState(invoice);
  if (state === 'expired') throw new PaymentError(`Refunds can be requested up to ${REFUND_WINDOW_DAYS} days after purchase.`, 409);
  if (state !== 'available') throw new PaymentError('A refund was already requested for this order.', 409);
  await updateInvoice(seq, { refund_requested_at: new Date().toISOString(), refund_reason: text || 'Withdrawal within 14 days (no reason required).' });
}

export async function refundRequests(): Promise<Invoice[]> {
  if (!bookatlasDb) return memory.filter((i) => i.refund_requested_at).sort((a, b) => b.seq - a.seq);
  const result = await bookatlasDb.from('invoices').select(COLUMNS).not('refund_requested_at', 'is', null).order('refund_requested_at', { ascending: false }).limit(200);
  if (result.error) throw new PaymentError('Refund requests could not be read.', 503);
  return result.data as unknown as Invoice[];
}

export async function invoiceBySeq(seq: number): Promise<Invoice> {
  const invoice = !bookatlasDb ? memory.find((i) => i.seq === seq)
    : await bookatlasDb.from('invoices').select(COLUMNS).eq('seq', seq).maybeSingle().then((r) => {
      if (r.error) throw new PaymentError('The invoice could not be read.', 503);
      return r.data as unknown as Invoice | null;
    });
  if (!invoice) throw new PaymentError('Unknown invoice.', 404);
  return invoice;
}

export async function recordRefundDecision(seq: number, decision: 'approved' | 'declined', adminId: string) {
  await updateInvoice(seq, { refund_decision: decision, refund_decided_at: new Date().toISOString(), refund_decided_by: adminId });
}

/** Account erasure: the invoice stays for the tax authorities but no longer names the buyer. */
export async function anonymiseInvoices(userId: string, marker: string) {
  if (!bookatlasDb) {
    for (const i of memory) if (i.user_id === userId) { i.user_id = marker; i.buyer_email = null; i.buyer_name = null; }
    return;
  }
  const result = await bookatlasDb.from('invoices').update({ user_id: marker, buyer_email: null, buyer_name: null }).eq('user_id', userId);
  if (result.error) throw new PaymentError('Invoices could not be anonymised.', 503);
}

/** Net cross-border EU sales per calendar year, for the €10,000 threshold (refunded sales excluded). */
export async function vatSummary(now = new Date()) {
  const year = now.getUTCFullYear();
  const since = new Date(Date.UTC(year - 1, 0, 1)).toISOString();
  let rows: Pick<Invoice, 'buyer_country' | 'amount_net' | 'amount_vat' | 'amount_gross' | 'issued_at' | 'status' | 'vat_scheme'>[];
  if (!bookatlasDb) rows = memory.filter((i) => i.issued_at >= since);
  else {
    const db = bookatlasDb;
    const result = await readAllPages((from, to) => db.from('invoices').select('buyer_country,amount_net,amount_vat,amount_gross,issued_at,status,vat_scheme').gte('issued_at', since).order('seq', { ascending: true }).range(from, to));
    if (result.error) throw new PaymentError('The VAT summary could not be read.', 503);
    rows = result.data as typeof rows;
  }
  const paid = rows.filter((r) => r.status === 'issued');
  // The €10,000 threshold is about e-books (electronic services); narration services do not count.
  const ebooks = paid.filter((r) => r.vat_scheme !== 'nl-service');
  const crossBorder = (y: number) => ebooks
    .filter((r) => new Date(r.issued_at).getUTCFullYear() === y && !!r.buyer_country && r.buyer_country !== SELLER_COUNTRY && EU_COUNTRIES.has(r.buyer_country))
    .reduce((s, r) => s + r.amount_net, 0);
  const thisYear = paid.filter((r) => new Date(r.issued_at).getUTCFullYear() === year);
  const byCountry: Record<string, { orders: number; grossCents: number; vatCents: number }> = {};
  for (const r of thisYear) {
    const key = r.buyer_country ?? 'unknown';
    byCountry[key] ??= { orders: 0, grossCents: 0, vatCents: 0 };
    byCountry[key].orders += 1; byCountry[key].grossCents += r.amount_gross; byCountry[key].vatCents += r.amount_vat;
  }
  return {
    year,
    threshold: crossBorderStatus(crossBorder(year), crossBorder(year - 1)),
    thisYear: { orders: thisYear.length, grossCents: thisYear.reduce((s, r) => s + r.amount_gross, 0), vatCents: thisYear.reduce((s, r) => s + r.amount_vat, 0) },
    byCountry,
  };
}

/** Seller details come from the environment (Vercel), never from the code. */
export function sellerDetails() {
  const env = (k: string) => process.env[k]?.trim() || null;
  const seller = {
    name: env('SELLER_LEGAL_NAME') ?? 'Atlantean Globals Services',
    // Vercel variables are one line: a literal \n in SELLER_ADDRESS starts a new line.
    // Defaults are the operator's public registration (as on the Legal Notice); env variables override.
    address: env('SELLER_ADDRESS')?.replace(/\\n/g, '\n') ?? '8031 DJ Zwolle\nThe Netherlands',
    kvk: env('SELLER_KVK') ?? '89423496', vatId: env('SELLER_VAT_ID') ?? 'NL004725111B38',
    email: env('SELLER_EMAIL') ?? 'getsupport@marketitnow.net',
  };
  return { ...seller, complete: !!(seller.address && seller.kvk && seller.vatId) };
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const LOCALE: Record<ServerLang, string> = { en: 'en-GB', nl: 'nl-NL', fr: 'fr-FR' };
const money = (cents: number, currency: string, lang: ServerLang = 'nl') => new Intl.NumberFormat(lang === 'en' ? 'en-IE' : LOCALE[lang], { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100);
const VAT_NOTE: Record<VatScheme, string> = {
  'nl-domestic': st('Dutch VAT, reduced rate for e-books.'),
  'nl-eu-threshold': st('Dutch VAT applied: the seller is below the EU €10,000 threshold for cross-border electronic services (art. 59c VAT Directive).'),
  'outside-eu': st('No Dutch VAT: the buyer is outside the EU.'),
  'unknown-country-nl': st('Dutch VAT, reduced rate for e-books.'),
  'nl-service': st('Dutch VAT, standard rate for services.'),
};

/** How the order was paid, from its payment reference (Stripe pi_…, pawaPay pp_…, CoinGate cg_…). */
function paidWith(invoice: Invoice) {
  const ref = invoice.payment_intent_id ?? invoice.checkout_session_id;
  const short = ref.length > 20 ? `${ref.slice(0, 20)}…` : ref;
  if (ref.startsWith('pp_')) return st('Paid by mobile money via pawaPay. Payment reference {ref}.', { ref: short });
  if (ref.startsWith('cg_')) return st('Paid in cryptocurrency via CoinGate. Payment reference {ref}.', { ref: short });
  return st('Paid by card or local payment method via Stripe. Payment reference {ref}.', { ref: short });
}

/** The invoice page in the buyer's language (English, Dutch or French; step 13, 2026-12-06). */
export function renderInvoiceHtml(invoice: Invoice, lang: ServerLang = 'en') {
  // Texts are written with st() and their values; localize() finds the template and translates the values too.
  const t = (text: string) => localize(text, lang);
  const seller = sellerDetails();
  const number = invoiceNumber(invoice);
  const invoiceTitle = seller.complete ? t(st('Invoice')) : t(st('Receipt'));
  const rate = `${(invoice.vat_rate_bp / 100).toLocaleString(LOCALE[lang])}${lang === 'fr' ? ' ' : ''}%`;
  const day = (iso: string) => new Date(iso).toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' });
  const moment = (iso: string) => new Date(iso).toLocaleString(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
  const m = (cents: number) => money(cents, invoice.currency, lang);
  let country = invoice.buyer_country ?? '';
  try { if (country) country = new Intl.DisplayNames(LOCALE[lang], { type: 'region' }).of(country) ?? country; } catch { /* the code */ }
  const kind = (bookId: string) => bookId === 'inner-atlas-plus' ? t(st('Inner Atlas Plus, monthly subscription (digital service)'))
    : bookId === 'booksatlas-plus-unlimited' ? t(st('BooksAtlas Plus Unlimited, renewed every 28 days (digital service)'))
    : invoice.vat_scheme === 'nl-service' ? t(st('Natural audiobook narration (service)'))
    : bookId.endsWith('.audio') ? t(st('Natural audiobook, digital delivery')) : t(st('eBook (EPUB), digital delivery'));
  const rows = invoice.lines.map((l) => `<tr><td>${esc(l.title)}<div class="muted">${esc(kind(l.bookId))}</div></td><td class="n">${m(l.net)}</td><td class="n">${rate}</td><td class="n">${m(l.vat)}</td><td class="n">${m(l.gross)}</td></tr>`).join('');
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(invoiceTitle)} ${esc(number)} · BooksAtlas</title>
<style>body{font:14px/1.5 system-ui,sans-serif;color:#0f172a;background:#fff;max-width:760px;margin:32px auto;padding:0 16px}h1{font-size:24px;margin:0}.muted{color:#64748b;font-size:12px}.head{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;margin-bottom:28px}.wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;margin:20px 0}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid #e2e8f0;vertical-align:top}.n{text-align:right;white-space:nowrap}tfoot td{font-weight:600;border:0}.flag{background:#fef3c7;border:1px solid #fcd34d;padding:8px 12px;border-radius:6px;margin:16px 0}.refund{background:#fee2e2;border-color:#fca5a5}@media print{.noprint{display:none}}</style></head><body>
<div class="head"><div><h1>${esc(invoiceTitle)}</h1><div class="muted">${esc(number)} · ${esc(day(invoice.issued_at))}</div></div>
<div><strong>${esc(seller.name)}</strong> (BooksAtlas)<br>${seller.address ? esc(seller.address.replace(/\nThe Netherlands$/, `\n${t(st('The Netherlands'))}`)).replace(/\n/g, '<br>') + '<br>' : ''}${seller.kvk ? `KvK ${esc(seller.kvk)}<br>` : ''}${seller.vatId ? `${esc(t(st('VAT number {id}', { id: seller.vatId })))}<br>` : ''}${seller.email ? esc(seller.email) : ''}</div></div>
<div><span class="muted">${esc(t(st('Billed to')))}</span><br>${esc(invoice.buyer_name ?? '')}${invoice.buyer_name ? '<br>' : ''}${esc(invoice.buyer_email ?? '')}<br>${country ? esc(t(st('Country: {country}', { country }))) : ''}</div>
${invoice.status === 'refunded' ? `<p class="flag refund">${esc(seller.complete ? t(st('Refunded in full on {date}. This invoice is cancelled.', { date: day(invoice.refunded_at!) })) : t(st('Refunded in full on {date}. This receipt is cancelled.', { date: day(invoice.refunded_at!) })))}</p>` : ''}
${seller.complete ? '' : `<p class="flag">${esc(t(st("The seller's registration details are being completed; a full VAT invoice is available on request.")))}</p>`}
<div class="wrap"><table><thead><tr><th>${esc(t(st('Item')))}</th><th class="n">${esc(t(st('Excl. VAT')))}</th><th class="n">${esc(t(st('VAT rate')))}</th><th class="n">${esc(t(st('VAT')))}</th><th class="n">${esc(t(st('Total')))}</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><td>${esc(t(st('Total')))}</td><td class="n">${m(invoice.amount_net)}</td><td></td><td class="n">${m(invoice.amount_vat)}</td><td class="n">${m(invoice.amount_gross)}</td></tr></tfoot></table></div>
<p class="muted">${esc(invoice.withdrawal_waiver_at
    ? t(st('On {date} you asked for immediate access to this digital content and acknowledged that you lose the 14-day right of withdrawal once it opens (Directive 2011/83/EU, art. 16(m)). Faulty or not-as-described books are refunded (Directive 2019/770). Refunds can be requested for 14 days under our Refund Policy.', { date: moment(invoice.withdrawal_waiver_at) }))
    : t(st('You may withdraw from this purchase within 14 days without giving a reason (Directive 2011/83/EU, art. 9); request a refund under Orders & invoices.')))}</p>
<p class="muted">${esc(t(VAT_NOTE[invoice.vat_scheme]))} ${esc(localize(paidWith(invoice), lang))}</p>
<p class="noprint muted">${esc(t(st('To keep a PDF copy, use your browser\'s Print and choose "Save as PDF".')))}</p></body></html>`;
}
