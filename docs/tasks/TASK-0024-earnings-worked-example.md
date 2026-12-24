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

## Follow-up (same day): advanced estimator and translation gaps

Owner: "make it more professional and better than lulu, more advanced" and "translate site to dutch and french".

- Estimator: readers outside the EU (no Dutch VAT), optional audiobook (price, share of buyers who add it, book
  length → narration cost from `pricing/narration.ts`), first-year result after narration, the month narration is
  paid back, a 12-month cumulative bar chart (hover/focus, screen-reader table) and four verified promises
  (81% excl. VAT, payment fees paid by us, payout by bank or mobile money after 30 days, no setup or monthly fee).
  `estimate()` in `earnings.ts` with three tests. Competitors are not named.
- Translation: the site was already in nl/fr. Fixed what was left: the speed-check sample passage now has Dutch and
  French versions (`samplePassage(lang)`), the example book address is translated, and the parent-facing texts of
  the Little ones programme (`reading/young/little/nl.ts`) now use formal u (STYLE.md); rhymes sung to the child
  and the children's stories keep je. Authors' titles and descriptions stay in the author's language (STYLE.md).
