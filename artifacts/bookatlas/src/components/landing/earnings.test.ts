import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, monthlyEarnings, PLANS, saleBreakdown } from './earnings';

test('the author keeps 81% of eBook sales with no monthly fee', () => {
  assert.deepEqual(monthlyEarnings(9.99, 10), { sales: 99.9, commission: 18.98, fee: 0, net: 80.92 });
});

test('there is one plan: Author Pro is not offered', () => {
  assert.deepEqual(Object.keys(PLANS), ['standard']);
});

test('ignores negative and fractional input', () => {
  assert.equal(monthlyEarnings(-5, 3).sales, 0);
  assert.equal(monthlyEarnings(5, 2.7).sales, 10);
});

test('one sale at a VAT-included price: 9% VAT off, then 81% of the rest to the author', () => {
  // €7.99 incl. 9% VAT: VAT €0.66, €7.33 excluding VAT, the author gets €5.94 and the commission is €1.39.
  assert.deepEqual(saleBreakdown(7.99), { price: 7.99, vat: 0.66, commission: 1.39, share: 5.94 });
  const s = saleBreakdown(4.99);
  assert.equal(Math.round((s.vat + s.commission + s.share) * 100), 499);
});

test('rounds the VAT the way invoices do', () => {
  // Server: vat = round(gross × 900 / 10900). €1.99 → 16 cents VAT, 183 net, share round(148.23) = 148.
  assert.deepEqual(saleBreakdown(1.99), { price: 1.99, vat: 0.16, commission: 0.35, share: 1.48 });
});

test('no VAT (readers outside the EU): the share is 81% of the full price', () => {
  assert.equal(saleBreakdown(10, 0).share, 8.1);
  assert.equal(saleBreakdown(-3).share, 0);
});

test('estimate: eBook only, all readers in the EU', () => {
  const e = estimate({ price: 7.99, copies: 40, outsideEu: 0 });
  assert.equal(e.ebookPerSale, 5.94);
  assert.equal(e.month, 237.6);
  assert.equal(e.year, 2851.2);
  assert.equal(e.paybackMonth, null);
  assert.equal(e.cumulative[11], 2851.2);
});

test('estimate: readers outside the EU pay no Dutch VAT, so the share rises', () => {
  assert.equal(estimate({ price: 10, copies: 1, outsideEu: 1 }).ebookPerSale, 8.1);
  assert.ok(estimate({ price: 7.99, copies: 1, outsideEu: 0.5 }).ebookPerSale > 5.94);
});

test('estimate: the audiobook adds sales and pays back its narration', () => {
  const e = estimate({ price: 7.99, copies: 40, outsideEu: 0, audio: { price: 4.99, takeRate: 0.25, words: 60000, narration: 24.99 } });
  // €4.99 incl. VAT → 41 cents VAT, €4.58 net, author share round(370.98) = €3.71; 10 audio sales a month.
  assert.equal(e.audioPerSale, 3.71);
  assert.equal(e.audioSales, 10);
  assert.equal(e.month, 274.7);
  assert.equal(e.paybackMonth, 1);
  assert.equal(e.firstYear, 3271.41);
});
