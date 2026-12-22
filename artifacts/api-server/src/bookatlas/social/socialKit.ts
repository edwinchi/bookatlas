/**
 * Social media kit for authors (TASK-0021, owner request 2026-12-22): post pictures in the sizes social apps use,
 * a caption for each app and a link per app, for the author's own published books.
 *
 * It is switched on with SOCIAL_KIT on the server:
 * - unset or "off": only administrators see it, so the owner can test it on the live site;
 * - "on": every author with a published book;
 * - "paid": reserved for the paid plan. Until payment for it is built, only administrators see it.
 */
import type { Book } from '@workspace/bookatlas-catalog/types';

export type SocialKitMode = 'off' | 'on' | 'paid';
export interface SocialKitAccess { enabled: boolean; mode: SocialKitMode; reason: 'admin' | 'everyone' | 'off' | 'not-paid' }

export function socialKitMode(value = process.env.SOCIAL_KIT): SocialKitMode {
  const v = (value ?? '').trim().toLowerCase();
  return v === 'on' || v === 'paid' ? v : 'off';
}

export function socialKitAccess(who: { role?: string } | null | undefined, mode = socialKitMode()): SocialKitAccess {
  if (who?.role === 'admin') return { enabled: true, mode, reason: 'admin' };
  if (mode === 'on') return { enabled: !!who, mode, reason: 'everyone' };
  return { enabled: false, mode, reason: mode === 'paid' ? 'not-paid' : 'off' };
}

/** What the kit needs of a book: no file, price or sales data beyond what its public page shows. */
export interface SocialKitBook { id: string; title: string; subtitle?: string; author: string; coverImage: string; synopsis: string; price: number; genres: string[]; language: string; audiobook: boolean }

const SYNOPSIS_MAX = 600;
export function kitBook(book: Book): SocialKitBook {
  const synopsis = (book.synopsis ?? '').replace(/\s+/g, ' ').trim();
  return {
    id: book.id, title: book.title, ...(book.subtitle ? { subtitle: book.subtitle } : {}), author: book.author,
    // Only the site's own covers can be drawn into a picture in the browser; others would block the download.
    coverImage: book.coverImage?.startsWith('/') ? book.coverImage : '',
    synopsis: synopsis.length > SYNOPSIS_MAX ? `${synopsis.slice(0, SYNOPSIS_MAX - 1).replace(/\s+\S*$/, '')}…` : synopsis,
    price: book.price, genres: (book.genres ?? []).slice(0, 4), language: book.language,
    audiobook: book.format === 'audiobook' || (book.audioPrice ?? 0) > 0,
  };
}
