import type Stripe from 'stripe';
import { PaymentError } from './purchases.js';
import { stripeClient } from './checkout.js';
import { logger } from '../../lib/logger.js';

/** What BooksAtlas's subscriptions share: Inner Atlas Plus (innerAtlas/plus.ts) and Plus Unlimited (plus/unlimited.ts). */

/** Stripe states in which the reader keeps access (past_due: Stripe is still retrying the card). */
export const PAYING = new Set(['active', 'trialing', 'past_due']);

export const subscriptionsApi = () => {
  const api = stripeClient().subscriptions;
  if (!api) throw new PaymentError('Subscriptions are not available.', 503);
  return api;
};

/** API 2025+ keeps the billing period on the subscription item. */
export const periodEnd = (sub: Stripe.Subscription) => {
  const end = sub.items?.data?.[0]?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end;
  return end ? new Date(end * 1000).toISOString() : null;
};

/**
 * Ends a subscription at once, for a deleted account or a withdrawal. One that Stripe already ended (from its
 * dashboard, or by an earlier try) counts as done; any other failure is thrown, so nobody is charged unnoticed.
 */
export async function endSubscription(id: string) {
  try { await subscriptionsApi().cancel(id); } catch (err) {
    const sub = await subscriptionsApi().retrieve(id);
    if (sub.status !== 'canceled' && sub.status !== 'incomplete_expired') throw err;
  }
}

let accountExists: (userId: string) => Promise<boolean> = async () => true;
/** The sign-in provider's account lookup, registered at start-up. */
export function setAccountLookup(find: typeof accountExists | null) { accountExists = find ?? (async () => true); }

/**
 * A payment page stays open for a day, so it can be paid after the account was deleted. Nobody could cancel that
 * subscription, so it is ended at once and logged for a refund. A failed lookup is thrown: Stripe then tries again.
 */
export async function endedForDeletedAccount(userId: string, subscriptionId: string) {
  if (await accountExists(userId)) return false;
  logger.error({ event: 'subscription.deleted_account', subscription: subscriptionId }, 'A deleted account paid for a subscription: it is stopped; refund its payment in Stripe');
  await endSubscription(subscriptionId);
  return true;
}

export const idOf = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null);
