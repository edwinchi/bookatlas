import Stripe from 'stripe';
import { st, translator } from '@workspace/bookatlas-catalog/server-text';
import { sendOrderConfirmation } from './confirmation.js';
import type { Book } from '@workspace/bookatlas-catalog/types';
import { MIN_EBOOK_PRICE } from '@workspace/bookatlas-catalog/publishing';
import type { Identity } from '../../auth/policy.js';
import { logger } from '../../lib/logger.js';
import { PaymentError, markRefunded, purchasedBookIds, purchasesOf, recordPaid } from './purchases.js';
import { invoicesOf, issueInvoice, markInvoiceRefunded } from './invoices.js';
import { audioAccess, baseOfAudio } from '../narration/edition.js';
import { bundleById } from '@workspace/bookatlas-catalog';
import { vatCountry } from './vat.js';

/** The parts of the Stripe client BooksAtlas uses; tests substitute a fake. */
export type StripeClient = {
  checkout: { sessions: Pick<Stripe['checkout']['sessions'], 'create' | 'retrieve' | 'listLineItems'> };
  refunds?: Pick<Stripe['refunds'], 'create'>;
  paymentIntents?: Pick<Stripe['paymentIntents'], 'retrieve'>;
  /** Inner Atlas Plus (TASK-0028): the monthly subscription. */
  subscriptions?: Pick<Stripe['subscriptions'], 'retrieve' | 'update' | 'cancel'>;
  /** A membership's last invoice: the page to pay it, and the payment to refund after a withdrawal. */
  invoices?: Pick<Stripe['invoices'], 'retrieve'>;
  webhooks: Pick<Stripe['webhooks'], 'constructEvent'>;
};

let client: StripeClient | null = null;
export function setStripeClient(next: StripeClient | null) { client = next; }

/** Live only with both the key and the webhook secret: a paid order must always be fulfilled. */
export const paymentsConfigured = () => !!client || (!!process.env.STRIPE_SECRET_KEY?.trim() && !!process.env.STRIPE_WEBHOOK_SECRET?.trim());
/** Stripe Tax stays off until the owner has added the tax registrations in Stripe (STRIPE_TAX=on). */
const taxEnabled = () => process.env.STRIPE_TAX?.trim() === 'on';
/** Stripe tax code "Digital Books - downloaded - non subscription - with permanent rights", set by BooksAtlas on every eBook. */
export const EBOOK_TAX_CODE = 'txcd_10302000';
/** iDEAL charges in euros only; Adaptive Pricing in Stripe shows other buyers their own currency. */
const CURRENCY = 'eur';
/** The site address in order emails; set by mountPayments (APP_URL). */
let emailAppUrl = 'https://booksatlas.app';
export function setEmailAppUrl(url: string) { emailAppUrl = url.replace(/\/+$/, ''); }
const MAX_BOOKS = 20;
/**
 * The Stripe account also serves other sites; their events reach this webhook too and are ignored. A local test run
 * sets STRIPE_APP_TAG (e.g. bookatlas-local) so production never fulfils, invoices or counts its payments.
 */
const APP_TAG = process.env.STRIPE_APP_TAG?.trim() || 'bookatlas';

/** The shared Stripe client, for the Inner Atlas Plus subscription (innerAtlas/plus.ts). */
export const stripeClient = () => stripe();
export const checkoutDefaults = () => ({ currency: CURRENCY, appTag: APP_TAG, tax: taxEnabled() });

/** Each subscription (Inner Atlas Plus, Plus Unlimited) is handled by its own module, registered at start-up, like narration. */
export type SubscriptionEvents = {
  checkoutPaid(session: Stripe.Checkout.Session): Promise<boolean>;
  subscriptionChanged(subscription: Stripe.Subscription): Promise<void>;
  invoicePaid(invoice: Stripe.Invoice): Promise<void>;
};
/** By the `kind` in the metadata BooksAtlas puts on its Stripe subscriptions: 'plus' (Inner Atlas) or 'unlimited'. */
const subscriptionEvents = new Map<string, SubscriptionEvents>();
export function setSubscriptionEvents(kind: string, events: SubscriptionEvents) { subscriptionEvents.set(kind, events); }

function stripe(): StripeClient {
  if (client) return client;
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new PaymentError('Payments are not set up yet.', 503);
  client = new Stripe(key, { maxNetworkRetries: 2, timeout: 20_000 });
  return client;
}

/**
 * Only real BooksAtlas eBooks with a prepared file are sold; the demo catalogue is not. A price under the floor
 * (set before the floor existed) is refused too, so no sale costs more in fees than the commission earns.
 */
const sellable = (book: Book | null | undefined): book is Book => !!book?.hasReaderContent && book.price >= MIN_EBOOK_PRICE;

/**
 * The checks every checkout makes, whatever the payment method (Stripe or crypto): the withdrawal waiver,
 * 1 to 20 sellable BooksAtlas eBooks, none already owned. Prices always come from the server.
 */
export async function validateCart(who: Identity, requested: unknown, findBook: (id: string) => Promise<Book | null | undefined>, withdrawalWaiver?: unknown) {
  // Directive 2011/83/EU art. 16(m): digital content may open at once only with the buyer's express consent
  // and acknowledgement that the 14-day withdrawal right is lost; the cart asks for both.
  if (withdrawalWaiver !== true) throw new PaymentError('Please confirm that your eBooks may open immediately and that you then lose the 14-day right of withdrawal.');
  const waiverAt = new Date().toISOString();
  const ids = [...new Set(Array.isArray(requested) ? requested.map(String) : [])];
  if (!ids.length || ids.length > MAX_BOOKS) throw new PaymentError(`Choose between 1 and ${MAX_BOOKS} books.`);
  const books = await Promise.all(ids.map((id) => findBook(id)));
  const unsellable = books.findIndex((b) => !sellable(b));
  if (unsellable >= 0) {
    const title = books[unsellable]?.title;
    throw new PaymentError(title ? `"${title}" is a preview title and cannot be bought yet. Remove it from your cart.` : 'One of these books is no longer available.', 422);
  }
  const owned = new Set(await purchasedBookIds(who.id));
  const already = (books as Book[]).find((b) => owned.has(b.id));
  if (already) throw new PaymentError(`You already own "${already.title}".`, 409);
  // An audiobook bundle: refused only when every audiobook in it can already be heard in full.
  for (const id of ids) {
    const bundle = bundleById(id);
    if (!bundle) continue;
    const access = await Promise.all(bundle.books.map(async (b) => audioAccess(b.id, await findBook(b.id), who, { membership: false })));
    if (access.every((a) => a === 'full')) throw new PaymentError(`You can already listen to every audiobook in "${bundle.title}".`, 409);
  }
  // The natural audiobook (cycle 9) is an add-on to the eBook: bought with it, after it, or with a free eBook.
  for (const id of ids) {
    const base = baseOfAudio(id);
    if (!base) continue;
    const ebook = await findBook(base);
    if (!ids.includes(base) && !owned.has(base) && ebook?.price !== 0) {
      throw new PaymentError(`The audiobook of "${ebook?.title ?? 'this book'}" is an add-on to the eBook: add the eBook to your cart too.`, 422);
    }
    // A member may still buy a book or audiobook to keep after the membership ends.
    if (await audioAccess(base, ebook, who, { membership: false }) === 'full') throw new PaymentError(`You can already listen to all of "${ebook?.title ?? 'this book'}".`, 409);
  }
  return { ids, books: books as Book[], waiverAt };
}

export async function createCheckout(who: Identity, requested: unknown, findBook: (id: string) => Promise<Book | null | undefined>, appUrl: string, withdrawalWaiver?: unknown, lang?: 'en' | 'nl' | 'fr') {
  const { ids, books, waiverAt } = await validateCart(who, requested, findBook, withdrawalWaiver);

  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    client_reference_id: who.id,
    customer_email: who.email,
    // The payment page in the language the reader chose on BooksAtlas (otherwise the browser's).
    ...(lang ? { locale: lang } : {}),
    line_items: (books as Book[]).map((book) => ({
      quantity: 1,
      price_data: {
        currency: CURRENCY,
        // Prices are set on the server from the catalogue, VAT included as EU consumer prices must be.
        unit_amount: Math.round(book.price * 100),
        tax_behavior: 'inclusive',
        product_data: {
          name: book.title,
          tax_code: EBOOK_TAX_CODE,
          metadata: { bookId: book.id },
          ...(book.coverImage.startsWith('/') && appUrl.startsWith('https://') ? { images: [`${appUrl}${book.coverImage}`] } : {}),
        },
      },
    })),
    automatic_tax: { enabled: taxEnabled() },
    // BooksAtlas, not Stripe, is the seller and sets VAT-inclusive prices. The Stripe account enables Managed
    // Payments (Stripe as merchant of record) by default, which refuses automatic_tax[enabled]=false.
    managed_payments: { enabled: false },
    // Digital content opens at once: the buyer agrees that the 14-day withdrawal right ends when access starts.
    // In the reader's language, like the rest of Stripe's page.
    custom_text: { submit: { message: translator(lang ?? 'en')(st('You asked for immediate access to your eBooks and confirmed that you lose the 14-day right of withdrawal once they open. Faulty books are always refunded: {link}'), { link: `${appUrl}/refunds` }) } },
    allow_promotion_codes: true,
    metadata: { app: APP_TAG, userId: who.id, bookIds: ids.join(','), withdrawalWaiverAt: waiverAt, lang: lang ?? 'en' },
    payment_intent_data: { metadata: { app: APP_TAG, userId: who.id, bookIds: ids.join(',') } },
    success_url: `${appUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl}/?checkout=cancelled`,
  });
  if (!session.url) throw new PaymentError('Stripe did not return a checkout page. Please retry.', 503);
  return { url: session.url, id: session.id };
}

/** Store every book of a paid session. Called by the webhook and by the success page; both are idempotent. */
/** Narration orders (TASK-0008) are fulfilled by the narration service, registered at start-up. */
export type NarrationPaid = (order: { narrationId: string; checkoutSessionId: string; paymentIntentId: string | null; userId: string; email: string | null; name: string | null; country: string | null; currency: string; amountTotal: number }) => Promise<void>;
let narrationPaid: NarrationPaid | null = null;
export function setNarrationPaidHandler(handler: NarrationPaid | null) { narrationPaid = handler; }

async function fulfil(session: Stripe.Checkout.Session) {
  if (session.metadata?.app !== APP_TAG) return false;
  if (session.payment_status !== 'paid' || !session.client_reference_id) return false;
  const subscription = subscriptionEvents.get(session.metadata?.kind ?? '');
  if (subscription) return subscription.checkoutPaid(session);
  if (session.metadata?.kind === 'narration') {
    if (!narrationPaid || !session.metadata.narrationId) return false;
    await narrationPaid({
      narrationId: session.metadata.narrationId, checkoutSessionId: session.id,
      paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null,
      userId: session.client_reference_id, email: session.customer_details?.email ?? session.customer_email ?? null,
      name: session.customer_details?.name ?? null, country: session.customer_details?.address?.country ?? null,
      currency: session.currency ?? CURRENCY, amountTotal: session.amount_total ?? 0,
    });
    return true;
  }
  const items = await stripe().checkout.sessions.listLineItems(session.id, { limit: 100, expand: ['data.price.product'] });
  const paymentIntent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null;
  const lines = items.data.flatMap((item) => {
    const product = item.price?.product;
    const bookId = product && typeof product === 'object' && 'metadata' in product ? product.metadata?.bookId : undefined;
    return bookId ? [{
      user_id: session.client_reference_id!, book_id: bookId, checkout_session_id: session.id,
      payment_intent_id: paymentIntent, amount_total: item.amount_total, currency: item.currency,
    }] : [];
  });
  await recordPaid(lines);
  // VAT is worked out by BooksAtlas from the buyer's country (Stripe Managed Payments is off).
  const titles = new Map(items.data.map((item) => {
    const product = item.price?.product;
    const bookId = product && typeof product === 'object' && 'metadata' in product ? product.metadata?.bookId : undefined;
    return [bookId, item.description ?? ''] as const;
  }));
  // The book is unlocked above whatever happens here. A failed invoice is logged for the owner and issued on
  // the next fulfilment of this session (the buyer's success-page check); issueInvoice is idempotent.
  let invoice: Awaited<ReturnType<typeof issueInvoice>> | null = null;
  try {
    const evidence = await paymentEvidence(paymentIntent);
    invoice = await issueInvoice({
      checkoutSessionId: session.id, paymentIntentId: paymentIntent, userId: session.client_reference_id,
      buyerEmail: session.customer_details?.email ?? session.customer_email ?? null,
      buyerName: session.customer_details?.name ?? null,
      buyerCountry: vatCountry(session.customer_details?.address?.country, evidence),
      withdrawalWaiverAt: session.metadata?.withdrawalWaiverAt ?? null,
      currency: session.currency ?? CURRENCY,
      lines: lines.map((l) => ({ bookId: l.book_id, title: titles.get(l.book_id) || l.book_id, gross: l.amount_total })),
    });
  } catch (err) {
    logger.error({ err, event: 'payments.invoice_failed', session: session.id }, 'Invoice could not be issued');
  }
  // The order confirmation in the buyer's language (Consumer Rights Directive art. 8(7)); sent once per checkout.
  if (invoice) {
    const lang = (['nl', 'fr'].includes(session.metadata?.lang ?? '') ? session.metadata!.lang : 'en') as 'en' | 'nl' | 'fr';
    await sendOrderConfirmation(invoice, lang, emailAppUrl);
  }
  logger.info({ event: 'payments.fulfilled', session: session.id, books: lines.length, invoice: invoice?.seq ?? null, vatScheme: invoice?.vat_scheme ?? null }, 'Checkout fulfilled');
  return true;
}

/** The second piece of VAT evidence: the card's issuing country, or the payment method (iDEAL, Bancontact …). */
async function paymentEvidence(paymentIntentId: string | null): Promise<{ cardCountry?: string | null; method?: string | null }> {
  const intents = stripe().paymentIntents;
  if (!paymentIntentId || !intents) return {};
  try {
    const pi = await intents.retrieve(paymentIntentId, { expand: ['latest_charge'] });
    const details = pi.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge.payment_method_details : null;
    return { cardCountry: details?.card?.country ?? null, method: details?.type ?? null };
  } catch (err) {
    // The billing country alone still decides; logged so the owner can see evidence was missing.
    logger.warn({ err, event: 'payments.vat_evidence_missing', paymentIntent: paymentIntentId }, 'Payment country could not be read');
    return {};
  }
}

export async function handleWebhook(rawBody: Buffer, signature: string | undefined) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) throw new PaymentError('Payments are not set up yet.', 503);
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(rawBody, signature ?? '', secret);
  } catch {
    logger.warn({ event: 'payments.webhook_rejected' }, 'Stripe webhook with an invalid signature');
    throw new PaymentError('Invalid Stripe signature.', 400);
  }
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await fulfil(event.data.object);
      break;
    case 'charge.refunded': {
      const charge = event.data.object;
      const intent = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
      if (charge.refunded && intent) {
        await markRefunded(intent);
        await markInvoiceRefunded(intent).catch((err) => logger.error({ err, event: 'payments.invoice_failed', paymentIntent: intent }, 'Invoice refund could not be recorded'));
        logger.info({ event: 'payments.refunded', paymentIntent: intent }, 'Purchase refunded; the book is locked again');
      }
      break;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      if (event.data.object.metadata?.app === APP_TAG) await subscriptionEvents.get(event.data.object.metadata.kind ?? 'plus')?.subscriptionChanged(event.data.object);
      break;
    case 'invoice.paid':
      // Each module looks the subscription up in its own table and ignores the other's.
      for (const events of subscriptionEvents.values()) await events.invoicePaid(event.data.object);
      break;
    default:
      break;
  }
  return { received: true };
}

/** The success page asks whether the payment went through; paid sessions are fulfilled here too. */
export async function checkoutStatus(who: Identity, sessionId: string) {
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(sessionId)) throw new PaymentError('Unknown checkout.', 404);
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.client_reference_id !== who.id) throw new PaymentError('Unknown checkout.', 404);
  const paid = await fulfil(session);
  return {
    paid,
    pending: !paid && session.status === 'complete',
    bookIds: (session.metadata?.bookIds ?? '').split(',').filter(Boolean),
  };
}

/** Full refund of one order, started by an administrator; the charge.refunded webhook then locks the book. */
export async function refundPayment(paymentIntentId: string, invoiceSeq: number) {
  const refunds = stripe().refunds;
  if (!refunds) throw new PaymentError('Refunds are not available.', 503);
  const refund = await refunds.create({ payment_intent: paymentIntentId, reason: 'requested_by_customer', metadata: { app: APP_TAG, invoice: String(invoiceSeq) } });
  // A refund Stripe completes at once (most cards) locks the book now; the charge.refunded webhook does the same
  // for refunds that complete later (iDEAL, SEPA), so a missed webhook no longer leaves a refunded book open.
  if (refund.status === 'succeeded') {
    await markRefunded(paymentIntentId);
    await markInvoiceRefunded(paymentIntentId).catch((err) => logger.error({ err, event: 'payments.invoice_failed', paymentIntent: paymentIntentId }, 'Invoice refund could not be recorded'));
  }
  return refund;
}

/**
 * Orders paid before invoices existed (or whose invoice failed) get one when the buyer opens their orders.
 * They carry no recorded withdrawal waiver, so the statutory 14-day withdrawal right applies to them.
 */
export async function backfillInvoices(userId: string) {
  const [purchases, invoices] = await Promise.all([purchasesOf(userId), invoicesOf(userId)]);
  const invoiced = new Set(invoices.map((i) => i.checkout_session_id));
  const missing = [...new Set(purchases.filter((p) => !invoiced.has(p.checkout_session_id) && !p.checkout_session_id.startsWith('cg_') && !p.checkout_session_id.startsWith('pp_')).map((p) => p.checkout_session_id))].slice(0, 10);
  for (const id of missing) {
    try {
      const session = await stripe().checkout.sessions.retrieve(id);
      if (session.client_reference_id === userId) await fulfil(session);
    } catch (err) {
      logger.warn({ err, event: 'payments.invoice_backfill_failed', session: id }, 'Invoice backfill failed');
    }
  }
  return missing.length;
}

/**
 * Checkout for the natural audiobook add-on (TASK-0008): a service at a VAT-inclusive price (21% Dutch VAT,
 * applied by BooksAtlas). The price comes from the server's quote; the browser only names the order.
 */
export async function createNarrationCheckout(who: Identity, order: { narrationId: string; bookId: string; title: string; voice: string; priceCents: number }, appUrl: string) {
  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    client_reference_id: who.id,
    customer_email: who.email,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: CURRENCY,
        unit_amount: order.priceCents,
        tax_behavior: 'inclusive',
        product_data: { name: `Natural audiobook narration: ${order.title}`.slice(0, 250), description: `Recorded once with the Gemini studio voice ${order.voice}.`, metadata: { narrationId: order.narrationId } },
      },
    }],
    automatic_tax: { enabled: taxEnabled() },
    managed_payments: { enabled: false },
    metadata: { app: APP_TAG, kind: 'narration', narrationId: order.narrationId, bookId: order.bookId, userId: who.id },
    payment_intent_data: { metadata: { app: APP_TAG, kind: 'narration', narrationId: order.narrationId } },
    success_url: `${appUrl}/?narration=paid&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl}/?narration=cancelled`,
  });
  if (!session.url) throw new PaymentError('Stripe did not return a checkout page. Please retry.', 503);
  return { url: session.url, id: session.id };
}

/** The success page after paying for narration fulfils the order too, in case the webhook is delayed. */
export async function confirmCheckout(who: Identity, sessionId: string) {
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(sessionId)) throw new PaymentError('Unknown checkout.', 404);
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.client_reference_id !== who.id) throw new PaymentError('Unknown checkout.', 404);
  return fulfil(session);
}
