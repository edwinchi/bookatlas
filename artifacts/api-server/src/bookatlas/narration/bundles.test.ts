import test from 'node:test';
import assert from 'node:assert/strict';
import { AUDIO_BUNDLES, CLASSIC_AUDIO_PRICE, FREE_CLASSICS, FREE_CLASSICS_GENRE } from '@workspace/bookatlas-catalog';
import { accessFor } from '../../auth/policy.js';
import { classicBookId } from '../ebookPrep/classics.js';

const bundle = AUDIO_BUNDLES[0]!;
const book = (id: string, over: Record<string, unknown> = {}) => ({
  id, title: id, author: 'A', price: 0, originalPrice: 0, coverImage: '/covers/x.jpg', genres: [FREE_CLASSICS_GENRE], hasReaderContent: true,
  format: 'bundle', audioPrice: CLASSIC_AUDIO_PRICE, audioDurationMinutes: 30, ...over,
});

test('the Morning Habits bundle: every book is a free classic with the right id, and the price is below buying them one by one', () => {
  const classics = new Map(FREE_CLASSICS.map((c) => [c.gutenberg, c]));
  for (const b of bundle.books) {
    assert.ok(classics.has(b.gutenberg), `${b.title} is a free classic`);
    assert.equal(b.id, classicBookId(b.gutenberg), `${b.title}: id matches its Gutenberg number`);
  }
  assert.ok(bundle.price < bundle.books.length * CLASSIC_AUDIO_PRICE);
  assert.equal(accessFor('GET', '/api/catalog/bundles'), 'public');
});

test('a bundle is on sale only when every audiobook in it is, priced from the server', async () => {
  const { bundleProduct, bundleViews, withBundles } = await import('./bundles.js');
  const ready = new Map(bundle.books.map((b) => [b.id, book(b.id)]));
  const notYet = new Map(ready); notYet.set(bundle.books[1]!.id, book(bundle.books[1]!.id, { format: 'ebook', audioPrice: undefined }));
  assert.equal(await bundleProduct(bundle.id, async (id) => notYet.get(id) as never), null);
  const views = await bundleViews(async (id) => notYet.get(id) as never);
  assert.equal(views[0]!.ready, bundle.books.length - 1);
  assert.equal(views[0]!.product, null);
  const product = await bundleProduct(bundle.id, async (id) => ready.get(id) as never);
  assert.equal(product?.price, bundle.price);
  assert.equal(product?.originalPrice, Math.round(bundle.books.length * CLASSIC_AUDIO_PRICE * 100) / 100);
  assert.equal(product?.isDeal, true);
  const find = withBundles(async (id) => (id === 'atlas-ebook-12345678' ? book(id) as never : null));
  assert.equal((await find('atlas-ebook-12345678'))?.id, 'atlas-ebook-12345678', 'other ids pass through');
});

test('a paid bundle counts as buying each of its audiobooks; a refund takes them back', async () => {
  const { recordPaid, purchasedBookIds, markRefunded, hasPurchase } = await import('../payments/purchases.js');
  const user = 'user_bundle_buyer';
  await recordPaid([{ user_id: user, book_id: bundle.id, checkout_session_id: 'cs_bundle', payment_intent_id: 'pi_bundle', amount_total: 499, currency: 'eur' }]);
  const ids = await purchasedBookIds(user);
  for (const b of bundle.books) assert.ok(ids.includes(`${b.id}.audio`));
  assert.equal(await hasPurchase(user, `${bundle.books[0]!.id}.audio`), true);
  assert.equal(await hasPurchase(user, bundle.books[0]!.id), false, 'the eBook itself is free anyway; only the audiobook is bought');
  await markRefunded('pi_bundle');
  assert.equal(await hasPurchase(user, `${bundle.books[0]!.id}.audio`), false);
});

test('a free classic gets its audiobook price when its narration is finished', async () => {
  const { markNarrated, setNarrationCatalog } = await import('./service.js');
  const saved: Record<string, unknown>[] = [];
  setNarrationCatalog({ get: async (id) => book(id, { format: 'ebook', audioPrice: undefined }) as never, save: async (b) => { saved.push(b as never); } });
  try {
    await markNarrated({ book_id: 'atlas-ebook-26bb79f5', voice: 'Sulafat', seconds: 3600 } as never);
    assert.equal(saved[0]?.audioPrice, CLASSIC_AUDIO_PRICE);
    assert.equal(saved[0]?.format, 'bundle');
  } finally { setNarrationCatalog(null); }
});
