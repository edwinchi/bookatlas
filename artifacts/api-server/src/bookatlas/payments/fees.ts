/**
 * What a payment costs BooksAtlas, and what BooksAtlas keeps after it (owner decision 2026-12-05).
 *
 * The author's 81% is calculated on the price excluding VAT and is never reduced by payment fees: BooksAtlas
 * pays the fee out of its 19% commission. To make sure every sale still leaves a profit, paid books cost at
 * least MIN_EBOOK_PRICE and paid audiobook add-ons at least MIN_AUDIO_PRICE (publishing/requirements.ts);
 * fees.test.ts checks that both floors are profitable for every method below.
 *
 * Fees are Stripe's Dutch rates (1.5% + €0.25 for standard EEA cards, 3.25% + €0.25 for cards from outside
 * the EEA, per Stripe's EEA pricing), the €0.29 Stripe actually charged on BooksAtlas's live iDEAL payments
 * (December 2026), and cautious upper estimates for pawaPay and CoinGate. Update the table if a provider
 * changes its prices. A refunded sale loses its fee (Stripe keeps it and charges €0.05 more); refunds are
 * expected to stay rare.
 */

export interface Fee { percent: number; fixedCents: number }

export const PAYMENT_FEES = {
  ideal: { percent: 0, fixedCents: 29 },
  cardEea: { percent: 1.5, fixedCents: 25 },
  cardEeaPremium: { percent: 1.9, fixedCents: 25 },
  cardUk: { percent: 2.5, fixedCents: 25 },
  cardInternational: { percent: 3.25, fixedCents: 25 },
  mobileMoney: { percent: 4, fixedCents: 0 },
  crypto: { percent: 1, fixedCents: 0 },
} as const satisfies Record<string, Fee>;

export type PaymentMethodFee = keyof typeof PAYMENT_FEES;

/**
 * A Wise payout in USD or CAD (2026-12-07), paid by BooksAtlas: a cautious upper estimate of Wise's EUR conversion
 * fee (about 0.45–0.6% plus a fixed €0.40–0.55 at the time of writing). It is why Wise payouts start at €25:
 * fees.test.ts checks that a €25 payout costs less than the commission earned on the sales behind it.
 */
export const WISE_PAYOUT_FEE: Fee = { percent: 0.65, fixedCents: 60 };

/** BooksAtlas's commission on the price excluding VAT. */
export const PLATFORM_SHARE = 0.19;

export const feeCents = (grossCents: number, fee: Fee) => Math.ceil((grossCents * fee.percent) / 100 + fee.fixedCents);

/**
 * What BooksAtlas keeps from one order of `grossCents` (VAT included) taxed at `vatRate`, after the payment fee.
 * The author's share is not touched by the fee.
 */
export function platformMargin(grossCents: number, vatRate: number, method: PaymentMethodFee) {
  const net = grossCents / (1 + vatRate);
  const commission = Math.floor(net * PLATFORM_SHARE);
  const fee = feeCents(grossCents, PAYMENT_FEES[method]);
  return { commissionCents: commission, feeCents: fee, marginCents: commission - fee };
}
