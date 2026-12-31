import test from 'node:test';
import assert from 'node:assert/strict';
import type { Book } from '@workspace/bookatlas-catalog/types';
import { matchesQuery } from '@workspace/bookatlas-catalog/query';
import { createSubmission, saveSubmission } from '../ebookPrep/submissions.js';
import { readerAccess, setMemberAccess } from '../ebookPrep/service.js';
import { accessOf, resetPlusMemory } from '../innerAtlas/plus.js';
import { audioAccess, forgetAudioAccess } from '../narration/edition.js';
import { confirmCheckout, handleWebhook, setStripeClient, validateCart, type StripeClient } from '../payments/checkout.js';
import { setAccountLookup } from '../payments/subscriptions.js';
import { memoryInvoices } from '../payments/invoices.js';
import {
  UNLIMITED_DAYS, UNLIMITED_PRICE_CENTS, UNLIMITED_PRODUCT, createUnlimitedCheckout, eraseMembership, exportMembership, isMember, markOwnTitles,
  memberMayOpen, membershipFrom, membershipOf, resetMemberships, setMembershipCatalog, openInvoiceUrl, setGiftDays, setUnlimitedCancelled, withdrawUnlimited, withdrawalRefund, type MembershipRow,
} from './unlimited.js';

const DAY = 86_400_000;
const OWNER = 'owner@booksatlas.test';
const reader = { id: 'user_member_reader', email: 'member@example.com', name: 'Member', role: 'reader' as const };
const other = { ...reader, id: 'user_other_reader', email: 'other@example.com' };
const admin = { ...reader, id: 'user_admin', role: 'admin' as const };
const row = (over: Partial<MembershipRow> = {}): MembershipRow => ({ user_id: reader.id, stripe_customer_id: null, stripe_subscription_id: null, status: 'none', current_period_end: null, cancel_at_period_end: false, started_at: '', updated_at: '', ...over });
const book = (n: string, over: Partial<Book> = {}) => ({ id: `atlas-ebook-${n.repeat(8)}`, title: `Book ${n}`, author: 'A', price: 11.11, format: 'bundle', hasReaderContent: true, genres: [], coverImage: '', ...over }) as Book;

const own = book('a', { isBookatlasPlus: true, audioPrice: 5 });
const theirs = book('b', { audioPrice: 5 });
const classic = book('c', { price: 0, audioPrice: 3.69, genres: ['Free Classics'] });
const theirFree = book('d', { price: 0, audioPrice: 4 });
const shop = new Map([own, theirs, classic, theirFree].map((b) => [b.id, b]));

/** A Stripe account in memory: subscriptions by id, and what was asked of it. */
function fakeStripe() {
  const subs = new Map<string, Record<string, unknown>>();
  const asked: { params?: Record<string, unknown>; stopped: string[]; paidFor: string; event?: unknown; refund?: Record<string, unknown>; refundFails?: boolean; invoiceStatus?: string } = { stopped: [], paidFor: 'sub_first0001' };
  const add = (id: string, over: Record<string, unknown> = {}) => subs.set(id, {
    id, status: 'active', customer: 'cus_member0001', cancel_at_period_end: false, metadata: { app: 'bookatlas', kind: 'unlimited', userId: reader.id },
    items: { data: [{ current_period_end: Math.floor((Date.now() + UNLIMITED_DAYS * DAY) / 1000) }] },
    latest_invoice: { id: `in_${id.slice(4)}`, status: 'paid', amount_paid: 999, currency: 'eur', customer_email: reader.email, customer_name: 'Member', customer_address: { country: 'NL' } }, ...over,
  });
  add('sub_first0001');
  setStripeClient({
    checkout: { sessions: {
      create: async (p: Record<string, unknown>) => { asked.params = p; return { url: 'https://checkout.stripe.test/s', id: 'cs_test_x' }; },
      retrieve: async () => ({ id: 'cs_test_unlimited1', client_reference_id: reader.id, payment_status: 'paid', status: 'complete', subscription: asked.paidFor, metadata: { app: 'bookatlas', kind: 'unlimited', withdrawalWaiverAt: '2026-12-31T10:00:00Z' } }),
    } },
    subscriptions: {
      retrieve: async (id: string) => subs.get(id),
      update: async (id: string, p: Record<string, unknown>) => { subs.set(id, { ...subs.get(id), ...p }); return subs.get(id); },
      cancel: async (id: string) => { asked.stopped.push(id); subs.set(id, { ...subs.get(id), status: 'canceled' }); return subs.get(id); },
    },
    invoices: { retrieve: async (id: string) => ({ id, status: asked.invoiceStatus ?? 'paid', amount_paid: 999, hosted_invoice_url: 'https://invoice.stripe.test/i', payments: { data: [{ payment: { payment_intent: 'pi_member0001' } }] } }) },
    refunds: { create: async (p: Record<string, unknown>) => { asked.refund = p; if (asked.refundFails) throw new Error('card closed'); return { status: 'succeeded' }; } },
    webhooks: { constructEvent: () => asked.event },
  } as unknown as StripeClient);
  return { subs, asked, add };
}

async function withShop(run: (stripe: ReturnType<typeof fakeStripe>) => Promise<void>) {
  const before = { owner: process.env.BOOKATLAS_OWNER_EMAIL, secret: process.env.STRIPE_WEBHOOK_SECRET };
  process.env.BOOKATLAS_OWNER_EMAIL = OWNER; process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
  resetMemberships(); resetPlusMemory(); forgetAudioAccess();
  setMembershipCatalog(async (id) => shop.get(id)); setMemberAccess(memberMayOpen);
  try { await run(fakeStripe()); } finally {
    setStripeClient(null); setMemberAccess(null); setMembershipCatalog(null); resetMemberships(); resetPlusMemory(); forgetAudioAccess();
    for (const [k, v] of [['BOOKATLAS_OWNER_EMAIL', before.owner], ['STRIPE_WEBHOOK_SECRET', before.secret]] as const) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}
const submissionFor = async (bookId: string, email: string) => {
  const s = await createSubmission(`user_of_${email}`, email, { title: 'x' } as never, undefined);
  return saveSubmission(s, { status: 'published', book_id: bookId } as never);
};

test('the membership: €9.99 for 28 days, a day of grace, administrators always', () => {
  assert.deepEqual([UNLIMITED_PRICE_CENTS, UNLIMITED_DAYS], [999, 28]);
  assert.equal(membershipFrom(null, true).state, 'admin');
  assert.equal(membershipFrom(null, false).state, 'none');
  const now = Date.parse('2027-01-10T12:00:00Z');
  const paid = row({ status: 'active', stripe_subscription_id: 'sub_first0001', current_period_end: new Date(now).toISOString() });
  assert.equal(membershipFrom(paid, false, now - DAY).state, 'active');
  assert.equal(membershipFrom(paid, false, now + DAY / 2).state, 'active');
  assert.equal(membershipFrom(paid, false, now + DAY + 1).state, 'none');
  assert.equal(membershipFrom({ ...paid, status: 'canceled' }, false, now - DAY).state, 'none');
  assert.deepEqual([membershipFrom({ ...paid, status: 'past_due' }, false, now).state, membershipFrom({ ...paid, status: 'past_due' }, false, now).paymentProblem], ['active', true]);
  // A subscription without a paid period never opens anything.
  assert.equal(membershipFrom({ ...paid, current_period_end: null }, false, now).state, 'none');
});

test('subscribing: consent, €9.99 every 28 days in Stripe, access and one 21% invoice, cancel and keep, delete', () => withShop(async ({ asked }) => {
  assert.equal((await membershipOf(reader)).state, 'none');
  await assert.rejects(createUnlimitedCheckout(reader, 'https://booksatlas.app', undefined), /may start immediately/);
  assert.equal((await createUnlimitedCheckout(reader, 'https://booksatlas.app', true, 'nl')).url, 'https://checkout.stripe.test/s');
  const item = (asked.params!.line_items as { price_data: Record<string, unknown> }[])[0]!.price_data;
  assert.deepEqual([asked.params!.mode, item.unit_amount, item.recurring, item.tax_behavior], ['subscription', 999, { interval: 'day', interval_count: 28 }, 'inclusive']);
  // Opening the payment page is not paying.
  assert.equal(await isMember(reader), false);

  await confirmCheckout(reader, 'cs_test_unlimited1');
  await confirmCheckout(reader, 'cs_test_unlimited1');
  assert.equal((await membershipOf(reader)).state, 'active');
  assert.equal(await isMember(reader), true, 'a new member does not wait for the short memory');
  const invoices = memoryInvoices().filter((i) => i.checkout_session_id === 'in_first0001');
  assert.deepEqual([invoices.length, invoices[0]!.vat_rate_bp, invoices[0]!.amount_gross, invoices[0]!.lines[0]!.bookId], [1, 2100, 999, UNLIMITED_PRODUCT]);
  await assert.rejects(createUnlimitedCheckout(reader, 'https://booksatlas.app', true), /already have/);

  assert.equal((await setUnlimitedCancelled(reader, true)).cancelAtPeriodEnd, true);
  assert.equal(await isMember(reader), true, 'the paid 28 days are kept');
  assert.equal((await setUnlimitedCancelled(reader, false)).cancelAtPeriodEnd, false);
  await assert.rejects(setUnlimitedCancelled(other, true), /no subscription/);
  assert.equal((await exportMembership(reader.id))!.status, 'active');
  await eraseMembership(reader.id);
  assert.deepEqual(asked.stopped, ['sub_first0001']);
  assert.equal(await isMember(reader), false);
}));

test('a member opens BooksAtlas books and audiobooks, never another author’s paid ones', () => withShop(async () => {
  await submissionFor(own.id, OWNER); await submissionFor(theirs.id, 'author@example.com'); await submissionFor(theirFree.id, 'author@example.com');
  const reads = (b: Book, who: typeof reader | undefined) => readerAccess(b.id, who, b.price);
  const hears = (b: Book, who: typeof reader | undefined) => audioAccess(b.id, b, who);
  assert.deepEqual([await reads(own, reader), await hears(own, reader), await hears(classic, reader)], ['preview', 'preview', 'preview']);
  // Free books need an account, not a membership.
  assert.deepEqual([await reads(classic, undefined), await reads(classic, reader)], ['preview', 'full']);

  await confirmCheckout(reader, 'cs_test_unlimited1'); forgetAudioAccess();
  assert.deepEqual([await reads(own, reader), await hears(own, reader), await hears(classic, reader)], ['full', 'full', 'full']);
  assert.deepEqual([await reads(theirs, reader), await hears(theirs, reader), await hears(theirFree, reader)], ['preview', 'preview', 'preview']);
  assert.deepEqual([await reads(own, other), await hears(own, other), await reads(own, undefined)], ['preview', 'preview', 'preview']);
  // A member can still buy a book and its audiobook to keep.
  assert.equal((await validateCart(reader, [own.id, `${own.id}.audio`], async (id) => (id.endsWith('.audio') ? { ...own, id, price: 5 } : shop.get(id)), true)).books.length, 2);
  // Inner Atlas is part of it, and its trial does not start.
  const inner = await accessOf(reader);
  assert.deepEqual([inner.state, inner.unlimited], ['active', true]);

  await eraseMembership(reader.id); forgetAudioAccess();
  assert.deepEqual([await reads(own, reader), await hears(own, reader)], ['preview', 'preview'], 'closed again without a membership');
}));

test('Stripe events: a renewal is invoiced, an ended subscription closes access, late events change nothing', () => withShop(async ({ asked, subs, add }) => {
  const send = async (type: string, object: unknown) => { asked.event = { type, data: { object } }; await handleWebhook(Buffer.from('{}'), 'sig'); };
  await confirmCheckout(reader, 'cs_test_unlimited1');
  const renewal = { ...(subs.get('sub_first0001')!.latest_invoice as object), id: 'in_renewal001', parent: { subscription_details: { subscription: 'sub_first0001' } } };
  await send('invoice.paid', renewal); await send('invoice.paid', renewal);
  assert.equal(memoryInvoices().filter((i) => i.checkout_session_id === 'in_renewal001').length, 1);
  await send('invoice.paid', { ...renewal, id: 'in_othersite1', parent: { subscription_details: { subscription: 'sub_othersite1' } } });
  assert.equal(memoryInvoices().some((i) => i.checkout_session_id === 'in_othersite1'), false);

  // An old "canceled" copy arriving late: Stripe says the subscription is active, so access stays.
  await send('customer.subscription.updated', { ...subs.get('sub_first0001'), status: 'canceled' });
  assert.equal((await membershipOf(reader)).state, 'active');

  // Paid twice from two open payment pages: the second subscription is stopped, the first keeps running.
  add('sub_second0002'); asked.paidFor = 'sub_second0002';
  await confirmCheckout(reader, 'cs_test_unlimited1'); await confirmCheckout(reader, 'cs_test_unlimited1');
  assert.deepEqual(asked.stopped, ['sub_second0002']);
  await send('customer.subscription.deleted', subs.get('sub_second0002'));
  assert.equal((await membershipOf(reader)).state, 'active');

  subs.set('sub_first0001', { ...subs.get('sub_first0001'), status: 'canceled' });
  await send('customer.subscription.deleted', subs.get('sub_first0001'));
  assert.equal((await membershipOf(reader)).state, 'none');
  assert.equal(await isMember(reader), false);
}));

test('withdrawing within 14 days: it stops at once, the unused days go back, and a failed refund does not undo it', () => withShop(async ({ asked, subs }) => {
  const start = '2027-01-01T12:00:00Z', at = (days: number) => Date.parse(start) + days * DAY;
  assert.deepEqual([withdrawalRefund(999, start, at(0.1)), withdrawalRefund(999, start, at(7)), withdrawalRefund(999, start, at(40))], [963, 749, 0]);
  await assert.rejects(withdrawUnlimited(reader), /14 days/);
  await confirmCheckout(reader, 'cs_test_unlimited1');
  assert.ok((await membershipOf(reader)).withdrawUntil);
  assert.equal(memoryInvoices().find((i) => i.checkout_session_id === 'in_first0001')!.withdrawal_waiver_at, null, 'a subscription keeps the right of withdrawal');
  assert.equal((await withdrawUnlimited(reader)).refundCents, 963);
  assert.deepEqual([asked.stopped, asked.refund!.amount, asked.refund!.payment_intent], [['sub_first0001'], 963, 'pi_member0001']);
  assert.equal((await membershipOf(reader)).state, 'none');
  await assert.rejects(withdrawUnlimited(reader), /14 days/);
  // Subscribing again is a new contract; now the refund fails.
  subs.set('sub_first0001', { ...subs.get('sub_first0001'), status: 'active' }); asked.refundFails = true;
  await confirmCheckout(reader, 'cs_test_unlimited1');
  assert.equal((await withdrawUnlimited(reader)).refundCents, 963);
  assert.equal((await membershipOf(reader)).state, 'none');
}));

test('a deleted account is never charged, and an already ended subscription does not block deleting', () => withShop(async ({ asked, subs }) => {
  setAccountLookup(async () => false);
  try { await confirmCheckout(reader, 'cs_test_unlimited1').catch(() => undefined); } finally { setAccountLookup(null); }
  assert.deepEqual(asked.stopped, ['sub_first0001']);
  assert.equal(await exportMembership(reader.id), null);

  subs.set('sub_first0001', { ...subs.get('sub_first0001'), status: 'active' });
  await confirmCheckout(reader, 'cs_test_unlimited1');
  setStripeClient({ subscriptions: { cancel: async () => { throw new Error('No such subscription'); }, retrieve: async () => ({ status: 'canceled' }) } } as unknown as StripeClient);
  await eraseMembership(reader.id);
  assert.equal(await exportMembership(reader.id), null);
}));

test('a failed renewal can be paid, and free days open everything without blocking a subscription', () => withShop(async ({ asked, subs }) => {
  setGiftDays(async (id) => (id === reader.id ? new Date(Date.now() + 5 * DAY).toISOString() : null));
  try {
    const gift = await membershipOf(reader);
    assert.deepEqual([gift.state, gift.gift, await isMember(reader), await isMember(other)], ['active', true, true, false]);
    assert.ok((await createUnlimitedCheckout(reader, 'https://booksatlas.app', true)).url);
    await confirmCheckout(reader, 'cs_test_unlimited1');
    assert.equal((await membershipOf(reader)).gift, undefined);
    assert.equal(await openInvoiceUrl(reader.id), null);
    subs.set('sub_first0001', { ...subs.get('sub_first0001'), status: 'past_due' }); asked.invoiceStatus = 'open';
    await setUnlimitedCancelled(reader, false);
    assert.equal(await openInvoiceUrl(reader.id), 'https://invoice.stripe.test/i');
  } finally { setGiftDays(null); }
}));

test('own books already on sale are marked Plus once; other authors, free and unmarked books are left alone', () => withShop(async () => {
  const mine = book('1'), author = book('2'), unmarked = book('3', { isBookatlasPlus: false }), free = book('4', { price: 0 });
  for (const b of [mine, unmarked, free]) await submissionFor(b.id, OWNER.toUpperCase());
  await submissionFor(author.id, 'author@example.com');
  assert.deepEqual((await markOwnTitles([mine, author, unmarked, free, own])).map((b) => [b.id, b.isBookatlasPlus]), [[mine.id, true]]);
  delete process.env.BOOKATLAS_OWNER_EMAIL;
  assert.deepEqual(await markOwnTitles([mine]), []);
}));

test('the Plus tab shows readable books that are marked Plus or free', () => {
  const plus = (b: Book) => matchesQuery(b, { plusOnly: true }, '');
  assert.deepEqual([plus(own), plus(classic), plus(theirs), plus({ ...own, hasReaderContent: false })], [true, true, false, false]);
  // Another author's free book with a paid audiobook would promise too much; without one it is simply free.
  assert.deepEqual([plus(theirFree), plus({ ...theirFree, audioPrice: undefined, format: 'ebook' })], [false, true]);
});
