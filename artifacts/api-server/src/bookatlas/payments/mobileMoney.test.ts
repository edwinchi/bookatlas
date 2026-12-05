import test from 'node:test';
import assert from 'node:assert/strict';
import type { Book } from '@workspace/bookatlas-catalog/types';
import { createMobileMoneyCheckout, localAmount, mobileMoneyOrderStatus, refundMobileMoneyPayment, setPawaPayClient, handleMobileMoneyCallback } from './mobileMoney.js';
import { purchasedBookIds } from './purchases.js';
import { invoicesOf } from './invoices.js';

const book = { id: 'atlas-ebook-mm000001', title: 'Le Souffle des ancêtres', price: 1.99, hasReaderContent: true } as unknown as Book;
const findBook = async (id: string) => (id === book.id ? book : null);
const who = { id: 'user_mm_1', email: 'awa@example.com', name: 'Awa', role: 'reader' as const };

let page: Record<string, unknown> | null = null;
let deposit: { depositId: string; status: string; amount: string; currency: string; country?: string } | null = null;
const refunds: { refundId: string; depositId: string }[] = [];
setPawaPayClient({
  paymentPage: async (body) => { page = body; return { redirectUrl: 'https://paywith.pawapay.io/?token=x' }; },
  deposit: async () => deposit,
  refund: async (body) => { refunds.push(body); return { status: 'ACCEPTED' }; },
  rate: async (c) => ({ KES: 151.2, XOF: 655.957 } as Record<string, number>)[c]!,
});

test('the euro price in the local currency is rounded up to a whole unit', async () => {
  const rate = async (c: string) => ({ KES: 151.2, XOF: 655.957 } as Record<string, number>)[c]!;
  assert.equal(await localAmount(99, 'KES', rate), '150');
  assert.equal(await localAmount(99, 'XOF', rate), '650');
  assert.equal(await localAmount(500, 'XOF', rate), '3280');
});

test('a Kenyan reader pays by M-Pesa: payment page in KES, the book opens only when pawaPay reports it completed, invoiced without VAT, refunded to the wallet', async () => {
  await assert.rejects(createMobileMoneyCheckout(who, [book.id], 'FR', findBook, 'https://booksatlas.app', true), /country/);
  await assert.rejects(createMobileMoneyCheckout(who, [book.id], 'KE', findBook, 'https://booksatlas.app', false), /14-day/);
  const order = await createMobileMoneyCheckout(who, [book.id], 'KE', findBook, 'https://booksatlas.app', true, 'en');
  assert.equal(order.url, 'https://paywith.pawapay.io/?token=x');
  assert.deepEqual(page!.amountDetails, { amount: '301', currency: 'KES' });
  assert.equal(page!.country, 'KEN');
  assert.equal(page!.depositId, order.id);
  assert.equal(page!.returnUrl, `https://booksatlas.app/?mobilemoney=return&order=${order.id}`);

  // Not paid yet: nothing opens.
  deposit = { depositId: order.id, status: 'PROCESSING', amount: '301', currency: 'KES', country: 'KEN' };
  assert.equal((await mobileMoneyOrderStatus(who, order.id)).pending, true);
  assert.deepEqual(await purchasedBookIds(who.id), []);

  // A completed deposit for a different amount is refused.
  deposit = { ...deposit, status: 'COMPLETED', amount: '30' };
  await assert.rejects(mobileMoneyOrderStatus(who, order.id), /does not match/);
  assert.deepEqual(await purchasedBookIds(who.id), []);

  // pawaPay's callback triggers the check; the API's answer, not the callback, opens the book.
  deposit = { ...deposit, amount: '301.00' };
  assert.deepEqual(await handleMobileMoneyCallback({ depositId: order.id, status: 'COMPLETED' }), { received: true });
  assert.equal((await mobileMoneyOrderStatus(who, order.id)).paid, true);
  assert.deepEqual(await purchasedBookIds(who.id), [book.id]);
  const [invoice] = await invoicesOf(who.id);
  assert.equal(invoice!.payment_intent_id, `pp_${order.id}`);
  assert.equal(invoice!.buyer_country, 'KE');
  assert.equal(invoice!.amount_gross, 199);
  assert.equal(invoice!.amount_vat, 0);

  // Someone else cannot look at the order.
  await assert.rejects(mobileMoneyOrderStatus({ ...who, id: 'user_other' }, order.id), /Unknown order/);

  await refundMobileMoneyPayment(`pp_${order.id}`);
  assert.equal(refunds[0]!.depositId, order.id);
  assert.deepEqual(await purchasedBookIds(who.id), []);
  assert.equal((await invoicesOf(who.id))[0]!.status, 'refunded');
});

test('a callback for an unknown deposit is acknowledged and opens nothing', async () => {
  assert.deepEqual(await handleMobileMoneyCallback({ depositId: '00000000-0000-4000-8000-000000000000' }), { received: true });
});
