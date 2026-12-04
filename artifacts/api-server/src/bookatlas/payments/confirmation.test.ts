import test from 'node:test';
import assert from 'node:assert/strict';
import { orderConfirmationEmail } from './confirmation.js';
import type { Invoice } from './invoices.js';

const invoice = {
  seq: 42, checkout_session_id: 'cs_test_1', payment_intent_id: 'pi_1', user_id: 'u1', buyer_email: 'noor@example.com', buyer_name: 'Noor',
  buyer_country: 'NL', vat_scheme: 'nl-domestic', vat_rate_bp: 900, currency: 'eur', amount_gross: 99, amount_net: 91, amount_vat: 8,
  lines: [{ bookId: 'atlas-ebook-1', title: 'Le Souffle des ancêtres <b>', gross: 99, net: 91, vat: 8 }],
  status: 'issued', issued_at: '2026-12-04T10:00:00Z', refunded_at: null, withdrawal_waiver_at: '2026-12-04T09:59:00Z',
} as unknown as Invoice;

test('the order confirmation in Dutch: total with 9% VAT, the waiver with its date, the seller, the library link', () => {
  const e = orderConfirmationEmail(invoice, 'nl', 'https://booksatlas.app');
  assert.match(e.subject, /^Uw bestelling bij BooksAtlas /);
  assert.match(e.text, /Hartelijk dank voor uw bestelling, Noor\./);
  assert.match(e.text, /Totaal €\s0,99, inclusief €\s0,08 btw \(9%\)\./);
  assert.match(e.text, /Op 4 december 2026 .*herroepingsrecht van 14 dagen verliest/);
  assert.match(e.text, /Atlantean Globals Services · .* · KvK 89423496 · Btw-nummer NL004725111B38/);
  assert.match(e.html, /href="https:\/\/booksatlas.app\/user-portal"/);
  assert.ok(!e.html.includes('<b>') && e.html.includes('&lt;b&gt;'), 'book titles are escaped');
});

test('in French, and without VAT for a buyer outside the EU', () => {
  const e = orderConfirmationEmail({ ...invoice, buyer_country: 'SN', vat_scheme: 'outside-eu', vat_rate_bp: 0, amount_net: 99, amount_vat: 0 }, 'fr', 'https://booksatlas.app');
  assert.match(e.subject, /^Votre commande BooksAtlas /);
  assert.match(e.text, /Pas de TVA : vous résidez hors de l’UE\./);
  assert.match(e.text, /droit de rétractation de 14 jours/);
});

test('without a waiver, the 14-day right of withdrawal is stated', () => {
  const e = orderConfirmationEmail({ ...invoice, withdrawal_waiver_at: null }, 'en', 'https://booksatlas.app');
  assert.match(e.text, /You may withdraw from this purchase within 14 days without giving a reason: https:\/\/booksatlas.app\/refunds/);
});
