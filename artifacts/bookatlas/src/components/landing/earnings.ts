// eBook earnings for the landing page estimator, from the accepted prices (TASK-0002 P10: R1 and R4).
// Amounts are before VAT and payment-provider fees.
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

export function monthlyEarnings(price: number, copies: number, plan: PlanId = 'standard'): Earnings {
  const { commission, monthlyFee } = PLANS[plan];
  const sales = cents(Math.max(0, price) * Math.max(0, Math.floor(copies)));
  const cut = cents(sales * commission);
  return { sales, commission: cut, fee: monthlyFee, net: cents(sales - cut - monthlyFee) };
}
