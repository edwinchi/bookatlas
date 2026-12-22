/**
 * Social media kit for authors (TASK-0021, owner request 2026-12-22): pure helpers for the post pictures, the
 * captions and the links. Tested in socialKit.test.ts. The picture itself is drawn in SocialKit.tsx.
 */
import { t, tk } from '../../i18n/core';
import { SITE } from './shareLinks';

/** Mirrors GET /api/author/social-kit (api-server bookatlas/social). */
export interface SocialKitBook { id: string; title: string; subtitle?: string; author: string; coverImage: string; synopsis: string; price: number; genres: string[]; language: string; audiobook: boolean }
export interface SocialKitData { enabled: boolean; mode: 'off' | 'on' | 'paid'; reason: 'admin' | 'everyone' | 'off' | 'not-paid'; books: SocialKitBook[]; visits?: Record<string, BookVisits> | null }

export type PostFormatId = 'square' | 'story' | 'wide';
export const POST_FORMATS: { id: PostFormatId; label: string; hint: string; w: number; h: number }[] = [
  { id: 'square', label: tk('Square post'), hint: tk('Instagram and Facebook posts'), w: 1080, h: 1080 },
  { id: 'story', label: tk('Story'), hint: tk('Instagram, Facebook and WhatsApp stories, TikTok'), w: 1080, h: 1920 },
  { id: 'wide', label: tk('Wide post'), hint: tk('X, LinkedIn and Facebook'), w: 1200, h: 630 },
];

export type HeadlineId = 'new' | 'preview' | 'audio';
export const HEADLINES: { id: HeadlineId; label: string }[] = [
  { id: 'new', label: tk('New book') },
  { id: 'preview', label: tk('Free preview') },
  { id: 'audio', label: tk('Now as an audiobook') },
];
/** The short line printed above the title on the picture. */
export function headlineText(id: HeadlineId): string {
  if (id === 'audio') return t('Now as an audiobook');
  if (id === 'preview') return t('Read the free preview');
  return t('New book');
}

export type Platform = 'facebook' | 'instagram' | 'x' | 'linkedin' | 'tiktok' | 'whatsapp';
export const PLATFORMS: { id: Platform; label: string; format: PostFormatId; tags: number; links: boolean }[] = [
  { id: 'facebook', label: 'Facebook', format: 'square', tags: 3, links: true },
  { id: 'instagram', label: 'Instagram', format: 'square', tags: 8, links: false },
  { id: 'x', label: 'X', format: 'wide', tags: 2, links: true },
  { id: 'linkedin', label: 'LinkedIn', format: 'wide', tags: 3, links: true },
  { id: 'tiktok', label: 'TikTok', format: 'story', tags: 5, links: false },
  { id: 'whatsapp', label: 'WhatsApp', format: 'story', tags: 0, links: true },
];
/** X counts every link as 23 characters, whatever its length. */
export const X_LIMIT = 280;
export const X_LINK_LENGTH = 23;

/** The book's page, with the app it was posted on, so visits from each app can be told apart. */
export const kitLink = (bookId: string, platform: Platform) => `${SITE}/books/${encodeURIComponent(bookId)}?via=author&ch=${platform}`;

/** #Hashtags from the book's genres, then BooksAtlas ones; letters and digits only, no repeats. */
export function hashtags(book: Pick<SocialKitBook, 'genres' | 'audiobook'>, headline: HeadlineId, max: number): string[] {
  const tag = (s: string) => `#${s.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join('')}`;
  const all = [...book.genres.map(tag), headline === 'audio' ? '#Audiobook' : '#NewBook', '#IndieAuthor', '#BooksAtlas', '#BookLovers', '#Reading', '#Books', '#AmReading'];
  const seen = new Set<string>();
  return all.filter((h) => h.length > 2 && h.length <= 30 && !seen.has(h.toLowerCase()) && seen.add(h.toLowerCase())).slice(0, max);
}

/** The synopsis's first sentence, cut at a word when longer than `max`. */
export function hook(synopsis: string, max = 180): string {
  const s = synopsis.replace(/\s+/g, ' ').trim();
  if (!s) return '';
  const first = s.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? s;
  if (first.length <= max) return first;
  const cut = first.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.5 ? cut.slice(0, at) : cut).replace(/[\s,;:.–—-]+$/, '')}…`;
}

/** Characters a post takes on X: links count as 23. */
export const xLength = (text: string) => [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(X_LINK_LENGTH))].length;

/** A ready-made caption for one app; the author can change it before posting. */
export function caption(book: SocialKitBook, platform: Platform, headline: HeadlineId): string {
  const p = PLATFORMS.find((x) => x.id === platform)!;
  const opening = headline === 'audio' ? t('My book “{title}” is now an audiobook on BooksAtlas.', { title: book.title })
    : headline === 'preview' ? t('Read the first pages of my book “{title}” free on BooksAtlas.', { title: book.title })
      : t('My new book “{title}” is out on BooksAtlas.', { title: book.title });
  const link = kitLink(book.id, platform);
  // Instagram and TikTok do not open links in captions.
  const action = p.links ? link : t('The link is in my bio, or search “{title}” on booksatlas.app.', { title: book.title });
  const tags = hashtags(book, headline, p.tags).join(' ');
  const about = hook(book.synopsis);
  const build = (withHook: boolean) => [opening, withHook && about ? about : '', action, tags].filter(Boolean).join(platform === 'x' ? ' ' : '\n\n');
  if (platform === 'x') return xLength(build(true)) <= X_LIMIT ? build(true) : build(false);
  if (platform === 'whatsapp') return [opening, about, link].filter(Boolean).join('\n\n');
  return build(true);
}

/** The address that opens the app with the post filled in, or null for apps that only take a picture. */
export function postUrl(platform: Platform, text: string, link: string): string | null {
  const e = encodeURIComponent;
  switch (platform) {
    case 'facebook': return `https://www.facebook.com/sharer/sharer.php?u=${e(link)}`;
    case 'x': return `https://x.com/intent/post?text=${e(text)}`;
    case 'linkedin': return `https://www.linkedin.com/sharing/share-offsite/?url=${e(link)}`;
    case 'whatsapp': return `https://wa.me/?text=${e(text)}`;
    default: return null;
  }
}

export interface Box { x: number; y: number; w: number; h: number }
export interface PostLayout { w: number; h: number; cover: Box; text: Box; align: 'left' | 'center'; titleMax: number; titleMin: number; footerY: number; /** Size of the small text (headline, author, footer) against the square picture. */ ui: number }
/** Where the cover (2:3) and the text go on each picture. */
export function postLayout(format: PostFormatId): PostLayout {
  if (format === 'story') return { w: 1080, h: 1920, cover: { x: 260, y: 250, w: 560, h: 840 }, text: { x: 110, y: 1170, w: 860, h: 480 }, align: 'center', titleMax: 84, titleMin: 48, footerY: 1800, ui: 1.35 };
  if (format === 'wide') return { w: 1200, h: 630, cover: { x: 70, y: 60, w: 340, h: 510 }, text: { x: 470, y: 90, w: 660, h: 380 }, align: 'left', titleMax: 72, titleMin: 40, footerY: 560, ui: 1 };
  return { w: 1080, h: 1080, cover: { x: 80, y: 195, w: 460, h: 690 }, text: { x: 600, y: 240, w: 410, h: 560 }, align: 'left', titleMax: 76, titleMin: 40, footerY: 990, ui: 1 };
}

/** The picture fitted in a box without cropping (the cover's own text stays whole), centred. */
export function containIn(box: Box, iw: number, ih: number): Box {
  if (!iw || !ih) return box;
  const s = Math.min(box.w / iw, box.h / ih);
  const w = Math.round(iw * s), h = Math.round(ih * s);
  return { x: box.x + Math.round((box.w - w) / 2), y: box.y + Math.round((box.h - h) / 2), w, h };
}

export const postFileName = (book: Pick<SocialKitBook, 'title'>, format: PostFormatId) =>
  `${book.title.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 60) || 'book'}-${format}.png`;

/** Visits per app over the last 30 days (GET /api/author/social-kit; null until counting is on). */
export type VisitChannel = Platform | 'link' | 'readers';
export interface BookVisits { total: number; channels: { channel: VisitChannel; visits: number }[]; days: { day: string; visits: number }[] }
export const VISIT_CHANNEL_LABEL: Record<VisitChannel, string> = {
  facebook: 'Facebook', instagram: 'Instagram', x: 'X', linkedin: 'LinkedIn', tiktok: 'TikTok', whatsapp: 'WhatsApp',
  link: tk('Your share link'), readers: tk('Shared by readers'),
};

/** The share marks in a book page's address (via, ch), or null when it was not opened from a shared link. */
export function sharedVisit(search: string): { via: string; ch?: string } | null {
  const p = new URLSearchParams(search);
  const via = p.get('via');
  if (!via || !['author', 'share', 'quote'].includes(via)) return null;
  const ch = p.get('ch');
  return ch ? { via, ch } : { via };
}
/** The address without the share marks, so a reload or a re-share is not counted again. */
export function withoutShareMarks(search: string): string {
  const p = new URLSearchParams(search);
  p.delete('via'); p.delete('ch');
  const rest = p.toString();
  return rest ? `?${rest}` : '';
}
