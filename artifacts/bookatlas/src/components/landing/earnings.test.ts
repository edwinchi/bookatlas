import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthlyEarnings, PLANS } from './earnings';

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
