import { randomUUID } from 'node:crypto';
import type { Book } from '@workspace/bookatlas-catalog/types';
import type { Identity } from '../../auth/policy.js';
import { logger } from '../../lib/logger.js';
import { bookatlasDb } from '../db/supabaseClient.js';
import { validateCart } from './checkout.js';
import { issueInvoice, markInvoiceRefunded } from './invoices.js';
import { PaymentError, markRefunded, recordPaid } from './purchases.js';

/**
 * Mobile money for readers in Africa through pawaPay (owner request 2026-12-04): M-Pesa, MTN MoMo, Orange Money,
 * Airtel Money, Wave and more, which Stripe does not offer a Dutch business. Prices stay in euros on BooksAtlas;
 * the reader pays the equivalent in their own currency (rounded up to a whole unit) on pawaPay's payment page, where
 * they choose their provider and confirm with their PIN. A book opens only when pawaPay's API itself reports the
 * deposit COMPLETED for the exact amount (the callback alone is never trusted). Invoices are in euros, without
 * Dutch VAT: every country offered is outside the EU. Refunds go back to the wallet through pawaPay's API.
 */

/** Countries pawaPay serves (docs: providers, v2): ISO alpha-2 → pawaPay's alpha-3, currency, wallets shown. */
export const MOBILE_MONEY_COUNTRIES: Record<string, { iso3: string; currency: string; name: string; wallets: string }> = {
  BJ: { iso3: 'BEN', currency: 'XOF', name: 'Benin', wallets: 'MTN MoMo, Moov Money' },
  BF: { iso3: 'BFA', currency: 'XOF', name: 'Burkina Faso', wallets: 'Orange Money, Moov Money' },
  CM: { iso3: 'CMR', currency: 'XAF', name: 'Cameroon', wallets: 'MTN MoMo, Orange Money' },
  CF: { iso3: 'CAF', currency: 'XAF', name: 'Central African Republic', wallets: 'Orange Money' },
  CG: { iso3: 'COG', currency: 'XAF', name: 'Congo-Brazzaville', wallets: 'MTN MoMo, Airtel Money' },
  CD: { iso3: 'COD', currency: 'CDF', name: 'DR Congo', wallets: 'Vodacom M-Pesa, Airtel Money, Orange Money' },
  CI: { iso3: 'CIV', currency: 'XOF', name: 'Côte d’Ivoire', wallets: 'MTN MoMo, Orange Money, Moov Money, Wave' },
  ET: { iso3: 'ETH', currency: 'ETB', name: 'Ethiopia', wallets: 'M-Pesa, telebirr, CBE Birr' },
  GA: { iso3: 'GAB', currency: 'XAF', name: 'Gabon', wallets: 'Airtel Money, Moov Money' },
  GH: { iso3: 'GHA', currency: 'GHS', name: 'Ghana', wallets: 'MTN MoMo, AirtelTigo Money, Telecel Cash' },
  KE: { iso3: 'KEN', currency: 'KES', name: 'Kenya', wallets: 'M-Pesa' },
  LS: { iso3: 'LSO', currency: 'LSL', name: 'Lesotho', wallets: 'M-Pesa' },
  MW: { iso3: 'MWI', currency: 'MWK', name: 'Malawi', wallets: 'Airtel Money, TNM Mpamba' },
  MZ: { iso3: 'MOZ', currency: 'MZN', name: 'Mozambique', wallets: 'M-Pesa, e-Mola' },
  NG: { iso3: 'NGA', currency: 'NGN', name: 'Nigeria', wallets: 'MTN MoMo, Airtel' },
  RW: { iso3: 'RWA', currency: 'RWF', name: 'Rwanda', wallets: 'MTN MoMo, Airtel Money' },
  SN: { iso3: 'SEN', currency: 'XOF', name: 'Senegal', wallets: 'Orange Money, Free Money, Wave' },
  SL: { iso3: 'SLE', currency: 'SLE', name: 'Sierra Leone', wallets: 'Orange Money' },
  TZ: { iso3: 'TZA', currency: 'TZS', name: 'Tanzania', wallets: 'M-Pesa, Airtel Money, Tigo Pesa, Halopesa' },
  UG: { iso3: 'UGA', currency: 'UGX', name: 'Uganda', wallets: 'MTN MoMo, Airtel Money' },
  ZM: { iso3: 'ZMB', currency: 'ZMW', name: 'Zambia', wallets: 'MTN MoMo, Airtel Money, Zamtel Kwacha' },
  ZW: { iso3: 'ZWE', currency: 'USD', name: 'Zimbabwe', wallets: 'EcoCash' },
};

/** The CFA francs are pegged to the euro. */
const FIXED_RATES: Record<string, number> = { XOF: 655.957, XAF: 655.957 };

export type MobileMoneyStatus = 'new' | 'pending' | 'paid' | 'failed' | 'refunded';
export interface MobileMoneyOrder {
  id: string; user_id: string; email: string | null; name: string | null; book_ids: string[];
  lines: { bookId: string; title: string; gross: number }[]; amount_cents: number; waiver_at: string;
  country: string; currency: string; local_amount: string; status: MobileMoneyStatus; created_at: string; updated_at: string;
}

type Deposit = { depositId: string; status: string; amount: string; currency: string; country?: string; failureReason?: { failureCode?: string; failureMessage?: string } };
export interface PawaPayClient {
  paymentPage(body: Record<string, unknown>): Promise<{ redirectUrl: string }>;
  deposit(id: string): Promise<Deposit | null>;
  refund(body: { refundId: string; depositId: string }): Promise<{ status: string; message?: string }>;
  /** Units of `currency` per euro. */
  rate(currency: string): Promise<number>;
  /** Author payouts (step 12): the wallet's provider and clean number for a phone number with country code. */
  predictProvider?(phoneNumber: string): Promise<{ country: string; provider: string; phoneNumber: string } | null>;
  payout?(body: Record<string, unknown>): Promise<{ status: string; failureReason?: { failureCode?: string; failureMessage?: string } }>;
  payoutStatus?(id: string): Promise<{ status: string; failureReason?: { failureCode?: string; failureMessage?: string } } | null>;
}
let clientOverride: PawaPayClient | null = null;
export function setPawaPayClient(c: PawaPayClient | null) { clientOverride = c; }

export const mobileMoneyConfigured = () => !!clientOverride || !!process.env.PAWAPAY_API_TOKEN?.trim();

let rates: { at: number; values: Record<string, number> } | null = null;
async function marketRate(currency: string): Promise<number> {
  if (FIXED_RATES[currency]) return FIXED_RATES[currency]!;
  // Daily reference rates against the euro (no key, no personal data sent); kept for six hours.
  if (!rates || Date.now() - rates.at > 6 * 3600_000) {
    const res = await fetch('https://open.er-api.com/v6/latest/EUR', { signal: AbortSignal.timeout(15_000) });
    const body = (await res.json().catch(() => ({}))) as { result?: string; rates?: Record<string, number> };
    if (!res.ok || body.result !== 'success' || !body.rates) throw new PaymentError('Mobile money is unavailable for a moment (exchange rate). Please retry.', 503);
    rates = { at: Date.now(), values: body.rates };
  }
  const r = rates.values[currency];
  if (!r || !(r > 0)) throw new PaymentError('Mobile money is not available in this currency yet.', 503);
  return r;
}

/** The pawaPay client (real or the test double), for author payouts. */
export const pawaPay = (): PawaPayClient => client();

function client(): PawaPayClient {
  if (clientOverride) return clientOverride;
  const token = process.env.PAWAPAY_API_TOKEN?.trim();
  if (!token) throw new PaymentError('Mobile money is not set up yet.', 503);
  const base = process.env.PAWAPAY_ENV === 'sandbox' ? 'https://api.sandbox.pawapay.io' : 'https://api.pawapay.io';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = async (path: string, init: RequestInit = {}): Promise<any> => {
    const res = await fetch(`${base}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers ?? {}) }, signal: AbortSignal.timeout(20_000) });
    const body = (await res.json().catch(() => ({}))) as { failureReason?: { failureMessage?: string } };
    if (!res.ok) {
      logger.warn({ event: 'payments.pawapay_error', path: path.replace(/[0-9a-f-]{36}/g, ':id'), status: res.status, reason: body?.failureReason }, 'pawaPay request failed');
      throw new PaymentError('Mobile money is unavailable for a moment. You have not been charged; please retry.', 503);
    }
    return body;
  };
  return {
    paymentPage: async (body) => {
      const r = await call('/v2/paymentpage', { method: 'POST', body: JSON.stringify(body) });
      const url = r.redirectUrl ?? r.redirectURL;
      if (!url) {
        logger.warn({ event: 'payments.pawapay_rejected', reason: r.failureReason }, 'pawaPay refused the payment page');
        throw new PaymentError('Mobile money is unavailable for a moment. You have not been charged; please retry.', 503);
      }
      return { redirectUrl: String(url) };
    },
    deposit: async (id) => {
      const r = await call(`/v2/deposits/${id}`);
      return r.status === 'FOUND' && r.data ? (r.data as Deposit) : null;
    },
    refund: async (body) => {
      const r = await call('/v2/refunds', { method: 'POST', body: JSON.stringify(body) });
      return { status: String(r.status ?? ''), message: r.rejectionReason?.rejectionMessage ?? r.failureReason?.failureMessage };
    },
    rate: marketRate,
    predictProvider: async (phoneNumber) => {
      try {
        const r = await call('/v2/predict-provider', { method: 'POST', body: JSON.stringify({ phoneNumber }) });
        return r.provider && r.phoneNumber ? { country: String(r.country ?? ''), provider: String(r.provider), phoneNumber: String(r.phoneNumber) } : null;
      } catch { return null; }
    },
    payout: async (body) => {
      const r = await call('/v2/payouts', { method: 'POST', body: JSON.stringify(body) });
      return { status: String(r.status ?? ''), failureReason: r.failureReason };
    },
    payoutStatus: async (id) => {
      const r = await call(`/v2/payouts/${id}`);
      if (r.status === 'NOT_FOUND') return { status: 'NOT_FOUND' };
      return r.status === 'FOUND' && r.data ? { status: String(r.data.status), failureReason: r.data.failureReason } : null;
    },
  };
}

const memory = new Map<string, MobileMoneyOrder>();
const db = () => bookatlasDb;
async function save(o: MobileMoneyOrder) {
  if (!db()) { memory.set(o.id, structuredClone(o)); return; }
  const r = await db()!.from('mobile_money_orders').upsert(o);
  if (r.error) throw new PaymentError('The mobile money order could not be saved.', 503);
}
export async function getMobileMoneyOrder(id: string): Promise<MobileMoneyOrder | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  if (!db()) return structuredClone(memory.get(id) ?? null);
  const r = await db()!.from('mobile_money_orders').select('*').eq('id', id).maybeSingle();
  if (r.error) throw new PaymentError('The mobile money order could not be read.', 503);
  return r.data as MobileMoneyOrder | null;
}

/** The euro price in the buyer's currency, rounded up to a whole unit (several wallets take no decimals). */
export async function localAmount(cents: number, currency: string, rate: (c: string) => Promise<number> = (c) => client().rate(c)) {
  return String(Math.max(1, Math.ceil(((cents / 100) * (await rate(currency))) - 1e-9)));
}

/** What the cart shows: the countries and, for a cart total, the amount in each currency. */
export async function mobileMoneyQuote(cents: number, country: string) {
  const c = MOBILE_MONEY_COUNTRIES[country];
  if (!c) throw new PaymentError('Mobile money is not available in this country.', 400);
  return { country, currency: c.currency, amount: await localAmount(cents, c.currency), wallets: c.wallets };
}

/** Start a mobile money payment for the cart: same checks and server prices as card checkout; returns pawaPay's page. */
export async function createMobileMoneyCheckout(who: Identity, requested: unknown, country: unknown, findBook: (id: string) => Promise<Book | null | undefined>, appUrl: string, withdrawalWaiver?: unknown, lang?: string) {
  const where = typeof country === 'string' ? MOBILE_MONEY_COUNTRIES[country] : undefined;
  if (!where) throw new PaymentError('Choose the country of your mobile money account.', 400);
  const { ids, books, waiverAt } = await validateCart(who, requested, findBook, withdrawalWaiver);
  const lines = books.map((b) => ({ bookId: b.id, title: b.title, gross: Math.round(b.price * 100) }));
  const amount = lines.reduce((n, l) => n + l.gross, 0);
  if (amount <= 0) throw new PaymentError('Free books need no payment.', 400);
  const now = new Date().toISOString();
  const order: MobileMoneyOrder = {
    id: randomUUID(), user_id: who.id, email: who.email, name: who.name || null, book_ids: ids, lines, amount_cents: amount, waiver_at: waiverAt,
    country: country as string, currency: where.currency, local_amount: await localAmount(amount, where.currency), status: 'new', created_at: now, updated_at: now,
  };
  await save(order);
  const page = await client().paymentPage({
    depositId: order.id,
    returnUrl: `${appUrl}/?mobilemoney=return&order=${order.id}`,
    amountDetails: { amount: order.local_amount, currency: order.currency },
    country: where.iso3,
    language: lang === 'fr' ? 'FR' : 'EN',
    reason: books.length === 1 ? books[0]!.title.slice(0, 50) : `${books.length} eBooks on BooksAtlas`,
    customerMessage: 'BooksAtlas eBook',
  });
  await save({ ...order, status: 'pending', updated_at: new Date().toISOString() });
  return { url: page.redirectUrl, id: order.id, amount: order.local_amount, currency: order.currency };
}

const iso2 = (iso3: string | undefined) => Object.entries(MOBILE_MONEY_COUNTRIES).find(([, c]) => c.iso3 === iso3)?.[0];

/** Ask pawaPay for the deposit's real status and, when completed, unlock the books and issue the invoice (idempotent). */
async function settle(order: MobileMoneyOrder) {
  if (order.status === 'paid' || order.status === 'refunded') return order;
  const d = await client().deposit(order.id);
  let status: MobileMoneyStatus = order.status;
  if (!d) {
    // pawaPay: an abandoned payment page leaves no deposit; after its 15 minutes it counts as failed.
    if (Date.now() - Date.parse(order.created_at) > 20 * 60_000) status = 'failed';
  } else if (d.status === 'COMPLETED') {
    if (d.depositId !== order.id || d.currency !== order.currency || Number(d.amount) !== Number(order.local_amount)) {
      logger.error({ event: 'payments.mobile_money_mismatch', order: order.id, currency: d.currency, amount: d.amount }, 'Mobile money amount does not match the order');
      throw new PaymentError('The paid amount does not match the order.', 400);
    }
    const session = `pp_${order.id}`;
    await recordPaid(order.lines.map((l) => ({ user_id: order.user_id, book_id: l.bookId, checkout_session_id: session, payment_intent_id: session, amount_total: l.gross, currency: 'eur' })));
    await issueInvoice({
      checkoutSessionId: session, paymentIntentId: session, userId: order.user_id, buyerEmail: order.email, buyerName: order.name,
      buyerCountry: iso2(d.country) ?? order.country, currency: 'eur', withdrawalWaiverAt: order.waiver_at, lines: order.lines,
    }).catch((err) => logger.error({ err, event: 'payments.invoice_failed', mobileMoney: order.id }, 'Mobile money invoice failed'));
    logger.info({ event: 'payments.mobile_money_paid', order: order.id, country: order.country, books: order.lines.length }, 'Mobile money payment fulfilled');
    status = 'paid';
  } else if (d.status === 'FAILED') {
    status = 'failed';
  }
  const next = { ...order, status, updated_at: new Date().toISOString() };
  if (status !== order.status) await save(next);
  return next;
}

/** pawaPay's callback: only the deposit id is used; the status is then read from pawaPay's API. */
export async function handleMobileMoneyCallback(body: Record<string, unknown>) {
  const order = await getMobileMoneyOrder(String(body.depositId ?? ''));
  // An unknown id is acknowledged too, so pawaPay does not retry; nothing is unlocked by it.
  if (!order) { logger.warn({ event: 'payments.mobile_money_callback_unknown' }, 'Mobile money callback for an unknown order'); return { received: true }; }
  await settle(order);
  return { received: true };
}

/** The buyer's return page asks too, so a delayed callback does not delay the book. */
export async function mobileMoneyOrderStatus(who: Identity, id: string) {
  const order = await getMobileMoneyOrder(id);
  if (!order || order.user_id !== who.id) throw new PaymentError('Unknown order.', 404);
  const now = await settle(order);
  return { paid: now.status === 'paid', pending: ['new', 'pending'].includes(now.status), status: now.status, bookIds: now.book_ids };
}

/** Mobile money orders carry "pp_<deposit id>" where card orders carry a Stripe payment intent. */
export const isMobileMoneyPayment = (paymentIntentId: string | null | undefined) => !!paymentIntentId?.startsWith('pp_');

/** Approving a refund: the full amount goes back to the buyer's wallet through pawaPay; access then closes. */
export async function refundMobileMoneyPayment(paymentIntentId: string) {
  if (!isMobileMoneyPayment(paymentIntentId)) throw new PaymentError('This is not a mobile money order.', 409);
  const depositId = paymentIntentId.slice(3);
  const r = await client().refund({ refundId: randomUUID(), depositId });
  if (r.status !== 'ACCEPTED' && r.status !== 'DUPLICATE_IGNORED') {
    throw new PaymentError(`pawaPay did not accept the refund${r.message ? `: ${r.message}` : '.'}`, 409);
  }
  await markRefunded(paymentIntentId);
  await markInvoiceRefunded(paymentIntentId);
  const order = await getMobileMoneyOrder(depositId);
  if (order) await save({ ...order, status: 'refunded', updated_at: new Date().toISOString() });
  logger.info({ event: 'payments.mobile_money_refunded', order: depositId }, 'Mobile money refund sent through pawaPay');
}
