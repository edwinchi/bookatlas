/**
 * Audiobook bundles (owner request 2026-12-22, the "Morning habits" money idea): several narrated free classics sold
 * together for one low price. Buying a bundle unlocks the audiobook (`<bookId>.audio`) of every book in it; the eBooks
 * stay free for everyone. A bundle is on sale only once every book in it is narrated; until then the store shows how
 * many are ready. Book ids are the free classics' ids (classicBookId: sha256("gutenberg:<n>"), first 8 hex digits).
 */
import { MIN_AUDIO_PRICE } from '../publishing/requirements';

/** The price of one narrated free classic's audiobook, bought on its own (the add-on floor). */
export const CLASSIC_AUDIO_PRICE = MIN_AUDIO_PRICE;

export interface AudioBundle {
  id: string;
  title: string;
  /** One line under the title. */
  tagline: string;
  about: string;
  /** EUR, VAT included. */
  price: number;
  /** The books, in listening order: id and the Project Gutenberg number it was made from. */
  books: { id: string; gutenberg: number; title: string; author: string }[];
}

export const BUNDLE_PREFIX = 'bundle-';
export const isBundleId = (id: string) => id.startsWith(BUNDLE_PREFIX);

export const AUDIO_BUNDLES: AudioBundle[] = [
  {
    id: 'bundle-morning-habits',
    title: 'Morning Habits',
    tagline: '11 classic audiobooks on time, thought and success',
    about: 'Eleven of the best-loved books on self-improvement, narrated for listening on the way to work or school: how to use your hours, train your thinking and build good habits, from Arnold Bennett, Samuel Smiles, James Allen and others.',
    price: 4.99,
    books: [
      { id: 'atlas-ebook-26bb79f5', gutenberg: 2274, title: 'How to Live on 24 Hours a Day', author: 'Arnold Bennett' },
      { id: 'atlas-ebook-8862a0d0', gutenberg: 935, title: 'Self-Help', author: 'Samuel Smiles' },
      { id: 'atlas-ebook-ebc74964', gutenberg: 4507, title: 'As a Man Thinketh', author: 'James Allen' },
      { id: 'atlas-ebook-cf50d84e', gutenberg: 17195, title: 'A Message to Garcia', author: 'Elbert Hubbard' },
      { id: 'atlas-ebook-40ef846b', gutenberg: 43855, title: 'Franklin’s Way to Wealth', author: 'Benjamin Franklin' },
      { id: 'atlas-ebook-ca73fc6f', gutenberg: 74178, title: 'Out from the Heart', author: 'James Allen' },
      { id: 'atlas-ebook-fb40752e', gutenberg: 59844, title: 'The Science of Getting Rich', author: 'Wallace D. Wattles' },
      { id: 'atlas-ebook-f3cdc256', gutenberg: 74878, title: 'The Game of Life and How to Play It', author: 'Florence Scovel Shinn' },
      { id: 'atlas-ebook-01629b27', gutenberg: 34258, title: 'Acres of Diamonds', author: 'Russell H. Conwell' },
      { id: 'atlas-ebook-e107f42a', gutenberg: 16739, title: 'The Greatest Thing in the World, and Other Addresses', author: 'Henry Drummond' },
      { id: 'atlas-ebook-0e547b4d', gutenberg: 27203, title: 'Self Mastery Through Conscious Autosuggestion', author: 'Émile Coué' },
    ],
  },
];

export const bundleById = (id: string) => AUDIO_BUNDLES.find((b) => b.id === id) ?? null;
/** Every bundle a book is in. */
export const bundlesWith = (bookId: string) => AUDIO_BUNDLES.filter((b) => b.books.some((x) => x.id === bookId));
