import type { Book } from '../types';

/**
 * Books BooksAtlas recommends but does not sell (owner request 2026-12-04): the admin gives a title, BooksAtlas finds
 * the book and its cover (Open Library, Project Gutenberg) and the page links to Amazon, Lulu or a free online eBook.
 */
export interface RecommendationInput {
  title: string;
  subtitle?: string;
  author: string;
  description: string;
  category: string;
  coverImage: string;
  language?: string;
  pageCount?: number;
  year?: string;
  publisher?: string;
  isbn?: string;
  edition?: string;
  amazon?: string;
  lulu?: string;
  ebook?: string;
  ebookSource?: string;
  tags?: string[];
}

export const slugOf = (text: string) => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** The store record of a recommended book: no price, no cart; the page shows where to get it. */
export function recommendedBook(input: RecommendationInput): Book {
  const links = Object.fromEntries(Object.entries({ amazon: input.amazon, lulu: input.lulu, ebook: input.ebook, ebookSource: input.ebookSource, edition: input.edition })
    .filter(([, v]) => typeof v === 'string' && v.trim()).map(([k, v]) => [k, v!.trim()]));
  return {
    id: `rec-${slugOf(input.title)}`,
    availability: 'elsewhere',
    elsewhere: links,
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() || undefined,
    author: input.author.trim(),
    authorBio: '',
    coverImage: input.coverImage.trim(),
    price: 0, originalPrice: 0,
    isDeal: false, isBestseller: false, isNewRelease: false, isEditorPick: false, isBookatlasPlus: false,
    rating: 0, reviewCount: 0,
    format: 'ebook',
    genres: [input.category], primaryGenre: input.category,
    pageCount: input.pageCount && input.pageCount > 0 ? Math.round(input.pageCount) : 0,
    publishDate: input.year?.trim() ?? '',
    publisher: input.publisher?.trim() ?? '',
    isbn: input.isbn?.trim() ?? '',
    language: input.language?.trim() || 'English',
    synopsis: input.description.trim(),
    editorialReview: '',
    sampleChapters: [],
    superPointsEarned: 0,
    tags: input.tags ?? [],
    reviews: [],
  };
}

/** The first recommendation (2026-12-04): the Egyptian Book of the Dead, in Budge's translation of the Papyrus of Ani. */
export const BOOK_OF_COMING_FORTH = recommendedBook({
  title: 'The Book of Coming Forth by Day',
  subtitle: 'The Book of Emerging into the Light: the Egyptian Book of the Dead',
  author: 'E. A. Wallis Budge (translator)',
  description: 'The ancient Egyptians called it Per-em-hru: the Book of Coming Forth by Day, or more accurately, the Book of Emerging into the Light. Written on papyrus and buried with the dead for more than fifteen centuries, it gathers the hymns, prayers and words of power that guided the soul through the Duat to the Hall of Two Truths, where the heart was weighed against the feather of Ma’at. This is E. A. Wallis Budge’s classic translation of the Papyrus of Ani, the finest surviving copy, now in the British Museum.',
  category: 'Consciousness & Ancient Wisdom',
  coverImage: 'https://covers.openlibrary.org/b/id/7647063-L.jpg',
  language: 'English',
  pageCount: 698,
  year: '2008',
  publisher: 'Penguin Classics',
  isbn: '9780140455502',
  edition: 'Penguin Classics edition (2008), translated by E. A. Wallis Budge',
  amazon: 'https://www.amazon.com/dp/0140455507',
  ebook: 'https://www.gutenberg.org/ebooks/7145',
  ebookSource: 'Project Gutenberg',
  tags: ['Kemet', 'Ancient Egypt', 'Papyrus of Ani', 'Ma’at', 'Book of the Dead', 'Afterlife'],
});

/** Recommended books added with the code; others are added by an administrator. Added once if missing. */
export const RECOMMENDED_BOOKS: Book[] = [BOOK_OF_COMING_FORTH];
