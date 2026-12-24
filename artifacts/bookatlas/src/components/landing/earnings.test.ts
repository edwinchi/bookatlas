import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthlyEarnings, PLANS, saleBreakdown } from './earnings';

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
