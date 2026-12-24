// eBook earnings for the landing page estimator, from the accepted prices (TASK-0002 P10: R1 and R4).
// The estimator takes the VAT-included shelf price, as authors set it; the author's share is of the price excluding VAT.
import { tk } from '../../i18n/core';

export const PLANS = {
  // Owner decision 2026-11-23: 19% commission, the author keeps 81% (was 33%). Author Pro (91% for €9.99 a month)
  // was advertised but never existed; the owner had the claim removed on 2026-12-07.
  standard: { label: tk('Standard'), commission: 0.19, monthlyFee: 0 },
} as const;

/** The author's share of every eBook and audiobook sale, excluding VAT (the server applies the same rate). */
export const AUTHOR_SHARE = 1 - PLANS.standard.commission;

export type PlanId = keyof typeof PLANS;

export interface Earnings {
  sales: number;
  commission: number;
  fee: number;
  net: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** Dutch VAT on e-books; it applies to buyers in every EU country below the EU cross-border threshold. */
export const EBOOK_VAT_PERCENT = 9;

export interface SaleBreakdown {
  /** What the reader pays, VAT included. */
  price: number;
  vat: number;
  commission: number;
  /** The author's share: 81% of the price excluding VAT. Payment fees come out of the commission, not this. */
  share: number;
}

/**
 * One sale at a VAT-included price, rounded the way the server rounds invoices and author shares
 * (payments/vat.ts and payments/authorSales.ts), so the example matches what the dashboard later shows.
 */
export function saleBreakdown(price: number, vatPercent: number = EBOOK_VAT_PERCENT): SaleBreakdown {
  const grossCents = Math.round(Math.max(0, price) * 100);
  const rate = Math.max(0, vatPercent);
  const netCents = grossCents - Math.round((grossCents * rate) / (100 + rate));
  const shareCents = Math.round(netCents * AUTHOR_SHARE);
  return { price: grossCents / 100, vat: (grossCents - netCents) / 100, commission: (netCents - shareCents) / 100, share: shareCents / 100 };
}

/** Prices here exclude VAT; for a VAT-included shelf price use saleBreakdown. */
export function monthlyEarnings(price: number, copies: number, plan: PlanId = 'standard'): Earnings {
  const { commission, monthlyFee } = PLANS[plan];
  const sales = cents(Math.max(0, price) * Math.max(0, Math.floor(copies)));
  const cut = cents(sales * commission);
  return { sales, commission: cut, fee: monthlyFee, net: cents(sales - cut - monthlyFee) };
}

export interface EstimateInput {
  /** eBook shelf price, VAT included. */
  price: number;
  copies: number;
  /** Share of readers outside the EU (0–1): no Dutch VAT is charged to them, so the author's share is higher. */
  outsideEu: number;
  audio?: { price: number; /** Share of eBook buyers who also buy the audiobook (0–1). */ takeRate: number; words: number; narration: number };
}

export interface Estimate {
  ebookPerSale: number;
  audioPerSale: number;
  audioSales: number;
  month: number;
  year: number;
  narration: number;
  /** Earnings in the first year after paying the narration once. */
  firstYear: number;
  /** The month (1-based) in which audiobook earnings have covered the narration; null without audio or sales. */
  paybackMonth: number | null;
  /** Earnings so far at the end of each of the first 12 months, before the narration cost. */
  cumulative: number[];
}

const blended = (price: number, outsideEu: number) => {
  const o = Math.min(1, Math.max(0, outsideEu));
  return saleBreakdown(price).share * (1 - o) + saleBreakdown(price, 0).share * o;
};

/** A first-year estimate for one book: eBook sales, an optional audiobook add-on and its one-off narration. */
export function estimate({ price, copies, outsideEu, audio }: EstimateInput): Estimate {
  const n = Math.max(0, Math.floor(copies));
  const ebookPerSale = cents(blended(price, outsideEu));
  const audioSales = audio ? Math.round(n * Math.min(1, Math.max(0, audio.takeRate))) : 0;
  const audioPerSale = audio ? cents(blended(audio.price, outsideEu)) : 0;
  const audioMonth = cents(audioSales * audioPerSale);
  const month = cents(n * ebookPerSale + audioMonth);
  const narration = audio ? Math.max(0, audio.narration) : 0;
  const year = cents(month * 12);
  return {
    ebookPerSale, audioPerSale, audioSales, month, year, narration,
    firstYear: cents(year - narration),
    paybackMonth: audio && audioMonth > 0 ? Math.max(1, Math.ceil(narration / audioMonth)) : null,
    cumulative: Array.from({ length: 12 }, (_, i) => cents(month * (i + 1))),
  };
}
