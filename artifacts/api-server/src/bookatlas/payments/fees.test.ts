import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN_AUDIO_PRICE, MIN_EBOOK_PRICE, validateIntake } from '@workspace/bookatlas-catalog/publishing';
import { PAYMENT_FEES, platformMargin, type PaymentMethodFee } from './fees.js';

const methods = Object.keys(PAYMENT_FEES) as PaymentMethodFee[];
const cents = (euros: number) => Math.round(euros * 100);

test('at €0.99 BooksAtlas loses money on an iDEAL or card sale (why the floor exists)', () => {
  assert.deepEqual(platformMargin(99, 0.09, 'ideal'), { commissionCents: 17, feeCents: 29, marginCents: -12 });
  assert.ok(platformMargin(99, 0.09, 'cardEea').marginCents < 0);
});

test('the cheapest paid eBook leaves BooksAtlas a profit with every payment method, in and outside the EU', () => {
  // 9% Dutch eBook VAT for EU buyers (under the €10,000 threshold), 0% outside the EU; a buyer with an EU address
  // can still pay with a card from outside the EEA, so every method is tried with both rates.
  for (const vat of [0.09, 0]) {
    for (const method of methods) {
      const m = platformMargin(cents(MIN_EBOOK_PRICE), vat, method);
      assert.ok(m.marginCents > 0, `€${MIN_EBOOK_PRICE} at ${vat * 100}% VAT by ${method}: ${JSON.stringify(m)}`);
    }
  }
  assert.deepEqual(platformMargin(199, 0.09, 'ideal'), { commissionCents: 34, feeCents: 29, marginCents: 5 });
});

test('the cheapest paid audiobook add-on (21% VAT in the EU) leaves a profit with every payment method', () => {
  for (const vat of [0.21, 0]) {
    for (const method of methods) {
      const m = platformMargin(cents(MIN_AUDIO_PRICE), vat, method);
      assert.ok(m.marginCents > 0, `€${MIN_AUDIO_PRICE} at ${vat * 100}% VAT by ${method}: ${JSON.stringify(m)}`);
    }
  }
});

test('the upload form accepts free books and prices from the floor, and refuses prices in between', () => {
  const priceError = (price: number) => validateIntake({ price }).price;
  assert.equal(priceError(0), undefined);
  assert.equal(priceError(MIN_EBOOK_PRICE), undefined);
  assert.equal(priceError(4.99), undefined);
  assert.equal(priceError(0.99), 'Enter 0 for a free book, or a price from €1.99 to €500.');
  assert.equal(priceError(1.98), 'Enter 0 for a free book, or a price from €1.99 to €500.');
});

test('a Wise payout costs less than the commission behind it from €25, even if every sale was a €1.99 book on a card from outside Europe', async () => {
  const { WISE_PAYOUT_FEE, feeCents, platformMargin } = await import('./fees.js');
  const { MIN_WISE_PAYOUT_CENTS } = await import('@workspace/bookatlas-catalog/payouts');
  const { MIN_PAYOUT_CENTS } = await import('./payouts.js');
  // The worst case: €1.99 sales to buyers outside the EU (no VAT), each paid by an international card.
  const perSale = { share: Math.floor(199 * 0.81), margin: platformMargin(199, 0, 'cardInternational').marginCents };
  const profit = (minimumCents: number) => {
    const sales = Math.ceil(minimumCents / perSale.share);
    return sales * perSale.margin - feeCents(sales * perSale.share, WISE_PAYOUT_FEE);
  };
  assert.ok(profit(MIN_WISE_PAYOUT_CENTS) > 0, `€25 Wise payout: ${profit(MIN_WISE_PAYOUT_CENTS)} cents left`);
  assert.ok(profit(MIN_PAYOUT_CENTS) < 0, 'at the €10 bank minimum a Wise payout could cost more than it earned');
});
