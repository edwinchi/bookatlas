import { AUDIO_BUNDLES, bundleById, isBundleId, type AudioBundle } from '@workspace/bookatlas-catalog';
import type { Book } from '@workspace/bookatlas-catalog/types';
import { audioForSale } from './edition.js';

/**
 * Audiobook bundles (owner request 2026-12-22): one product that unlocks the audiobook add-on of every book in it.
 * The bundle is bought through the normal cart and checkout as the product `bundle-…`; a paid bundle counts as a
 * purchase of each `<bookId>.audio` (payments/purchases.ts purchasedBookIds), so access, "Owned" and refunds follow.
 */
type FindBook = (id: string) => Promise<Book | null | undefined>;

async function itemsOf(bundle: AudioBundle, findBook: FindBook) {
  return Promise.all(bundle.books.map(async (b) => ({ ...b, book: (await findBook(b.id).catch(() => null)) ?? null })));
}

/** The bundle as a cart line, or null until every book in it is narrated and on sale. Prices come from the server. */
export async function bundleProduct(id: string, findBook: FindBook): Promise<Book | null> {
  const bundle = bundleById(id);
  return bundle ? productOf(bundle, await itemsOf(bundle, findBook)) : null;
}

function productOf(bundle: AudioBundle, items: Awaited<ReturnType<typeof itemsOf>>): Book | null {
  if (!items.every((i) => audioForSale(i.book))) return null;
  const separately = Math.round(items.reduce((sum, i) => sum + (i.book!.audioPrice ?? 0), 0) * 100) / 100;
  const first = items[0]!.book!;
  return {
    ...first,
    id: bundle.id, title: `${bundle.title}: ${bundle.books.length} audiobooks`, author: 'Various authors',
    description: bundle.about, format: 'audiobook', price: bundle.price, originalPrice: Math.max(separately, bundle.price),
    isDeal: separately > bundle.price, superPointsEarned: Math.round(bundle.price * 10),
    audioPrice: undefined, audioPricedAt: undefined, hasReaderContent: true,
    audioDurationMinutes: items.reduce((sum, i) => sum + (i.book!.audioDurationMinutes ?? 0), 0),
  } as Book;
}

/** What the store shows: every bundle, its books and how many are ready to hear. */
export async function bundleViews(findBook: FindBook) {
  return Promise.all(AUDIO_BUNDLES.map(async (bundle) => {
    const items = await itemsOf(bundle, findBook);
    const product = productOf(bundle, items);
    return {
      id: bundle.id, title: bundle.title, tagline: bundle.tagline, about: bundle.about, price: bundle.price,
      ready: items.filter((i) => audioForSale(i.book)).length, total: items.length,
      separately: product?.originalPrice ?? null, product,
      books: items.map((i) => ({ id: i.id, title: i.book?.title ?? i.title, author: i.book?.author ?? i.author, coverImage: i.book?.coverImage ?? null, ready: audioForSale(i.book), minutes: i.book?.audioDurationMinutes ?? null })),
    };
  }));
}

/** A catalogue lookup that also answers for bundle ids (null unless the bundle is on sale). */
export const withBundles = (findBook: FindBook): FindBook => async (id) => (isBundleId(id) ? bundleProduct(id, findBook) : findBook(id));
