/**
 * Recommended books (owner request 2026-12-04): an administrator types a title; this finds the book, its editions
 * and covers (Open Library) and a free online copy (Project Gutenberg, via Gutendex), and proposes Amazon and Lulu
 * links and a category. The administrator checks and corrects everything before the book is added to the store.
 */
import { GENRES, recommendedBook, type RecommendationInput } from '@workspace/bookatlas-catalog';
import type { Book } from '@workspace/bookatlas-catalog/types';

export interface Edition {
  title: string; subtitle?: string; publisher?: string; year?: string; pages?: number;
  isbn13?: string; isbn10?: string; cover?: string; language?: string;
}
export interface Candidate {
  work: string; title: string; subtitle?: string; author: string; firstYear?: number;
  description?: string; subjects: string[]; category: string; editions: Edition[];
}
export interface Lookup {
  candidates: Candidate[];
  ebooks: { title: string; author: string; url: string; source: string }[];
  links: { amazonSearch: string; luluSearch: string };
}

const UA = { 'user-agent': 'BooksAtlas/1.0 (book recommendations)', accept: 'application/json' };
const get = async <T>(url: string): Promise<T | null> => {
  try {
    const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10_000) });
    return res.ok ? (await res.json()) as T : null;
  } catch { return null; }
};

/** ISBN-13 (978…) to ISBN-10, the form Amazon book pages use (amazon.com/dp/<ISBN-10>). */
export function isbn10(isbn13: string): string | null {
  const d = isbn13.replace(/[^0-9]/g, '');
  if (d.length !== 13 || !d.startsWith('978')) return null;
  const core = d.slice(3, 12);
  const sum = [...core].reduce((s, c, i) => s + Number(c) * (10 - i), 0);
  const check = (11 - (sum % 11)) % 11;
  return core + (check === 10 ? 'X' : String(check));
}
export const amazonLink = (isbn?: string) => {
  const ten = isbn ? (isbn.replace(/[^0-9X]/gi, '').length === 10 ? isbn.replace(/[^0-9X]/gi, '') : isbn10(isbn)) : null;
  return ten ? `https://www.amazon.com/dp/${ten}` : undefined;
};

/** Words in a book's subjects or title that point to one of the store's categories (first match wins). */
const CATEGORY_HINTS: [RegExp, string][] = [
  [/egypt|kemet|pharao|papyrus|hierogly|book of the dead|maat|ma'at|thoth|osiris/i, 'Consciousness & Ancient Wisdom'],
  [/sacred geometry|hermetic|kybalion/i, 'Kemetic Science & Sacred Geometry'],
  [/metaphysic|esoteric|occult|mysticism|astral/i, 'Metaphysics & Higher Dimensions'],
  [/chakra|kundalini|energy healing|reiki/i, 'Holistic Energy, Chakras & Kundalini'],
  [/shaman|indigenous|ifa|yoruba religion|vodou|orisha/i, 'Indigenous Spiritual Technologies'],
  [/meditation|consciousness|mindfulness|spiritual life|spirituality/i, 'Consciousness & Ancient Wisdom'],
  [/african american|black studies|diaspora|slavery|pan-african/i, 'African Diaspora & Black Studies'],
  [/africa.*history|history.*africa|civilization/i, 'Pan-African History & Civilizations'],
  [/african (?:literature|fiction|poetry)|nigeria|ghana|kenya|cameroon|senegal/i, 'African Literature & Classics'],
  [/philosophy/i, 'Philosophy & Deep Thought'],
  [/religion|bible|christian|islam|quran|buddhis|hindu/i, 'Religion & Spirituality'],
  [/self-help|psychology|personal growth/i, 'Self-Improvement & Psychology'],
  [/business|leadership|management/i, 'Business & Leadership'],
  [/history/i, 'History'],
  [/poetry|poems/i, 'Poetry & Anthologies'],
  [/fiction|novel/i, 'Fiction & Literature'],
];
export function suggestCategory(text: string): string {
  for (const [re, category] of CATEGORY_HINTS) if (re.test(text) && GENRES.includes(category)) return category;
  return 'Non-Fiction & Essays';
}

/** True when Open Library has an image for this cover (asked with default=false, it answers 404 otherwise). */
async function coverExists(url?: string) {
  if (!url) return false;
  try {
    const res = await fetch(`${url.replace('-L.jpg', '-S.jpg')}?default=false`, { method: 'HEAD', redirect: 'follow', headers: UA, signal: AbortSignal.timeout(6000) });
    return res.ok;
  } catch { return false; }
}
const cover = (id?: number) => (id && id > 0 ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : undefined);
const shortText = (text: string, max = 700) => {
  const clean = text.replace(/\r/g, '').split(/\n-{3,}|\n\n\(\[source\]|\n\nContains:|\n\n\*\*/)[0]!.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf('. ') + 1, 200)).trim();
};

export async function lookupBook(title: string, author = ''): Promise<Lookup> {
  // A keyword search, not an exact title: books are often known by another title ("The Book of Coming Forth by Day"
  // is filed as Budge's "The Book of the Dead"). Open Library ranks the best-known works first.
  const q = new URLSearchParams({ q: `${title} ${author}`.trim(), fields: 'key,title,subtitle,author_name,first_publish_year,subject,cover_i', limit: '6' });
  const search = await get<{ docs: { key: string; title: string; subtitle?: string; author_name?: string[]; first_publish_year?: number; subject?: string[]; cover_i?: number }[] }>(`https://openlibrary.org/search.json?${q}`);
  const docs = (search?.docs ?? []).slice(0, 4);
  const candidates = await Promise.all(docs.map(async (doc): Promise<Candidate> => {
    const [work, editions] = await Promise.all([
      get<{ description?: string | { value: string } }>(`https://openlibrary.org${doc.key}.json`),
      get<{ entries: { title: string; subtitle?: string; publishers?: string[]; publish_date?: string; number_of_pages?: number; isbn_13?: string[]; isbn_10?: string[]; covers?: number[]; languages?: { key: string }[] }[] }>(`https://openlibrary.org${doc.key}/editions.json?limit=80`),
    ]);
    const description = typeof work?.description === 'string' ? work.description : work?.description?.value;
    const eds: Edition[] = (editions?.entries ?? [])
      .filter((e) => e.covers?.some((c) => c > 0) && (e.isbn_13?.length || e.isbn_10?.length))
      .map((e) => ({
        title: e.title, subtitle: e.subtitle, publisher: e.publishers?.join('; '), year: e.publish_date?.match(/\d{4}/)?.[0],
        pages: e.number_of_pages, isbn13: e.isbn_13?.[0], isbn10: e.isbn_10?.[0], cover: cover(e.covers!.find((c) => c > 0)),
        language: e.languages?.[0]?.key.split('/').pop(),
      }))
      // English editions with a page count first, the newest first.
      .sort((a, b) => Number(b.language === 'eng') - Number(a.language === 'eng') || Number(!!b.pages) - Number(!!a.pages) || Number(b.year ?? 0) - Number(a.year ?? 0))
      .slice(0, 16);
    // Open Library lists cover numbers that have no image behind them: keep editions whose cover really exists.
    const real = await Promise.all(eds.map((e) => coverExists(e.cover)));
    const withCovers = eds.filter((_, i) => real[i]).slice(0, 12);
    const subjects = (doc.subject ?? []).slice(0, 12);
    return {
      work: doc.key, title: doc.title, subtitle: doc.subtitle, author: (doc.author_name ?? []).slice(0, 2).join(', '),
      firstYear: doc.first_publish_year, description: description ? shortText(description) : undefined, subjects,
      category: suggestCategory(`${doc.title} ${subjects.join(' ')}`), editions: withCovers,
    };
  }));
  // A free online copy (Project Gutenberg, via Gutendex): searched by the book found (its own title and author) and then
  // by the title as typed. Gutendex ranks by popularity, so only books sharing at least two title words are kept.
  type Gutendex = { results: { id: number; title: string; authors: { name: string }[] }[] };
  const best = candidates.find((c) => c.editions.length || c.description);
  const words = (t: string) => new Set(t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3));
  const matching = (wanted: Set<string>, results: Gutendex['results'] = []) => results
    .map((b) => ({ b, n: [...words(b.title)].filter((w) => wanted.has(w)).length }))
    .filter((x) => x.n >= Math.min(2, wanted.size)).sort((x, y) => y.n - x.n).map((x) => x.b);
  let found: Gutendex['results'] = [];
  if (best) {
    const surname = best.author.split(',')[0]?.trim().split(/\s+/).pop() ?? '';
    found = matching(words(best.title), (await get<Gutendex>(`https://gutendex.com/books/?search=${encodeURIComponent(`${best.title} ${surname}`.trim())}`))?.results);
  }
  if (!found.length) found = matching(words(title), (await get<Gutendex>(`https://gutendex.com/books/?search=${encodeURIComponent(`${title} ${author}`.trim())}`))?.results);
  const ebooks = found.slice(0, 5).map((b) => ({
    title: b.title, author: b.authors.map((a) => a.name).join(', '), url: `https://www.gutenberg.org/ebooks/${b.id}`, source: 'Project Gutenberg',
  }));
  const searchWords = encodeURIComponent(`${title} ${author}`.trim());
  return {
    candidates: candidates.filter((c) => c.editions.length || c.description),
    ebooks,
    links: { amazonSearch: `https://www.amazon.com/s?k=${searchWords}&i=stripbooks`, luluSearch: `https://www.lulu.com/search?q=${searchWords}` },
  };
}

const https = (v: unknown) => {
  if (typeof v !== 'string' || !v.trim()) return undefined;
  try { const u = new URL(v.trim()); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; }
};
export class RecommendationError extends Error { constructor(message: string, public status = 400) { super(message); } }

/** Checks what the administrator entered and builds the store record. */
export function recommendationFrom(body: Record<string, unknown>, categories: string[]): Book {
  const text = (k: string, max: number) => (typeof body[k] === 'string' ? (body[k] as string).trim().slice(0, max) : '');
  const input: RecommendationInput = {
    title: text('title', 200), subtitle: text('subtitle', 300), author: text('author', 200), description: text('description', 4000),
    category: text('category', 120), coverImage: text('coverImage', 500), language: text('language', 40) || 'English',
    pageCount: Number(body.pageCount) || undefined, year: text('year', 20), publisher: text('publisher', 200), isbn: text('isbn', 20),
    edition: text('edition', 200), ebookSource: text('ebookSource', 80),
  };
  if (!input.title) throw new RecommendationError('Enter the title.');
  if (!input.author) throw new RecommendationError('Enter the author.');
  if (input.description.length < 40) throw new RecommendationError('Write a short description (at least 40 characters).');
  if (!categories.includes(input.category)) throw new RecommendationError('Choose one of the store’s categories.');
  const coverUrl = https(input.coverImage);
  if (!coverUrl) throw new RecommendationError('The cover must be an https image address.');
  input.coverImage = coverUrl;
  for (const k of ['amazon', 'lulu', 'ebook'] as const) {
    const url = https(body[k]);
    if (url === null) throw new RecommendationError(`The ${k === 'ebook' ? 'online eBook' : k === 'amazon' ? 'Amazon' : 'Lulu'} link must start with https://.`);
    input[k] = url;
  }
  if (!input.amazon && !input.lulu && !input.ebook) throw new RecommendationError('Add at least one link: Amazon, Lulu or the online eBook.');
  return recommendedBook(input);
}
