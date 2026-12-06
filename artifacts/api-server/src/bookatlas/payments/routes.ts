import express, { type Express, type Request, type Response } from 'express';
import { langFromCookie, localize } from '@workspace/bookatlas-catalog/server-text';
import type { Book } from '@workspace/bookatlas-catalog/types';
import { logger } from '../../lib/logger.js';
import { backfillInvoices, checkoutStatus, createCheckout, handleWebhook, paymentsConfigured, refundPayment, setEmailAppUrl } from './checkout.js';
import { PaymentError, purchasedBookIds } from './purchases.js';
import { createCryptoCheckout, cryptoConfigured, cryptoOrderStatus, handleCryptoCallback, isCryptoPayment, refundCryptoPayment } from './crypto.js';
import { MOBILE_MONEY_COUNTRIES, createMobileMoneyCheckout, handleMobileMoneyCallback, isMobileMoneyPayment, mobileMoneyConfigured, mobileMoneyOrderStatus, mobileMoneyQuote, refundMobileMoneyPayment } from './mobileMoney.js';
import { authorSales, authorSalesCsv, renderRoyaltyStatement, royaltyStatement } from './authorSales.js';
import { getPayout, handlePayoutCallback, markBatchPaid, markPayoutFailed, payoutBalance, payoutOverview, publicPayout, runPayouts, savePayout, sepaFile } from './payouts.js';
import { memoryInvoices, REFUND_WINDOW_DAYS, invoiceBySeq, invoiceForUser, invoiceNumber, invoicesOf, recordRefundDecision, refundRequests, refundState, refundableUntil, renderInvoiceHtml, requestRefund, sellerDetails, vatSummary, type Invoice } from './invoices.js';

function guarded(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await handler(req, res);
    } catch (error) {
      // Readers and authors see the message in their language (step 13); admin-only messages stay English.
      if (error instanceof PaymentError) { res.status(error.status).json({ error: localize(error.message, langFromCookie(req.headers.cookie)), ...((error as PaymentError & { fields?: unknown }).fields ? { fields: (error as PaymentError & { fields?: unknown }).fields } : {}) }); return; }
      logger.error({ err: error }, 'Payment request failed');
      res.status(503).json({ error: localize('Payments are temporarily unavailable. You have not been charged; please retry.', langFromCookie(req.headers.cookie)) });
    }
  };
}

const seqParam = (raw: unknown) => {
  const seq = Number(raw);
  if (!Number.isSafeInteger(seq) || seq < 1) throw new PaymentError('Unknown invoice.', 404);
  return seq;
};
/** The access policy already makes /api/manager admin-only; checked here too, as other admin routes do. */
function requireAdmin(req: Request) {
  if (req.bookatlasIdentity?.role !== 'admin') throw new PaymentError('Administrator access is required.', 403);
}
const summary = (i: Invoice) => ({
  method: i.payment_intent_id?.startsWith('cg_') ? 'crypto' : i.payment_intent_id?.startsWith('pp_') ? 'mobile-money' : 'card',
  seq: i.seq, number: invoiceNumber(i), issuedAt: i.issued_at, status: i.status, currency: i.currency,
  grossCents: i.amount_gross, vatCents: i.amount_vat, books: i.lines.map((l) => ({ bookId: l.bookId, title: l.title })),
  refund: {
    state: refundState(i), until: refundableUntil(i), requestedAt: i.refund_requested_at, decision: i.refund_decision,
    // Without a recorded waiver the buyer still has the statutory 14-day right of withdrawal: refund on request.
    statutoryWithdrawal: !i.withdrawal_waiver_at,
  },
});

/**
 * Stripe Checkout (TASK-0004). Mount before the app-wide JSON parser: the webhook signature is
 * checked against the raw request body.
 */
export function mountPayments(app: Express, findBook: (id: string) => Promise<Book | null | undefined>, appUrl: string) {
  setEmailAppUrl(appUrl);
  app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), guarded(async (req, res) => {
    if (!Buffer.isBuffer(req.body)) throw new PaymentError('Expected a Stripe event.', 415);
    res.json(await handleWebhook(req.body, req.get('stripe-signature')));
  }));

  const json = express.json({ limit: '16kb' });
  app.get('/api/payments/config', (_req, res) => {
    res.json({
      enabled: paymentsConfigured(), crypto: cryptoConfigured(), currency: 'EUR',
      mobileMoney: mobileMoneyConfigured() ? Object.entries(MOBILE_MONEY_COUNTRIES).map(([code, c]) => ({ code, currency: c.currency, wallets: c.wallets })) : [],
    });
  });
  app.post('/api/checkout/sessions', json, guarded(async (req, res) => {
    res.status(201).json(await createCheckout(req.bookatlasIdentity!, req.body?.bookIds, findBook, appUrl, req.body?.withdrawalWaiver, langFromCookie(req.headers.cookie)));
  }));
  app.get('/api/checkout/sessions/:id', guarded(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await checkoutStatus(req.bookatlasIdentity!, String(req.params.id)));
  }));
  // Crypto payments through CoinGate (owner decision 2026-11-15). CoinGate posts its callback as a form.
  app.post('/api/crypto/orders', json, guarded(async (req, res) => {
    if (!req.bookatlasIdentity) throw new PaymentError('Please sign in with a verified email address.', 401);
    if (!cryptoConfigured()) throw new PaymentError('Crypto payments are not available yet.', 503);
    res.status(201).json(await createCryptoCheckout(req.bookatlasIdentity, req.body?.bookIds, findBook, appUrl, req.body?.withdrawalWaiver));
  }));
  app.post('/api/crypto/callback', express.urlencoded({ extended: false, limit: '32kb' }), json, guarded(async (req, res) => {
    res.json(await handleCryptoCallback((req.body ?? {}) as Record<string, unknown>));
  }));
  app.get('/api/crypto/orders/:id', guarded(async (req, res) => {
    if (!req.bookatlasIdentity) throw new PaymentError('Please sign in with a verified email address.', 401);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await cryptoOrderStatus(req.bookatlasIdentity, String(req.params.id)));
  }));
  // Mobile money through pawaPay for readers in Africa (owner request 2026-12-04).
  app.get('/api/mobile-money/quote', guarded(async (req, res) => {
    if (!mobileMoneyConfigured()) throw new PaymentError('Mobile money is not available yet.', 503);
    const cents = Number(req.query.cents);
    if (!Number.isSafeInteger(cents) || cents < 1 || cents > 100_000_00) throw new PaymentError('Unknown amount.', 400);
    res.json(await mobileMoneyQuote(cents, String(req.query.country ?? '')));
  }));
  app.post('/api/mobile-money/orders', json, guarded(async (req, res) => {
    if (!req.bookatlasIdentity) throw new PaymentError('Please sign in with a verified email address.', 401);
    if (!mobileMoneyConfigured()) throw new PaymentError('Mobile money is not available yet.', 503);
    res.status(201).json(await createMobileMoneyCheckout(req.bookatlasIdentity, req.body?.bookIds, req.body?.country, findBook, appUrl, req.body?.withdrawalWaiver, langFromCookie(req.headers.cookie)));
  }));
  app.post('/api/mobile-money/callback', json, guarded(async (req, res) => {
    res.json(await handleMobileMoneyCallback((req.body ?? {}) as Record<string, unknown>));
  }));
  app.get('/api/mobile-money/orders/:id', guarded(async (req, res) => {
    if (!req.bookatlasIdentity) throw new PaymentError('Please sign in with a verified email address.', 401);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await mobileMoneyOrderStatus(req.bookatlasIdentity, String(req.params.id)));
  }));
  app.get('/api/purchases', guarded(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ bookIds: await purchasedBookIds(req.bookatlasIdentity!.id) });
  }));
  // Invoices (owner decision 2026-11-14: BooksAtlas handles VAT). Buyers see only their own.
  app.get('/api/invoices', guarded(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    let invoices = await invoicesOf(req.bookatlasIdentity!.id);
    if (paymentsConfigured() && await backfillInvoices(req.bookatlasIdentity!.id)) invoices = await invoicesOf(req.bookatlasIdentity!.id);
    res.json({ refundWindowDays: REFUND_WINDOW_DAYS, invoices: invoices.map(summary) });
  }));
  app.get('/api/invoices/:seq', guarded(async (req, res) => {
    const invoice = await invoiceForUser(req.bookatlasIdentity!.id, seqParam(req.params.seq));
    res.setHeader('Cache-Control', 'private, no-store');
    res.type('html').send(renderInvoiceHtml(invoice, langFromCookie(req.headers.cookie)));
  }));
  app.post('/api/invoices/:seq/refund-request', json, guarded(async (req, res) => {
    await requestRefund(req.bookatlasIdentity!.id, seqParam(req.params.seq), req.body?.reason);
    res.status(202).json(summary(await invoiceForUser(req.bookatlasIdentity!.id, seqParam(req.params.seq))));
  }));
  app.get('/api/manager/refund-requests', guarded(async (req, res) => {
    requireAdmin(req);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ requests: (await refundRequests()).map((i) => ({ ...summary(i), buyerEmail: i.buyer_email, reason: i.refund_reason, decidedAt: i.refund_decided_at })) });
  }));
  app.post('/api/manager/refund-requests/:seq/:decision', json, guarded(async (req, res) => {
    requireAdmin(req);
    const decision = req.params.decision === 'approve' ? 'approved' : req.params.decision === 'decline' ? 'declined' : null;
    if (!decision) throw new PaymentError('Unknown decision.', 404);
    const invoice = await invoiceBySeq(seqParam(req.params.seq));
    if (refundState(invoice) !== 'requested') throw new PaymentError('This order has no open refund request.', 409);
    if (decision === 'approved') {
      if (!invoice.payment_intent_id) throw new PaymentError('This order has no Stripe payment to refund.', 409);
      // Crypto: the money goes back from the CoinGate dashboard; access closes here.
      if (isCryptoPayment(invoice.payment_intent_id)) await refundCryptoPayment(invoice.payment_intent_id);
      // Mobile money: pawaPay sends the full amount back to the buyer's wallet.
      else if (isMobileMoneyPayment(invoice.payment_intent_id)) await refundMobileMoneyPayment(invoice.payment_intent_id);
      // Stripe first: the decision is only recorded once the money is on its way back.
      else await refundPayment(invoice.payment_intent_id, invoice.seq);
    }
    await recordRefundDecision(invoice.seq, decision, req.bookatlasIdentity!.id);
    res.json(summary(await invoiceBySeq(invoice.seq)));
  }));
  // Author sales dashboard: only the signed-in author's own published books.
  app.get('/api/author/sales', guarded(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    // The access policy already requires a signed-in reader; checked here too.
    if (!req.bookatlasIdentity) throw new PaymentError('Please sign in with a verified email address.', 401);
    res.json(await authorSales(req.bookatlasIdentity.id, memoryInvoices));
  }));
  // Author hub (cycle 6): sales export, monthly royalty statements and payout details, own data only.
  const author = (req: Request) => {
    if (!req.bookatlasIdentity) throw new PaymentError('Please sign in with a verified email address.', 401);
    return req.bookatlasIdentity;
  };
  app.get('/api/author/sales.csv', guarded(async (req, res) => {
    const csv = await authorSalesCsv(author(req).id, memoryInvoices);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="booksatlas-sales-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.type('text/csv; charset=utf-8').send(csv);
  }));
  app.get('/api/author/statements/:month', guarded(async (req, res) => {
    const st = await royaltyStatement(author(req).id, String(req.params.month), memoryInvoices);
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.query.format === 'json') { res.json(st); return; }
    const seller = sellerDetails();
    res.type('html').send(renderRoyaltyStatement(st, { name: seller.name, lines: [...seller.address.split('\n'), `VAT ${seller.vatId} · KvK ${seller.kvk}`] }, langFromCookie(req.headers.cookie)));
  }));
  app.get('/api/author/payout', guarded(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(publicPayout(await getPayout(author(req).id)));
  }));
  app.put('/api/author/payout', json, guarded(async (req, res) => {
    res.json(await savePayout(author(req).id, (req.body ?? {}) as Record<string, unknown>));
  }));
  // Payouts (step 12): the author's balance and payout history; the owner's payout runs.
  app.get('/api/author/payouts', guarded(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await payoutBalance(author(req).id, memoryInvoices));
  }));
  app.get('/api/manager/payouts', guarded(async (req, res) => {
    requireAdmin(req);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await payoutOverview(memoryInvoices));
  }));
  app.post('/api/manager/payouts/run', json, guarded(async (req, res) => {
    requireAdmin(req);
    res.json(await runPayouts(memoryInvoices));
  }));
  app.get('/api/manager/payouts/batches/:batch/sepa.xml', guarded(async (req, res) => {
    requireAdmin(req);
    const file = await sepaFile(String(req.params.batch), sellerDetails().name);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.type('application/xml; charset=utf-8').send(file.xml);
  }));
  app.post('/api/manager/payouts/batches/:batch/paid', json, guarded(async (req, res) => {
    requireAdmin(req);
    res.json(await markBatchPaid(String(req.params.batch)));
  }));
  app.post('/api/manager/payouts/:id/failed', json, guarded(async (req, res) => {
    requireAdmin(req);
    res.json(await markPayoutFailed(String(req.params.id), (req.body as { reason?: unknown } | undefined)?.reason));
  }));
  app.post('/api/mobile-money/payout-callback', json, guarded(async (req, res) => {
    res.json(await handlePayoutCallback(req.body));
  }));
  app.get('/api/manager/vat-summary', guarded(async (req, res) => {
    requireAdmin(req);
    res.setHeader('Cache-Control', 'private, no-store');
    const seller = sellerDetails();
    res.json({ ...(await vatSummary()), sellerDetailsComplete: seller.complete });
  }));
}
