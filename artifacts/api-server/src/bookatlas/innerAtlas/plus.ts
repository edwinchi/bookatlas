/**
 * Inner Atlas Plus (TASK-0028, owner decision 2026-12-25): every signed-in reader gets a 13-day free trial from the
 * first time they open Inner Atlas, then needs the €4.99 monthly subscription; the administrator always has full
 * access. Their saved statements are kept while the subscription is off, so subscribing brings everything back.
 *
 * Stripe is the source of truth for the subscription. This table keeps the trial start and a copy of the subscription
 * state, refreshed by the webhook and, as a fallback, whenever the copy is out of date when the reader opens the page.
 * Each paid month gets a BooksAtlas VAT invoice (21%, a digital service, never part of an author's share).
 */
import type Stripe from 'stripe';
import { st, translator } from '@workspace/bookatlas-catalog/server-text';
import type { Identity } from '../../auth/policy.js';
import { logger } from '../../lib/logger.js';
import { bookatlasDb } from '../db/supabaseClient.js';
import { checkoutDefaults, paymentsConfigured, setSubscriptionEvents, stripeClient } from '../payments/checkout.js';
import { issueInvoice } from '../payments/invoices.js';
import { PaymentError } from '../payments/purchases.js';
import { PAYING, endSubscription, endedForDeletedAccount, idOf, periodEnd, subscriptionsApi } from '../payments/subscriptions.js';
import { membershipOf } from '../plus/unlimited.js';

export const TRIAL_DAYS = 13;
export const PLUS_PRICE_CENTS = 499;
export const PLUS_PRODUCT = 'inner-atlas-plus';
const DAY_MS = 86_400_000;

export interface PlusRow {
  user_id: string;
  trial_started_at: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  updated_at: string;
}

export type AccessState = 'admin' | 'active' | 'trial' | 'expired';
export interface Access {
  state: AccessState;
  trialDays: number;
  trialEndsAt: string | null;
  daysLeft: number;
  renewsAt: string | null;
  cancelAtPeriodEnd: boolean;
  priceCents: number;
  payments: boolean;
  /** Open because of BooksAtlas Plus Unlimited, which includes Inner Atlas: managed on that page, not here. */
  unlimited?: boolean;
  /** They pay for Inner Atlas Plus separately although their membership includes it. */
  alsoUnlimited?: boolean;
}

// ---- storage (memory when Supabase is not configured: local runs and tests) ----

const memory = new Map<string, PlusRow>();
export const resetPlusMemory = () => memory.clear();
let warned = false;
const tableMissing = (e: { message?: string; code?: string }) =>
  e.code === '42P01' || e.code === 'PGRST205' || /bookatlas_inner_atlas_plus|does not exist|schema cache/i.test(e.message ?? '');
/** MISSING: the table has not been created yet, so nobody is locked out. Any other error is thrown. */
const MISSING = Symbol('table missing');
function checked<T>(result: { data: T; error: { message?: string; code?: string } | null }): T | typeof MISSING {
  if (!result.error) return result.data;
  if (!tableMissing(result.error)) throw new Error(`[inner-atlas-plus] ${result.error.message ?? 'database error'}`);
  if (!warned) { warned = true; logger.warn({ err: result.error }, '[inner-atlas-plus] Trial and subscription are off; has migrations-2026-12-27-inner-atlas-plus.sql run?'); }
  return MISSING;
}

const COLUMNS = 'user_id,trial_started_at,stripe_customer_id,stripe_subscription_id,status,current_period_end,cancel_at_period_end,updated_at';

/** The reader's row; `undefined` when the table is missing. */
async function rowOf(userId: string): Promise<PlusRow | null | undefined> {
  if (!bookatlasDb) return memory.get(userId) ?? null;
  const data = checked(await bookatlasDb.from('inner_atlas_plus').select(COLUMNS).eq('user_id', userId).maybeSingle());
  return data === MISSING ? undefined : (data as PlusRow | null);
}

async function rowBySubscription(subscriptionId: string): Promise<PlusRow | null> {
  if (!bookatlasDb) return [...memory.values()].find((r) => r.stripe_subscription_id === subscriptionId) ?? null;
  const data = checked(await bookatlasDb.from('inner_atlas_plus').select(COLUMNS).eq('stripe_subscription_id', subscriptionId).maybeSingle());
  return data === MISSING ? null : (data as PlusRow | null);
}

async function save(row: PlusRow) {
  const next = { ...row, updated_at: new Date().toISOString() };
  if (!bookatlasDb) { memory.set(row.user_id, next); return; }
  checked(await bookatlasDb.from('inner_atlas_plus').upsert(next, { onConflict: 'user_id' }));
}

/** Starts the trial the first time a reader opens Inner Atlas; insert-only, so a second tab never restarts it. */
async function startTrial(userId: string): Promise<PlusRow | undefined> {
  const row: PlusRow = { user_id: userId, trial_started_at: new Date().toISOString(), stripe_customer_id: null, stripe_subscription_id: null, status: 'none', current_period_end: null, cancel_at_period_end: false, updated_at: new Date().toISOString() };
  if (!bookatlasDb) { if (!memory.has(userId)) memory.set(userId, row); return memory.get(userId)!; }
  const inserted = await bookatlasDb.from('inner_atlas_plus').upsert(row, { onConflict: 'user_id', ignoreDuplicates: true });
  if (checked(inserted) === MISSING) return undefined;
  return (await rowOf(userId)) ?? undefined;
}

// ---- access ----

/** What the reader may do now. Pure, so it is tested without Stripe or a database. */
export function accessFrom(row: PlusRow | undefined, isAdmin: boolean, now = Date.now()): Access {
  const base = { trialDays: TRIAL_DAYS, priceCents: PLUS_PRICE_CENTS, payments: paymentsConfigured() };
  if (isAdmin) return { ...base, state: 'admin', trialEndsAt: null, daysLeft: 0, renewsAt: null, cancelAtPeriodEnd: false };
  // Before the migration has run there is no trial to count: everyone keeps full access.
  if (!row) return { ...base, state: 'trial', trialEndsAt: null, daysLeft: TRIAL_DAYS, renewsAt: null, cancelAtPeriodEnd: false };
  const trialEnds = Date.parse(row.trial_started_at) + TRIAL_DAYS * DAY_MS;
  const paying = PAYING.has(row.status) && (!row.current_period_end || Date.parse(row.current_period_end) > now - DAY_MS);
  if (paying) return { ...base, state: 'active', trialEndsAt: null, daysLeft: 0, renewsAt: row.current_period_end, cancelAtPeriodEnd: row.cancel_at_period_end };
  if (now < trialEnds) return { ...base, state: 'trial', trialEndsAt: new Date(trialEnds).toISOString(), daysLeft: Math.ceil((trialEnds - now) / DAY_MS), renewsAt: null, cancelAtPeriodEnd: false };
  return { ...base, state: 'expired', trialEndsAt: new Date(trialEnds).toISOString(), daysLeft: 0, renewsAt: null, cancelAtPeriodEnd: false };
}

export const hasAccess = (a: Access) => a.state !== 'expired';

/** The reader's access, starting their trial on the first visit and refreshing a stale subscription copy from Stripe. */
export async function accessOf(who: Identity): Promise<Access> {
  if (who.role === 'admin') return accessFrom(undefined, true);
  let row = await rowOf(who.id);
  if (row === undefined) return accessFrom(undefined, false);
  const throughUnlimited = async (): Promise<Access | null> => {
    const member = await membershipOf(who).catch((err) => { logger.warn({ err, event: 'membership.lookup_failed' }, 'Membership lookup failed'); return null; });
    return member?.state === 'active' ? { ...accessFrom(undefined, false), state: 'active', daysLeft: 0, renewsAt: member.renewsAt, cancelAtPeriodEnd: member.cancelAtPeriodEnd, unlimited: true } : null;
  };
  // Their own Inner Atlas subscription is shown first, so a member who has both can still cancel it.
  if (!(row?.stripe_subscription_id && PAYING.has(row.status))) {
    const included = await throughUnlimited();
    if (included) return included;
  }
  if (!row) row = await startTrial(who.id);
  if (!row) return accessFrom(undefined, false);
  // The webhook keeps this current; when a renewal date has passed without news, ask Stripe once.
  if (row.stripe_subscription_id && (!row.current_period_end || Date.parse(row.current_period_end) < Date.now())) {
    row = await refresh(row).catch((err) => { logger.warn({ err, event: 'plus.refresh_failed' }, 'Inner Atlas Plus refresh failed'); return row!; });
  }
  const access = accessFrom(row, false);
  // Their own subscription just ended: the membership still opens Inner Atlas.
  if (access.state === 'expired') return (await throughUnlimited()) ?? access;
  // Paying for both: say so, next to the button that cancels this one.
  if (access.state === 'active' && !access.cancelAtPeriodEnd && await throughUnlimited()) return { ...access, alsoUnlimited: true };
  return access;
}

/** Does this reader pay for Inner Atlas Plus separately? Plus Unlimited includes it. Never starts a trial. */
export async function paysInnerAtlas(userId: string) {
  const row = await rowOf(userId);
  return !!row?.stripe_subscription_id && PAYING.has(row.status) && !row.cancel_at_period_end;
}

// ---- Stripe ----

async function apply(row: PlusRow, sub: Stripe.Subscription) {
  const next: PlusRow = { ...row, stripe_customer_id: idOf(sub.customer as string | { id: string }), stripe_subscription_id: sub.id, status: sub.status, current_period_end: periodEnd(sub), cancel_at_period_end: !!sub.cancel_at_period_end };
  await save(next);
  return next;
}

async function refresh(row: PlusRow) {
  const sub = await subscriptionsApi().retrieve(row.stripe_subscription_id!, { expand: ['latest_invoice'] });
  const next = await apply(row, sub);
  // A renewal invoice the webhook did not deliver is issued here (issueInvoice is idempotent per Stripe invoice).
  if (sub.latest_invoice && typeof sub.latest_invoice === 'object') await invoiceFor(sub.latest_invoice, next.user_id);
  return next;
}

/** One BooksAtlas VAT invoice per paid Stripe invoice, keyed by the Stripe invoice id. */
async function invoiceFor(invoice: Stripe.Invoice, userId: string, waiverAt: string | null = null) {
  if (invoice.status !== 'paid' || !invoice.amount_paid || !invoice.id) return;
  await issueInvoice({
    checkoutSessionId: invoice.id, paymentIntentId: null, userId,
    buyerEmail: invoice.customer_email ?? null, buyerName: invoice.customer_name ?? null,
    buyerCountry: invoice.customer_address?.country ?? null,
    currency: invoice.currency ?? 'eur', kind: 'service', withdrawalWaiverAt: waiverAt,
    lines: [{ bookId: PLUS_PRODUCT, title: 'Inner Atlas Plus, one month', gross: invoice.amount_paid }],
  });
}

export async function createPlusCheckout(who: Identity, appUrl: string, withdrawalWaiver: unknown, lang?: 'en' | 'nl' | 'fr') {
  if (withdrawalWaiver !== true) throw new PaymentError('Please confirm that Inner Atlas Plus may start immediately and that you then lose the 14-day right of withdrawal.');
  const access = await accessOf(who);
  if (access.state === 'admin' || access.state === 'active') throw new PaymentError('You already have Inner Atlas Plus.', 409);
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
        currency, unit_amount: PLUS_PRICE_CENTS, tax_behavior: 'inclusive', recurring: { interval: 'month' },
        product_data: { name: t(st('Inner Atlas Plus')), metadata: { product: PLUS_PRODUCT } },
      },
    }],
    automatic_tax: { enabled: tax },
    managed_payments: { enabled: false },
    custom_text: { submit: { message: t(st('Inner Atlas Plus starts at once and renews every month until you cancel; you can cancel online at any time. You asked for immediate access and confirmed that you lose the 14-day right of withdrawal.')) } },
    metadata: { app: appTag, kind: 'plus', userId: who.id, withdrawalWaiverAt: new Date().toISOString(), lang: lang ?? 'en' },
    subscription_data: { metadata: { app: appTag, kind: 'plus', userId: who.id } },
    success_url: `${appUrl}/inner-atlas?plus=paid&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl}/inner-atlas?plus=cancelled`,
  } as Stripe.Checkout.SessionCreateParams);
  if (!session.url) throw new PaymentError('Stripe did not return a checkout page. Please retry.', 503);
  return { url: session.url };
}

/** Cancel at the end of the paid month (the reader keeps access until then), or undo that. */
export async function setPlusCancelled(who: Identity, cancel: boolean) {
  const row = await rowOf(who.id);
  if (!row?.stripe_subscription_id) throw new PaymentError('There is no subscription to change.', 404);
  await apply(row, await subscriptionsApi().update(row.stripe_subscription_id, { cancel_at_period_end: cancel }));
  return accessOf(who);
}

/** For "Delete my account": ends any subscription at once in Stripe, then removes the row. */
export async function erasePlus(userId: string) {
  const row = await rowOf(userId);
  if (row?.stripe_subscription_id && PAYING.has(row.status)) {
    await endSubscription(row.stripe_subscription_id).catch((err) => {
      logger.error({ err, event: 'plus.cancel_on_erase_failed', subscription: row.stripe_subscription_id }, 'Inner Atlas Plus could not be cancelled when the account was deleted');
      throw err;
    });
  }
  if (!bookatlasDb) { memory.delete(userId); return; }
  checked(await bookatlasDb.from('inner_atlas_plus').delete().eq('user_id', userId));
}

/** For "Download my data". */
export async function exportPlus(userId: string) {
  const row = await rowOf(userId).catch(() => null);
  return row ? { trialStartedAt: row.trial_started_at, status: row.status, currentPeriodEnd: row.current_period_end, cancelAtPeriodEnd: row.cancel_at_period_end } : null;
}

// Registered with payments: the first payment, subscription changes and every paid month.
setSubscriptionEvents('plus', {
  async checkoutPaid(session) {
    const userId = session.client_reference_id!;
    const subId = idOf(session.subscription as string | { id: string } | null);
    if (!subId) return false;
    if (await endedForDeletedAccount(userId, subId)) return true;
    const row = (await rowOf(userId)) ?? (await startTrial(userId));
    if (!row) return false;
    const sub = await subscriptionsApi().retrieve(subId, { expand: ['latest_invoice'] });
    const next = await apply(row, sub);
    if (sub.latest_invoice && typeof sub.latest_invoice === 'object') await invoiceFor(sub.latest_invoice, next.user_id, session.metadata?.withdrawalWaiverAt ?? null);
    logger.info({ event: 'plus.subscribed', subscription: subId }, 'Inner Atlas Plus started');
    return PAYING.has(next.status);
  },
  async subscriptionChanged(sub) {
    const row = (await rowBySubscription(sub.id)) ?? (sub.metadata?.userId ? await rowOf(sub.metadata.userId) : null);
    if (!row) return;
    await apply(row, sub);
    logger.info({ event: 'plus.changed', subscription: sub.id, status: sub.status }, 'Inner Atlas Plus changed');
  },
  async invoicePaid(invoice) {
    const subId = idOf(invoice.parent?.subscription_details?.subscription as string | { id: string } | undefined);
    if (!subId) return;
    const row = await rowBySubscription(subId);
    if (!row) return; // Another site on the same Stripe account.
    await invoiceFor(invoice, row.user_id);
  },
});
