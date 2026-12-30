/**
 * Audiobook bundles (owner request 2026-12-22, the "Morning habits" money idea): several narrated free classics sold
 * together for one low price. Buying a bundle unlocks the audiobook (`<bookId>.audio`) of every book in it; the eBooks
 * stay free for everyone. A bundle is on sale only once every book in it is narrated; until then the store shows how
 * many are ready. Book ids are the free classics' ids (classicBookId: sha256("gutenberg:<n>"), first 8 hex digits).
 */
import { MIN_AUDIO_PRICE } from '../publishing/requirements';

/**
 * A narrated free classic's audiobook, bought on its own, is priced by its length (owner request 2026-12-30): at least
 * €3.69, one euro more for every 100 pages (250 words a page) up to 400 pages, €7.99 up to 600 pages and €9.99 above.
 * Compared on 2026-12-30: human-narrated audiobooks sell for about $7–30 by length (ACX guidance), while free
 * volunteer and computer-read versions of the same classics exist, so these stay well below that. EUR, VAT included.
 */
export const CLASSIC_AUDIO_PRICE = 3.69;
export const CLASSIC_AUDIO_TIERS: readonly (readonly [maxWords: number, price: number])[] = [
  [25_000, 3.69], [50_000, 4.69], [75_000, 5.69], [100_000, 6.69], [150_000, 7.99],
];
export const CLASSIC_AUDIO_MAX_PRICE = 9.99;
/** The flat price narrated classics had before 2026-12-30 (the author add-on floor); such prices are replaced. */
export const OLD_CLASSIC_AUDIO_PRICE = MIN_AUDIO_PRICE;
/** Spoken words a minute in the natural voice, measured on finished classics (Self-Help: 137,810 words in 848 min). */
export const SPOKEN_WORDS_PER_MINUTE = 160;

export function classicAudioPrice(words: number): number {
  const w = Number.isFinite(words) && words > 0 ? words : 0;
  return CLASSIC_AUDIO_TIERS.find(([max]) => w <= max)?.[1] ?? CLASSIC_AUDIO_MAX_PRICE;
}

/** The price from the narration's word count, or (when that is unknown) from the listening time. */
export const classicAudioPriceFor = (words: number | null | undefined, minutes: number | null | undefined) =>
  classicAudioPrice(words && words > 0 ? words : (minutes ?? 0) * SPOKEN_WORDS_PER_MINUTE);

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
  {
    // Owner request 2026-12-30 ("10 classics for €19.99"): long, well-loved novels, so the bundle is far below the
    // length prices of the books bought one by one.
    id: 'bundle-ten-great-classics',
    title: 'Ten Great Classics',
    tagline: '10 classic audiobooks: love, mystery, horror and adventure',
    about: 'Ten of the most-loved novels ever written, narrated for long evenings and long journeys: Jane Austen and the Brontë sisters, Sherlock Holmes, Dracula and Frankenstein, Dickens, Stevenson, Wilde and Wells.',
    price: 19.99,
    books: [
      { id: 'atlas-ebook-70d10b7b', gutenberg: 1342, title: 'Pride and Prejudice', author: 'Jane Austen' },
      { id: 'atlas-ebook-f4eb9178', gutenberg: 1260, title: 'Jane Eyre', author: 'Charlotte Brontë' },
      { id: 'atlas-ebook-6d6f56da', gutenberg: 768, title: 'Wuthering Heights', author: 'Emily Brontë' },
      { id: 'atlas-ebook-9970927b', gutenberg: 1661, title: 'The Adventures of Sherlock Holmes', author: 'Arthur Conan Doyle' },
      { id: 'atlas-ebook-a226fba4', gutenberg: 345, title: 'Dracula', author: 'Bram Stoker' },
      { id: 'atlas-ebook-0a4b8c8f', gutenberg: 84, title: 'Frankenstein; or, The Modern Prometheus', author: 'Mary Shelley' },
      { id: 'atlas-ebook-ca04c749', gutenberg: 98, title: 'A Tale of Two Cities', author: 'Charles Dickens' },
      { id: 'atlas-ebook-4660c2b3', gutenberg: 120, title: 'Treasure Island', author: 'Robert Louis Stevenson' },
      { id: 'atlas-ebook-7848722e', gutenberg: 174, title: 'The Picture of Dorian Gray', author: 'Oscar Wilde' },
      { id: 'atlas-ebook-dad7a738', gutenberg: 35, title: 'The Time Machine', author: 'H. G. Wells' },
    ],
  },
];

export const bundleById = (id: string) => AUDIO_BUNDLES.find((b) => b.id === id) ?? null;
/** Every bundle a book is in. */
export const bundlesWith = (bookId: string) => AUDIO_BUNDLES.filter((b) => b.books.some((x) => x.id === bookId));
