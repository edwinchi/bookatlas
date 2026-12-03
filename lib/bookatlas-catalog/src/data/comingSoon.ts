import type { Book } from '../types';

/**
 * The demo titles are Apehgong Edwin Chi's own forthcoming books (owner request 2026-12-03): shown as
 * "coming soon" (availability 'listed', wishlist only, not sold) instead of as sample titles. Everything
 * invented for the demo goes: fictional author bios, narrators, publishers, ISBNs, review quotes, ratings,
 * awards and deal or bestseller labels. Title, subtitle, synopsis, chapters, cover and categories stay.
 */
export const COMING_SOON_AUTHOR = 'Apehgong Edwin Chi';

const TITLE = /^(Dr\.|Prof\.|Professor|Master|Chancellor|Elder|Mr\.|Mrs\.|Ms\.)$/;
const PARTICLE = /^(van|de|der|von|da|di|le|la)$/i;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "Professor Apehgong Edwin Chi", "Dr. Apehgong Edwin Chi": the name is used without a title. */
const TITLED = new RegExp(String.raw`\b(?:Dr\.|Prof\.|Professor|Doctor|Master|Chancellor|Elder|Mr\.|Mrs\.|Ms\.)\s+(?=${escape(COMING_SOON_AUTHOR)})`, 'g');
const untitled = (text: string) => text.replace(TITLED, '');

/** The synopsis with the former (fictional) author's name replaced: "Professor Diop chronicles" → "Apehgong Edwin Chi chronicles". */
export function renameInText(text: string, formerAuthor: string): string {
  if (!formerAuthor || formerAuthor === COMING_SOON_AUTHOR) return untitled(text);
  const tokens = formerAuthor.split(/\s*&\s*/)[0]!.trim().split(/\s+/);
  const title = TITLE.test(tokens[0] ?? '') ? tokens[0]! : '';
  const name = title ? tokens.slice(1) : tokens;
  const surname = name[name.length - 1] ?? '';
  const particle = name.length > 2 && PARTICLE.test(name[name.length - 2]!) ? name[name.length - 2]! : '';
  const forms = [formerAuthor, name.join(' '), title && `${title} ${surname}`, title && name[0] && `${title} ${name[0]}`,
    particle && `${particle} ${surname}`, name.length > 1 && surname]
    .filter((f): f is string => !!f && f.length > 2).sort((a, b) => b.length - a.length);
  let out = text;
  for (const f of forms) out = out.replace(new RegExp(`(?<![\\p{L}-])${escape(f)}(?![\\p{L}-])`, particle && f.startsWith(particle) ? 'giu' : 'gu'), COMING_SOON_AUTHOR);
  return untitled(out);
}

export function asComingSoon(book: Book): Book {
  const { narrator: _narrator, audioSampleUrl: _audio, audioDurationMinutes: _minutes, awards: _awards, ...rest } = book;
  return {
    ...rest,
    synopsis: renameInText(book.synopsis, book.author),
    author: COMING_SOON_AUTHOR,
    authorBio: '',
    publisher: '',
    isbn: '',
    publishDate: '',
    editorialReview: '',
    isSample: false,
    format: 'ebook',
    isBookatlasPlus: false,
    availability: 'listed',
    originalPrice: book.price,
    isDeal: false,
    isBestseller: false,
    isEditorPick: false,
    isNewRelease: false,
    rating: 0,
    reviewCount: 0,
    reviews: [],
  };
}

/** Already converted: the record needs no update. */
export const isComingSoon = (book: Pick<Book, 'author' | 'availability' | 'isSample'> & { synopsis?: string }) =>
  book.author === COMING_SOON_AUTHOR && book.availability === 'listed' && !book.isSample && untitled(book.synopsis ?? '') === (book.synopsis ?? '');
