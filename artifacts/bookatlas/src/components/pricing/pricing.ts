// The pricing calculator's arithmetic (owner request 2026-11-23): what an author earns on BooksAtlas, and the
// published headline rates of other platforms for the same eBook. Amounts are in euros; the store price includes
// VAT and every share is taken of the price excluding VAT, as the platforms do.
import { narrationPriceCents } from './narration';
import { AUTHOR_SHARE, PLANS } from '../landing/earnings';
import { formatNumber, formatPrice, t, tk } from '../../i18n/core';

export { narrationPriceCents };

/** When the other platforms' rates below were last checked against their own pages. */
export const RATES_CHECKED = '23 November 2026';
/** The same day as a date, so it can be written in the reader's language. */
export const RATES_CHECKED_ON = new Date(2026, 10, 23);

const cents = (n: number) => Math.round(n * 100) / 100;
/** "81%" in English, "81 %" in French. */
const pct = (share: number) => formatNumber(Math.round(share * 100) / 100, { style: 'percent' });
export const excludingVat = (price: number, vatPercent: number) => Math.max(0, price) / (1 + Math.max(0, vatPercent) / 100);

export interface PlatformRow {
  id: string;
  name: string;
  /** The author's earnings per copy, in euros. */
  perSale: number;
  /** The share applied, for display ("81%"), in the current language. */
  rate: string;
  /** In the current language (call this while rendering). */
  note: string;
  source?: string;
  ours?: boolean;
}

/**
 * What one eBook sale earns on each platform at this price. `fileMb` is the EPUB size (Amazon deducts a delivery
 * fee per megabyte under its 70% option).
 */
export function ebookComparison(price: number, vatPercent: number, fileMb = 2): PlatformRow[] {
  const net = excludingVat(price, vatPercent);
  // Amazon KDP (euro marketplaces): 70% between €2.69 and €9.99, after a delivery fee per MB; 35% otherwise.
  const kdp70 = price >= 2.69 && price <= 9.99;
  const kdp = kdp70 ? 0.7 * Math.max(0, net - 0.12 * Math.max(0, fileMb)) : 0.35 * net;
  // Kobo Writing Life: 70% from 2.99, 45% below.
  const kobo = price >= 2.99 ? 0.7 : 0.45;
  // Smashwords store (Draft2Digital): 75% from 2.99, 40% below. Through D2D to other stores: the store's 70% less 10% of list.
  const smash = price >= 2.99 ? 0.75 : 0.4;
  const rows: PlatformRow[] = [
    { id: 'booksatlas', name: 'BooksAtlas', perSale: cents(net * AUTHOR_SHARE), rate: pct(AUTHOR_SHARE), note: t('No setup fee, no delivery fee; payment fees are paid by BooksAtlas. Free, or from €1.99. Sold worldwide, including every country in Africa.'), ours: true },
    { id: 'booksatlas-pro', name: 'BooksAtlas Author Pro', perSale: cents(net * (1 - PLANS.pro.commission)), rate: pct(1 - PLANS.pro.commission), note: t('{fee} a month; pays more from a handful of sales a month.', { fee: formatNumber(PLANS.pro.monthlyFee, { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 }) }), ours: true },
    { id: 'lulu', name: 'Lulu Bookstore', perSale: cents(net * 0.9), rate: pct(0.9), note: t("Lulu's headline eBook share on its own bookstore; through retailers it pays from what the retailer pays it."), source: 'https://www.lulu.com/sell/sell-on-lulu' },
    { id: 'smashwords', name: 'Smashwords store (Draft2Digital)', perSale: cents(net * smash), rate: pct(smash), note: t('From 2026: 75% at 2.99 and up, 40% below.'), source: 'https://draft2digital.com/blog/royalty-rates/' },
    { id: 'apple', name: 'Apple Books', perSale: cents(net * 0.7), rate: pct(0.7), note: t('Headline rate for direct authors.'), source: 'https://authors.apple.com' },
    { id: 'google', name: 'Google Play Books', perSale: cents(net * 0.7), rate: pct(0.7), note: t('70% in 60+ countries; 52% elsewhere.'), source: 'https://support.google.com/books/partner/answer/9331459' },
    { id: 'kobo', name: 'Kobo Writing Life', perSale: cents(net * kobo), rate: pct(kobo), note: t('70% from 2.99, 45% below; no delivery fee.'), source: 'https://kobowritinglife.zendesk.com/hc/en-us/articles/360058976032' },
    { id: 'kdp', name: 'Amazon KDP', perSale: cents(kdp), rate: pct(kdp70 ? 0.7 : 0.35), note: kdp70
      ? t('70% between {min} and {max}, after a delivery fee of about {fee} per MB ({size} MB file).', { min: formatPrice(2.69), max: formatPrice(9.99), fee: formatPrice(0.12), size: formatNumber(fileMb) })
      : t('35% outside {min}–{max}.', { min: formatPrice(2.69), max: formatPrice(9.99) }), source: 'https://kdp.amazon.com/help/topic/G200644210' },
    { id: 'd2d', name: t('Draft2Digital to other stores'), perSale: cents(net * 0.6), rate: `≈${pct(0.6)}`, note: t("The store's 70% less Draft2Digital's 10% of list."), source: 'https://draft2digital.com/blog/royalty-rates/' },
  ];
  return rows.sort((a, b) => b.perSale - a.perSale || (a.ours ? -1 : 1));
}

/** Natural-voice audiobook: the narration price, what each sale earns and the copies that pay it back. */
export function audiobookPlan(words: number, addOnPrice: number, vatPercent: number) {
  const narration = narrationPriceCents(Math.max(0, words)) / 100;
  const perSale = cents(excludingVat(addOnPrice, vatPercent) * AUTHOR_SHARE);
  const hours = Math.round((Math.max(0, words) / 150 / 60) * 10) / 10;
  return { narration, perSale, hours, paysBackAfter: perSale > 0 ? Math.ceil(narration / perSale) : null };
}

/**
 * Print: what one copy earns when the author sells it through Amazon KDP or the Lulu Bookstore, given the printer's
 * cost per copy (taken from the printer's own calculator). KDP pays 60% of the price excluding VAT on Amazon, less
 * printing; Lulu pays 80% of what remains after printing.
 */
export function printEarnings(price: number, vatPercent: number, printCost: number) {
  const net = excludingVat(price, vatPercent);
  const cost = Math.max(0, printCost);
  return {
    kdp: cents(Math.max(0, 0.6 * net - cost)),
    lulu: cents(Math.max(0, (net - cost) * 0.8)),
    /** The lowest price (incl. VAT) at which a KDP copy earns anything. */
    kdpMinimumPrice: cents((cost / 0.6) * (1 + Math.max(0, vatPercent) / 100)),
  };
}

/** BooksAtlas's one-off print services. */
export const PRINT_PACKAGES = [
  { id: 'print', name: tk('Print-ready package'), price: 99, body: tk('Interior PDF and full wrap-around cover with spine, sized and checked for KDP and Lulu, plus an upload checklist.') },
  { id: 'premium', name: tk('Premium package'), price: 249, body: tk('Everything in the print-ready package, with an original cover designed for your title, genre and readers.') },
] as const;
