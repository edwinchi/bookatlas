import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTHOR_SHARE, SHARE_CHANGED_AT, authorShareOf, shareRate } from './authorSales.js';

test('authors keep 81% from 23 November 2026; earlier sales keep the 67% they were made under', () => {
  assert.equal(AUTHOR_SHARE, 0.81);
  assert.equal(SHARE_CHANGED_AT, '2026-11-23T00:00:00.000Z');
  assert.equal(shareRate('2026-11-22T23:59:59.999Z'), 0.67);
  assert.equal(shareRate('2026-11-23T00:00:00.000Z'), 0.81);
  assert.equal(authorShareOf(458, '2026-12-01T10:00:00.000Z'), 371, '€4.58 excluding VAT → €3.71');
  assert.equal(authorShareOf(458, '2026-11-20T10:00:00.000Z'), 307, 'an older sale still earns €3.07');
});

test('the author dashboard: 81% of the price without VAT, Dutch 9% VAT taken out, none for Kenya, refunds and other authors left out', async () => {
  const { createSubmission, saveSubmission } = await import('../ebookPrep/submissions.js');
  const { issueInvoice, markInvoiceRefunded, memoryInvoices } = await import('./invoices.js');
  const { authorSales } = await import('./authorSales.js');
  const author = 'user_author_81';
  const sub = await createSubmission(author, 'author@example.com', { title: 'Le Souffle des ancêtres', author: 'Awa Diallo' } as never, null as never);
  await saveSubmission(sub, { status: 'published', book_id: 'atlas-ebook-a81a81a8' });
  const sale = (id: string, country: string | null, bookId = 'atlas-ebook-a81a81a8') => issueInvoice({
    checkoutSessionId: `cs_${id}`, paymentIntentId: `pi_${id}`, userId: `buyer_${id}`, buyerEmail: null, buyerName: null, buyerCountry: country,
    currency: 'eur', withdrawalWaiverAt: new Date().toISOString(), lines: [{ bookId, title: 'x', gross: 99 }],
  });
  await sale('nl', 'NL');
  await sale('ke', 'KE');
  await sale('refunded', 'BE');
  await markInvoiceRefunded('pi_refunded');
  await sale('other', 'NL', 'atlas-ebook-0therb00');
  const d = await authorSales(author, memoryInvoices);
  assert.equal(d.authorShare, 0.81);
  assert.deepEqual(d.totals.allTime, { units: 2, grossCents: 198, shareCents: 154, refunds: 1 }, '€0.99 NL: 81% of €0.91 = €0.74; €0.99 KE: 81% of €0.99 = €0.80');
  assert.deepEqual(d.recent.map((r) => [r.country, r.grossCents, r.shareCents, r.refunded]).sort(), [['BE', 99, 0, true], ['KE', 99, 80, false], ['NL', 99, 74, false]]);
  assert.equal(d.books.length, 1);
});
