import test from 'node:test';
import assert from 'node:assert/strict';
import { PLUS_PRICE_CENTS, PLUS_PRODUCT, TRIAL_DAYS, accessFrom, accessOf, createPlusCheckout, erasePlus, hasAccess, resetPlusMemory, setPlusCancelled, type PlusRow } from './plus.js';
import { confirmCheckout, setStripeClient, type StripeClient } from '../payments/checkout.js';
import { memoryInvoices } from '../payments/invoices.js';

const DAY = 86_400_000;
const reader = { id: 'user_plus_reader', email: 'reader@example.com', name: 'Reader', role: 'reader' as const };
const admin = { ...reader, id: 'user_admin', role: 'admin' as const };
const row = (over: Partial<PlusRow> = {}): PlusRow => ({ user_id: reader.id, trial_started_at: new Date(0).toISOString(), stripe_customer_id: null, stripe_subscription_id: null, status: 'none', current_period_end: null, cancel_at_period_end: false, updated_at: '', ...over });

test('the administrator always has access; readers have 13 days, then need the subscription', () => {
  assert.equal(TRIAL_DAYS, 13);
  assert.equal(PLUS_PRICE_CENTS, 499);
  assert.equal(accessFrom(undefined, true).state, 'admin');
  const start = Date.parse('2026-12-25T10:00:00Z');
  const r = row({ trial_started_at: new Date(start).toISOString() });
  assert.deepEqual([accessFrom(r, false, start).state, accessFrom(r, false, start).daysLeft], ['trial', 13]);
  assert.equal(accessFrom(r, false, start + 12.5 * DAY).daysLeft, 1);
  const after = accessFrom(r, false, start + 13 * DAY + 1);
  assert.equal(after.state, 'expired');
  assert.equal(hasAccess(after), false);
  // A paying subscription opens it again; a cancelled one closes it after the paid month.
  const paying = row({ ...r, status: 'active', stripe_subscription_id: 'sub_test123456', current_period_end: new Date(start + 40 * DAY).toISOString() });
  assert.equal(accessFrom(paying, false, start + 20 * DAY).state, 'active');
  assert.equal(accessFrom({ ...paying, status: 'canceled' }, false, start + 20 * DAY).state, 'expired');
  // Before the migration has run nobody is locked out.
  assert.equal(accessFrom(undefined, false).state, 'trial');
});

test('subscribing: consent required, a monthly €4.99 Stripe subscription, access and a 21% invoice once paid, cancel and delete', async () => {
  resetPlusMemory();
  let params: Record<string, unknown> = {};
  let sub = { id: 'sub_test123456', status: 'active', customer: 'cus_test123456', cancel_at_period_end: false, metadata: { app: 'bookatlas' },
    items: { data: [{ current_period_end: Math.floor(Date.now() / 1000) + 30 * 86_400 }] },
    latest_invoice: { id: 'in_test123456', status: 'paid', amount_paid: 499, currency: 'eur', customer_email: reader.email, customer_name: 'Reader', customer_address: { country: 'NL' } } };
  let cancelled = false;
  setStripeClient({
    checkout: { sessions: {
      create: async (p: Record<string, unknown>) => { params = p; return { url: 'https://checkout.stripe.test/s', id: 'cs_test_plus' }; },
      retrieve: async () => ({ id: 'cs_test_plusplusplus', client_reference_id: reader.id, payment_status: 'paid', status: 'complete', subscription: sub.id, metadata: { app: 'bookatlas', kind: 'plus', withdrawalWaiverAt: '2026-12-25T10:00:00Z' } }),
    } },
    subscriptions: {
      retrieve: async () => sub,
      update: async (_id: string, p: { cancel_at_period_end: boolean }) => (sub = { ...sub, cancel_at_period_end: p.cancel_at_period_end }),
      cancel: async () => { cancelled = true; return { ...sub, status: 'canceled' }; },
    },
    webhooks: { constructEvent: () => { throw new Error('unused'); } },
  } as unknown as StripeClient);
  try {
    assert.equal((await accessOf(admin)).state, 'admin');
    assert.equal((await accessOf(reader)).state, 'trial');
    await assert.rejects(createPlusCheckout(reader, 'https://booksatlas.app', false), /right of withdrawal/);
    const { url } = await createPlusCheckout(reader, 'https://booksatlas.app', true, 'nl');
    assert.equal(url, 'https://checkout.stripe.test/s');
    assert.equal(params.mode, 'subscription');
    const item = (params.line_items as { price_data: { unit_amount: number; recurring: { interval: string }; tax_behavior: string } }[])[0]!.price_data;
    assert.deepEqual([item.unit_amount, item.recurring.interval, item.tax_behavior], [499, 'month', 'inclusive']);
    assert.equal((params.metadata as { kind: string }).kind, 'plus');

    await confirmCheckout(reader, 'cs_test_plusplusplus');
    const access = await accessOf(reader);
    assert.equal(access.state, 'active');
    const invoice = memoryInvoices().find((i) => i.checkout_session_id === 'in_test123456')!;
    assert.equal(invoice.vat_rate_bp, 2100);
    assert.equal(invoice.lines[0]!.bookId, PLUS_PRODUCT);
    assert.equal(invoice.amount_gross, 499);
    // Confirming twice never issues a second invoice.
    await confirmCheckout(reader, 'cs_test_plusplusplus');
    assert.equal(memoryInvoices().filter((i) => i.checkout_session_id === 'in_test123456').length, 1);
    await assert.rejects(createPlusCheckout(reader, 'https://booksatlas.app', true), /already have/);

    assert.equal((await setPlusCancelled(reader, true)).cancelAtPeriodEnd, true);
    await erasePlus(reader.id);
    assert.equal(cancelled, true);
  } finally {
    setStripeClient(null);
    resetPlusMemory();
  }
});
