// Readers in every African, European and American country can buy (owner check, 2026-12-11).
// Card checkout (Stripe) names no allowed countries and no Europe-only payment method; the price is the same
// VAT-inclusive euro price everywhere; Dutch VAT is taken only from EU buyers; mobile money covers the African
// countries pawaPay serves.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Book } from '@workspace/bookatlas-catalog/types';
import { createCheckout, setStripeClient, type StripeClient } from './checkout.js';
import { EU_COUNTRIES, vatFor } from './vat.js';
import { MOBILE_MONEY_COUNTRIES } from './mobileMoney.js';

/** All 54 African countries (ISO 3166-1 alpha-2). */
const AFRICA = ['DZ', 'AO', 'BJ', 'BW', 'BF', 'BI', 'CV', 'CM', 'CF', 'TD', 'KM', 'CG', 'CD', 'CI', 'DJ', 'EG', 'GQ', 'ER', 'SZ', 'ET',
  'GA', 'GM', 'GH', 'GN', 'GW', 'KE', 'LS', 'LR', 'LY', 'MG', 'MW', 'ML', 'MR', 'MU', 'MA', 'MZ', 'NA', 'NE', 'NG', 'RW',
  'ST', 'SN', 'SC', 'SL', 'SO', 'ZA', 'SS', 'SD', 'TZ', 'TG', 'TN', 'UG', 'ZM', 'ZW'];
/** The 35 countries of North, Central and South America and the Caribbean. */
const AMERICAS = ['US', 'CA', 'MX', 'GT', 'BZ', 'SV', 'HN', 'NI', 'CR', 'PA', 'CU', 'DO', 'HT', 'JM', 'TT', 'BS', 'BB', 'LC', 'VC', 'GD',
  'AG', 'DM', 'KN', 'CO', 'VE', 'GY', 'SR', 'EC', 'PE', 'BR', 'BO', 'PY', 'CL', 'AR', 'UY'];
/** Europe outside the EU. */
const EUROPE_OUTSIDE_EU = ['GB', 'NO', 'CH', 'IS', 'LI', 'AD', 'MC', 'SM', 'VA', 'AL', 'BA', 'ME', 'MK', 'RS', 'XK', 'MD', 'UA', 'GE', 'AM', 'AZ', 'TR'];

test('the lists are complete', () => {
  assert.equal(new Set(AFRICA).size, 54);
  assert.equal(new Set(AMERICAS).size, 35);
  assert.equal(EU_COUNTRIES.size, 27);
});

test('African and American buyers pay the listed price with no Dutch VAT taken out', () => {
  for (const c of [...AFRICA, ...AMERICAS, ...EUROPE_OUTSIDE_EU]) {
    const v = vatFor(999, c);
    assert.deepEqual([v.scheme, v.vat, v.net], ['outside-eu', 0, 999], c);
  }
});

test('EU buyers pay the same price, with 9% Dutch e-book VAT inside it', () => {
  for (const c of EU_COUNTRIES) {
    const v = vatFor(999, c);
    assert.equal(v.gross, 999, c);
    assert.equal(v.rateBp, 900, c);
  }
});

test('mobile money covers African countries only, each with a currency and its wallets', () => {
  for (const [c, m] of Object.entries(MOBILE_MONEY_COUNTRIES)) {
    assert.ok(AFRICA.includes(c), `${c} is in Africa`);
    assert.match(m.currency, /^[A-Z]{3}$/, c);
    assert.ok(m.wallets.length > 2, c);
  }
});

test('card checkout restricts no country and names no Europe-only payment method', async () => {
  let params: Record<string, unknown> = {};
  setStripeClient({
    checkout: { sessions: { create: async (p: Record<string, unknown>) => { params = p; return { url: 'https://checkout.stripe.test/s', id: 'cs_test' }; } } },
    webhooks: { constructEvent: () => { throw new Error('unused'); } },
  } as unknown as StripeClient);
  try {
    const book = { id: 'atlas-ebook-0000abcd', title: 'A Test Book', price: 4.99, hasReaderContent: true, coverImage: '' } as Book;
    const who = { id: 'user_africa', email: 'reader@example.com', name: 'Reader', role: 'reader' as const };
    const r = await createCheckout(who, [book.id], async (id) => (id === book.id ? book : null), 'https://booksatlas.app', true);
    assert.equal(r.url, 'https://checkout.stripe.test/s');
    // Stripe offers every card and wallet it supports for the buyer's country; nothing here narrows that.
    assert.equal(params.payment_method_types, undefined, 'no fixed payment methods (iDEAL or Bancontact alone would shut out Africa and the Americas)');
    assert.equal(params.shipping_address_collection, undefined, 'no allowed-country list');
    assert.equal(JSON.stringify(params).includes('allowed_countries'), false);
    const line = (params.line_items as { price_data: { currency: string; unit_amount: number } }[])[0]!;
    assert.deepEqual([line.price_data.currency, line.price_data.unit_amount], ['eur', 499]);
  } finally {
    setStripeClient(null);
  }
});
