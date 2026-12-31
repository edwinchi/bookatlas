/**
 * BooksAtlas Plus Unlimited (TASK-0033, owner request 2026-12-31): €9.99, renewed every 28 days through Stripe until
 * the member cancels. While it runs, every BooksAtlas book and audiobook, the reading tools and Inner Atlas are open.
 *
 * Books of other authors are sold for them (they keep 81% of each sale) and they have not agreed to a subscription, so
 * their paid books are not part of it: only titles marked Plus and BooksAtlas's own editions of the classics are.
 *
 * Stripe is the source of truth. The table keeps a copy, refreshed by the webhook and, as a fallback, when a renewal
 * date has passed without news. Each paid period gets a BooksAtlas VAT invoice (21%, a digital service).
 */
import type Stripe from 'stripe';
import { st, translator } from '@workspace/bookatlas-catalog/server-text';
import type { Book } from '@workspace/bookatlas-catalog/types';
import type { Identity } from '../../auth/policy.js';
import { logger } from '../../lib/logger.js';
import { bookatlasDb } from '../db/supabaseClient.js';
import { isOwnTitle, submissionForBook } from '../ebookPrep/submissions.js';
import { checkoutDefaults, paymentsConfigured, setSubscriptionEvents, stripeClient } from '../payments/checkout.js';
import { issueInvoice } from '../payments/invoices.js';
import { PaymentError } from '../payments/purchases.js';
import { PAYING, endSubscription, endedForDeletedAccount, idOf, periodEnd, subscriptionsApi } from '../payments/subscriptions.js';

export const UNLIMITED_PRICE_CENTS = 999;
export const UNLIMITED_DAYS = 28;
export const UNLIMITED_PRODUCT = 'booksatlas-plus-unlimited';
const KIND = 'unlimited';
const DAY_MS = 86_400_000;
/** The 14 days of the right of withdrawal start on the day after the contract. */
const WITHDRAWAL_MS = 15 * DAY_MS;

export interface MembershipRow {
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  started_at: string;
  updated_at: string;
}

export interface Membership {
  state: 'admin' | 'active' | 'none';
  renewsAt: string | null;
  cancelAtPeriodEnd: boolean;
  /** Stripe could not take the last payment and is trying again. */
  paymentProblem: boolean;
  priceCents: number;
  days: number;
  /** Free days earned with invites (study/invites.ts) instead of a subscription; they end by themselves. */
  gift?: boolean;
  /** The member may still withdraw from the contract until then, and pays only for the days that have passed. */
  withdrawUntil?: string;
  /** False while payments, or the memberships table, are not set up: the page then says so instead of taking money. */
  payments: boolean;
}

// ---- storage (memory when Supabase is not configured: local runs and tests) ----

const memory = new Map<string, MembershipRow>();
const COLUMNS = 'user_id,stripe_customer_id,stripe_subscription_id,status,current_period_end,cancel_at_period_end,started_at,updated_at';
const MISSING = Symbol('table missing');
let warned = false;
function checked<T>(result: { data: T; error: { message?: string; code?: string } | null }): T | typeof MISSING {
  if (!result.error) return result.data;
  const { code, message = 'database error' } = result.error;
  if (code !== '42P01' && code !== 'PGRST205') throw new Error(`[plus-unlimited] ${message}`);
  if (!warned) { warned = true; logger.warn({ err: result.error }, '[plus-unlimited] Memberships are off; has migrations-2026-12-31-memberships.sql run?'); }
  return MISSING;
}

async function find(column: 'user_id' | 'stripe_subscription_id', value: string): Promise<MembershipRow | null | typeof MISSING> {
  if (!bookatlasDb) return [...memory.values()].find((r) => r[column] === value) ?? null;
  return checked(await bookatlasDb.from('memberships').select(COLUMNS).eq(column, value).maybeSingle()) as MembershipRow | null | typeof MISSING;
}
const rowOf = async (userId: string) => { const r = await find('user_id', userId); return r === MISSING ? null : r; };

async function save(row: MembershipRow) {
  const next = { ...row, updated_at: new Date().toISOString() };
  cache.delete(row.user_id);
  if (!bookatlasDb) { memory.set(row.user_id, next); return next; }
  // A payment that cannot be recorded must fail loudly: Stripe then sends the event again.
  if (checked(await bookatlasDb.from('memberships').upsert(next, { onConflict: 'user_id' })) === MISSING) throw new Error('[plus-unlimited] the memberships table is missing');
  return next;
}

// ---- membership ----

/** Pure, so it is tested without Stripe or a database. One day of grace covers a renewal still being processed. */
export function membershipFrom(row: MembershipRow | null, isAdmin: boolean, now = Date.now()): Membership {
  const base = { priceCents: UNLIMITED_PRICE_CENTS, days: UNLIMITED_DAYS, payments: paymentsConfigured(), renewsAt: null, cancelAtPeriodEnd: false, paymentProblem: false };
  if (isAdmin) return { ...base, state: 'admin' };
  const paying = !!row && PAYING.has(row.status) && !!row.current_period_end && Date.parse(row.current_period_end) > now - DAY_MS;
  if (!row || !paying) return { ...base, state: 'none' };
  const withdrawUntil = Date.parse(row.started_at) + WITHDRAWAL_MS;
  return {
    ...base, state: 'active', renewsAt: row.current_period_end, cancelAtPeriodEnd: row.cancel_at_period_end, paymentProblem: row.status === 'past_due',
    ...(row.stripe_subscription_id && withdrawUntil > now ? { withdrawUntil: new Date(withdrawUntil).toISOString() } : {}),
  };
}

let giftUntil: ((userId: string) => Promise<string | null>) | null = null;
/** Free Plus days earned with invites, registered at start-up. */
export function setGiftDays(find: typeof giftUntil) { giftUntil = find; }

async function current(who: Identity): Promise<Membership> {
  const membership = await subscriptionOf(who);
  if (membership.state !== 'none' || !giftUntil) return membership;
  const until = await giftUntil(who.id);
  return until && Date.parse(until) > Date.now() ? { ...membership, state: 'active', gift: true, renewsAt: until, cancelAtPeriodEnd: true } : membership;
}

async function subscriptionOf(who: Identity): Promise<Membership> {
  if (who.role === 'admin') return membershipFrom(null, true);
  let row = await find('user_id', who.id);
  if (row === MISSING) return { ...membershipFrom(null, false), payments: false };
  // The webhook keeps this current; when a renewal date has passed without news, ask Stripe.
  if (row?.stripe_subscription_id && PAYING.has(row.status) && (!row.current_period_end || Date.parse(row.current_period_end) < Date.now())) {
    const old = row;
    row = await refresh(old).catch((err) => { logger.warn({ err, event: 'membership.refresh_failed' }, 'Membership refresh failed'); return old; });
  }
  return membershipFrom(row, false);
}

/** The member's own page: always read fresh, and a failure is shown rather than hidden. */
export const membershipOf = current;

/**
 * Asked for every part of a book or audiobook, so the answer is kept for a minute (five seconds when there is no
 * membership, so a new member never waits). An outage means "no membership", never an error while reading.
 */
const cache = new Map<string, { member: boolean; at: number }>();
export async function isMember(who: Identity | undefined): Promise<boolean> {
  if (!who) return false;
  if (who.role === 'admin') return true;
  const hit = cache.get(who.id);
  if (hit && Date.now() - hit.at < (hit.member ? 60_000 : 5_000)) return hit.member;
  let member = false;
  try { member = (await current(who)).state === 'active'; }
  catch (err) { logger.warn({ err, event: 'membership.lookup_failed' }, 'Membership lookup failed'); }
  if (cache.size > 5000) cache.clear();
  cache.set(who.id, { member, at: Date.now() });
  return member;
}

/** After free days were started, so the member never waits for the short memory. */
export const forgetMember = (userId: string) => { cache.delete(userId); };

export const resetMemberships = () => { memory.clear(); cache.clear(); coveredCache.clear(); };

// ---- which books ----

const coveredCache = new Map<string, { covered: boolean; at: number }>();
/** Marked Plus, or BooksAtlas's own edition of a classic (it has no author submission). */
async function covered(book: Book): Promise<boolean> {
  if (!book.hasReaderContent) return false;
  if (book.isBookatlasPlus) return true;
  if (book.price > 0) return false;
  const hit = coveredCache.get(book.id);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.covered;
  const own = !(await submissionForBook(book.id));
  if (coveredCache.size > 2000) coveredCache.clear();
  coveredCache.set(book.id, { covered: own, at: Date.now() });
  return own;
}

let findBook: ((id: string) => Promise<Book | null | undefined>) | null = null;
/** The store's catalogue, registered at start-up. */
export function setMembershipCatalog(find: typeof findBook) { findBook = find; }

/** May this member open the whole book and its audiobook? The reader and the audiobook ask this last. */
export async function memberMayOpen(who: Identity | undefined, bookId: string): Promise<boolean> {
  if (!findBook || !(await isMember(who))) return false;
  try {
    const book = await findBook(bookId);
    return !!book && await covered(book);
  } catch (err) {
    logger.warn({ err, event: 'membership.book_lookup_failed', book: bookId }, 'Plus book lookup failed');
    return false;
  }
}

/**
 * BooksAtlas's own books on sale that were published before Plus existed are marked Plus once, when the catalogue
 * loads. A book an administrator marked or unmarked by hand (true or false) is left alone.
 */
export async function markOwnTitles(books: Book[]): Promise<Book[]> {
  if (!process.env.BOOKATLAS_OWNER_EMAIL?.trim()) return [];
  const open = books.filter((b) => b.hasReaderContent && b.price > 0 && !b.isSample && b.isBookatlasPlus === undefined && /^atlas-ebook-/.test(b.id));
  const own = await Promise.all(open.map(async (b) => isOwnTitle(await submissionForBook(b.id))));
  return open.filter((_, i) => own[i]).map((b) => ({ ...b, isBookatlasPlus: true }));
}

// ---- Stripe ----

async function apply(row: MembershipRow, sub: Stripe.Subscription) {
  return save({ ...row, stripe_customer_id: idOf(sub.customer as string | { id: string }), stripe_subscription_id: sub.id, status: sub.status, current_period_end: periodEnd(sub), cancel_at_period_end: !!sub.cancel_at_period_end });
}

const freshRow = (userId: string): MembershipRow => {
  const now = new Date().toISOString();
  return { user_id: userId, stripe_customer_id: null, stripe_subscription_id: null, status: 'none', current_period_end: null, cancel_at_period_end: false, started_at: now, updated_at: now };
};

const retrieve = (id: string) => subscriptionsApi().retrieve(id, { expand: ['latest_invoice'] });

async function refresh(row: MembershipRow) {
  const sub = await retrieve(row.stripe_subscription_id!);
  const next = await apply(row, sub);
  // A renewal invoice the webhook did not deliver is issued here (issueInvoice is idempotent per Stripe invoice).
  if (sub.latest_invoice && typeof sub.latest_invoice === 'object') await invoiceFor(sub.latest_invoice, next.user_id);
  return next;
}

/** One BooksAtlas VAT invoice per paid Stripe invoice, keyed by the Stripe invoice id. A service keeps its right of withdrawal, so no waiver. */
async function invoiceFor(invoice: Stripe.Invoice, userId: string) {
  if (invoice.status !== 'paid' || !invoice.amount_paid || !invoice.id) return;
  await issueInvoice({
    checkoutSessionId: invoice.id, paymentIntentId: null, userId,
    buyerEmail: invoice.customer_email ?? null, buyerName: invoice.customer_name ?? null,
    buyerCountry: invoice.customer_address?.country ?? null,
    currency: invoice.currency ?? 'eur', kind: 'service', withdrawalWaiverAt: null,
    lines: [{ bookId: UNLIMITED_PRODUCT, title: `BooksAtlas Plus Unlimited, ${UNLIMITED_DAYS} days`, gross: invoice.amount_paid }],
  });
}

export async function createUnlimitedCheckout(who: Identity, appUrl: string, startNow: unknown, lang?: 'en' | 'nl' | 'fr') {
  // A subscription is a service (Directive 2011/83/EU art. 7(3), 14(3)): the right of withdrawal stays, and a member who
  // asked to start at once pays only for the days until they withdraw.
  if (startNow !== true) throw new PaymentError('Please confirm that BooksAtlas Plus Unlimited may start immediately.');
  const membership = await membershipOf(who);
  if (membership.state !== 'none' && !membership.gift) throw new PaymentError('You already have BooksAtlas Plus Unlimited.', 409);
  // Never take a payment that could not be turned into a membership.
  if (!membership.payments) throw new PaymentError('Subscriptions are not available.', 503);
  const row = await rowOf(who.id);
  const { currency, appTag, tax } = checkoutDefaults();
  const t = translator(lang ?? 'en');
  const session = await stripeClient().checkout.sessions.create({
    mode: 'subscription',
    client_reference_id: who.id,
    ...(row?.stripe_customer_id ? { customer: row.stripe_customer_id } : { customer_email: who.email }),
    ...(lang ? { locale: lang } : {}),
    line_items: [{
      quantity: 1,
      price_data: {
        currency, unit_amount: UNLIMITED_PRICE_CENTS, tax_behavior: 'inclusive', recurring: { interval: 'day', interval_count: UNLIMITED_DAYS },
        product_data: { name: t(st('BooksAtlas Plus Unlimited')), metadata: { product: UNLIMITED_PRODUCT } },
      },
    }],
    automatic_tax: { enabled: tax },
    managed_payments: { enabled: false },
    custom_text: { submit: { message: t(st('BooksAtlas Plus Unlimited starts at once and renews every 28 days until you cancel; you can cancel online at any time. You asked to start immediately. You may withdraw within 14 days and then pay only for the days that have passed.')) } },
    metadata: { app: appTag, kind: KIND, userId: who.id, startNowAt: new Date().toISOString(), lang: lang ?? 'en' },
    subscription_data: { metadata: { app: appTag, kind: KIND, userId: who.id } },
    success_url: `${appUrl}/plus?paid=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl}/plus`,
  } as Stripe.Checkout.SessionCreateParams);
  if (!session.url) throw new PaymentError('Stripe did not return a checkout page. Please retry.', 503);
  return { url: session.url };
}

/** Cancel at the end of the paid 28 days (access stays until then), or undo that. */
export async function setUnlimitedCancelled(who: Identity, cancel: boolean) {
  const row = await rowOf(who.id);
  if (!row?.stripe_subscription_id || !PAYING.has(row.status)) throw new PaymentError('There is no subscription to change.', 404);
  await apply(row, await subscriptionsApi().update(row.stripe_subscription_id, { cancel_at_period_end: cancel }));
  logger.info({ event: cancel ? 'membership.cancelled' : 'membership.kept', subscription: row.stripe_subscription_id }, 'Plus Unlimited changed by the member');
  return membershipOf(who);
}

const lastInvoice = async (subscriptionId: string, expand: string[] = []) => {
  const sub = await retrieve(subscriptionId);
  const id = idOf(sub.latest_invoice as string | { id: string } | null);
  const api = stripeClient().invoices;
  return id && api ? api.retrieve(id, { expand }) : null;
};

/** After a failed renewal: Stripe's page to pay it, also with another card. */
export async function openInvoiceUrl(userId: string): Promise<string | null> {
  const row = await rowOf(userId);
  if (row?.status !== 'past_due' || !row.stripe_subscription_id) return null;
  const invoice = await lastInvoice(row.stripe_subscription_id);
  return invoice?.status === 'open' ? invoice.hosted_invoice_url ?? null : null;
}

/** What goes back after a withdrawal: the payment less the days that have started. */
export const withdrawalRefund = (paidCents: number, startedAt: string, now = Date.now()) => {
  const used = Math.min(UNLIMITED_DAYS, Math.max(1, Math.ceil((now - Date.parse(startedAt)) / DAY_MS)));
  return paidCents - Math.round((paidCents * used) / UNLIMITED_DAYS);
};

/**
 * Withdrawing within 14 days (BW 6:230o, 6:230oa): the subscription ends at once and the unused days are paid back. The
 * withdrawal counts even when the refund cannot be sent right away; that is logged for the owner to do by hand.
 */
export async function withdrawUnlimited(who: Identity) {
  const row = await rowOf(who.id);
  if (!row?.stripe_subscription_id || !membershipFrom(row, false).withdrawUntil) throw new PaymentError('The 14 days in which you may withdraw are over. You can still cancel your subscription.', 409);
  const subscription = row.stripe_subscription_id;
  const invoice = await lastInvoice(subscription, ['payments']).catch((err) => { logger.warn({ err, event: 'membership.invoice_lookup_failed', subscription }, 'The invoice of a withdrawal could not be read'); return null; });
  await endSubscription(subscription);
  await save({ ...row, status: 'canceled', cancel_at_period_end: true });
  const refundCents = withdrawalRefund(invoice?.amount_paid ?? UNLIMITED_PRICE_CENTS, row.started_at);
  const refunds = stripeClient().refunds;
  const paidWith = idOf(invoice?.payments?.data?.[0]?.payment?.payment_intent as string | { id: string } | undefined);
  let refunded = refundCents === 0;
  if (!refunded && refunds && paidWith) {
    try {
      await refunds.create({ payment_intent: paidWith, amount: refundCents, reason: 'requested_by_customer', metadata: { app: checkoutDefaults().appTag, withdrawal: subscription } }, { idempotencyKey: `withdrawal-${subscription}` });
      refunded = true;
    } catch (err) { logger.error({ err, event: 'membership.refund_failed', subscription }, 'The refund after a withdrawal failed'); }
  }
  if (!refunded) logger.error({ event: 'membership.refund_by_hand', subscription, refundCents }, 'Refund this withdrawal by hand in Stripe within 14 days');
  logger.info({ event: 'membership.withdrawn', subscription, refundCents, refunded }, 'Plus Unlimited withdrawn by the member');
  return { refundCents, at: new Date().toISOString() };
}

/** For "Delete my account": ends the subscription at once in Stripe, then removes the row. */
export async function eraseMembership(userId: string) {
  const row = await rowOf(userId);
  if (row?.stripe_subscription_id && PAYING.has(row.status)) await endSubscription(row.stripe_subscription_id);
  cache.delete(userId);
  if (!bookatlasDb) { memory.delete(userId); return; }
  checked(await bookatlasDb.from('memberships').delete().eq('user_id', userId));
}

/** For "Download my data". */
export async function exportMembership(userId: string) {
  const row = await rowOf(userId);
  return row ? { status: row.status, startedAt: row.started_at, currentPeriodEnd: row.current_period_end, cancelAtPeriodEnd: row.cancel_at_period_end } : null;
}

setSubscriptionEvents(KIND, {
  async checkoutPaid(session) {
    const userId = session.client_reference_id!;
    const subId = idOf(session.subscription as string | { id: string } | null);
    if (!subId) return false;
    if (await endedForDeletedAccount(userId, subId)) return true;
    const known = (await rowOf(userId)) ?? freshRow(userId);
    // A new contract has its own 14 days in which the member may withdraw.
    const row = known.stripe_subscription_id === subId ? known : { ...known, started_at: new Date().toISOString() };
    const sub = await retrieve(subId);
    // Two payment pages open at once and both paid: the first subscription stays, the second is stopped.
    if (row.stripe_subscription_id && row.stripe_subscription_id !== subId && PAYING.has(row.status)) {
      if (!PAYING.has(sub.status)) return true;
      logger.error({ event: 'membership.duplicate', kept: row.stripe_subscription_id, stopped: subId }, 'A member paid twice for Plus Unlimited: the second subscription is stopped; refund its payment in Stripe');
      await endSubscription(subId);
      return true;
    }
    const next = await apply(row, sub);
    if (sub.latest_invoice && typeof sub.latest_invoice === 'object') await invoiceFor(sub.latest_invoice, userId);
    logger.info({ event: 'membership.subscribed', subscription: subId }, 'Plus Unlimited started');
    return PAYING.has(next.status);
  },
  async subscriptionChanged(event) {
    const found = await find('stripe_subscription_id', event.id);
    if (found === MISSING) throw new Error('[plus-unlimited] the memberships table is missing');
    // Events can arrive late or out of order, so Stripe is asked for the state now. A subscription without a row is
    // still being paid (checkoutPaid records it), or belonged to a deleted account.
    if (!found) return;
    const next = await apply(found, await retrieve(event.id));
    logger.info({ event: 'membership.changed', subscription: event.id, status: next.status }, 'Plus Unlimited changed');
  },
  async invoicePaid(invoice) {
    const subId = idOf(invoice.parent?.subscription_details?.subscription as string | { id: string } | undefined);
    const row = subId ? await find('stripe_subscription_id', subId) : null;
    if (!row || row === MISSING) return; // Inner Atlas Plus, or another site on the same Stripe account.
    await invoiceFor(invoice, row.user_id);
  },
});
