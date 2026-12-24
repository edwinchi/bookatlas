# TASK-0024: Earnings estimator with one sale worked out

Date: 2026-12-24. Requested by the owner after the comparison with print platforms ("yes please" to the earnings calculator).

## Problem

The front-page estimator (`components/landing/EarningsEstimator.tsx`) multiplied the shelf price by 81%. Shelf prices
include VAT and the author's share is 81% of the price excluding VAT (`payments/authorSales.ts`), so it overstated
earnings by about 9% (€7.99 × 40 showed €258.88 a month; the real figure is €237.60).

## Change

- `earnings.ts`: `saleBreakdown(price, vatPercent = 9)` splits one VAT-included sale into VAT, commission and the
  author's share, rounded the way the server rounds invoices (VAT rounded, share rounded per sale).
- The estimator takes the VAT-included price, shows the monthly and yearly amount (share per sale × copies), and lists
  one sale: reader pays, VAT, our 19% commission, payment fees (paid by us), you get.
- nl/fr texts in `locales/{nl,fr}/store.json`; three new unit tests.

Level 1: display only, no schema, payment or payout change. The pricing page already used `excludingVat` and is unchanged.
