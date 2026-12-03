import { coverProps } from '../utils/coverImage';
import React from 'react';
import { Star, BookOpen, ShoppingBag, Heart, Headphones, Sparkles } from 'lucide-react';
import { Book } from '../types';
import { hasRealRating, isSampleTitle } from '../utils/ratings';
import { useT } from '../i18n';

/**
 * The book window changes the address, which rebuilds the store, so the title that opened it is gone when it closes.
 * Its book and place among that book's titles are kept, and the same title takes the focus back (2026-11-28).
 */
let opener: { id: string; nth: number } | null = null;
const titlesOf = (id: string) => [...document.querySelectorAll<HTMLElement>('[data-testid="book-card-title"]')].filter((el) => el.dataset.bookId === id);
function rememberOpener(el: HTMLElement, id: string) { opener = { id, nth: Math.max(0, titlesOf(id).indexOf(el)) }; }
export function focusOpener(id: string | undefined) {
  const was = opener;
  opener = null;
  if (!id || !was || was.id !== id) return;
  let tries = 0;
  const go = () => {
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return; // something else (Radix, the reader) already has it
    const list = titlesOf(id);
    const el = list[was.nth] ?? list[0];
    if (el) el.focus();
    else if ((tries += 1) < 20) window.setTimeout(go, 50);
  };
  window.setTimeout(go, 60);
}

interface BookCardProps {
  book: Book;
  onOpenDetail: (book: Book) => void;
  onReadSample: (book: Book) => void;
  onAddToCart: (book: Book) => void;
  onToggleWishlist: (book: Book) => void;
  onPlayAudioSample?: (book: Book) => void;
  isWishlisted: boolean;
  currencySymbol?: string;
}

export const BookCard: React.FC<BookCardProps> = ({
  book,
  onOpenDetail,
  onReadSample,
  onAddToCart,
  onToggleWishlist,
  onPlayAudioSample,
  isWishlisted,
}) => {
  const { t, formatPrice, formatNumber } = useT();
  const discountPercent =
    book.originalPrice > book.price
      ? Math.round(((book.originalPrice - book.price) / book.originalPrice) * 100)
      : 0;

  return (
    <div className="group relative bg-white rounded-xl border border-gray-200/90 hover:border-gray-300 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col overflow-hidden">
      
      {/* Cover Image Container */}
      <div className="relative aspect-[3/4] bg-stone-100 overflow-hidden cursor-pointer">
        <img
          {...coverProps(book.coverImage, 240)}
          alt={book.title}
          onClick={() => onOpenDetail(book)}
          className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
          referrerPolicy="no-referrer"
        />

        {/* 3D Book spine shadow gradient */}
        <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/40 to-transparent pointer-events-none"></div>

        {/* Top Badges */}
        <div className="absolute top-2 left-2 flex flex-col gap-1 z-10">
          {discountPercent > 0 && (
            <span className="bg-indigo-600 text-white text-[11px] font-black px-2 py-0.5 rounded-sm shadow-xs uppercase tracking-wide">
              {book.price === 0 ? t('FREE') : t('-{percent}%', { percent: discountPercent })}
            </span>
          )}
          {book.isSample && (
            <span className="bg-white/90 text-slate-800 text-[10px] font-bold px-2 py-0.5 rounded-sm shadow-xs uppercase tracking-wide">
              {t('Sample title')}
            </span>
          )}
          {book.isBestseller && !discountPercent && !book.isSample && (
            <span className="bg-slate-900 text-white text-[10px] font-bold px-2 py-0.5 rounded-sm shadow-xs uppercase tracking-wide">
              {t('Bestseller')}
            </span>
          )}
        </div>

        {/* Wishlist toggle button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist(book);
          }}
          className={`absolute top-2 right-2 p-1.5 rounded-full backdrop-blur-md transition-all cursor-pointer z-10 ${
            isWishlisted
              ? 'bg-rose-600 text-white shadow-md'
              : 'bg-black/40 hover:bg-black/70 text-white'
          }`}
          title={isWishlisted ? t('Remove from wishlist') : t('Add to wishlist')}
        >
          <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-white' : ''}`} />
        </button>

        {/* Quick actions: on hover and keyboard focus; always shown on touch screens (no hover there). */}
        <div className="absolute inset-x-2 bottom-2 flex gap-1.5 z-10 translate-y-1 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100 motion-reduce:transition-none">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onReadSample(book);
            }}
            className="flex-1 py-1.5 px-2 bg-slate-900/90 hover:bg-slate-950 text-white text-xs font-semibold rounded-md flex items-center justify-center gap-1 backdrop-blur-xs transition-colors cursor-pointer"
            title={t('Read Free Preview in Browser')}
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-400" />
            <span>{t('Preview')}</span>
          </button>

          {/* Every book has a real audio sample (owner request 2026-11-16). */}
          {onPlayAudioSample && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onPlayAudioSample(book);
              }}
              className="py-1.5 px-2 bg-indigo-900/90 hover:bg-indigo-950 text-white text-xs font-semibold rounded-md flex items-center justify-center gap-1 backdrop-blur-xs transition-colors cursor-pointer"
              title={t('Listen to Audio Sample')}
              aria-label={t('Listen to an audio sample of {title}', { title: book.title })}
            >
              <Headphones className="w-3.5 h-3.5 text-indigo-300" />
            </button>
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              onAddToCart(book);
            }}
            className="py-1.5 px-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-md flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
            title={t('Add to Cart')}
            aria-label={t('Add {title} to the cart', { title: book.title })}
          >
            <ShoppingBag className="w-3.5 h-3.5 text-amber-300" />
          </button>
        </div>
      </div>

      {/* Book Metadata & Info */}
      <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2">
        <div>
          {/* Format & BooksAtlas Plus Pill */}
          <div className="flex flex-wrap items-center justify-between gap-x-1 text-[11px] font-medium text-slate-500 mb-1">
            <span className="flex items-center gap-1 text-slate-600">
              {book.format === 'audiobook' ? (
                <span className="flex items-center gap-0.5 text-indigo-700 font-semibold">
                  <Headphones className="w-3 h-3" /> {t('Audio')}
                </span>
              ) : book.format === 'bundle' ? (
                <span className="flex items-center gap-0.5 text-purple-700 font-semibold" title={t('eBook with a natural-voice audiobook')}><Headphones className="w-3 h-3" aria-hidden /> {t('eBook + Audio')}</span>
              ) : (
                <span className="flex items-center gap-0.5">
                  <BookOpen className="w-3 h-3 text-slate-400" /> {t('eBook')}
                </span>
              )}
            </span>

            {(book.printLinks?.amazon || book.printLinks?.lulu) && (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">{t('In print')}</span>
            )}
            {(book.isBookatlasPlus) && (
              <span className="flex items-center gap-0.5 text-indigo-700 font-bold bg-indigo-50 px-1.5 py-0.5 rounded-md text-[10px]">
                <Sparkles className="w-2.5 h-2.5 text-amber-500" /> {t('Plus')}
              </span>
            )}
          </div>

          {/* Title */}
          {/* A button inside the heading, so the book's page opens from the keyboard too (2026-11-28). */}
          <h3 className="font-serif font-bold text-slate-900 text-sm line-clamp-2 min-h-[2.5em] group-hover:text-indigo-600 transition-colors leading-tight">
            <button type="button" data-testid="book-card-title" data-book-id={book.id} title={book.title} onClick={(e) => { rememberOpener(e.currentTarget, book.id); onOpenDetail(book); }}
              className="cursor-pointer text-left rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
              {book.title}
            </button>
          </h3>

          {/* Author */}
          <p className="text-xs text-slate-600 font-medium truncate mt-0.5">
            {book.author}
          </p>

          {/* Rating: real reader reviews only; sample titles are labelled, never rated */}
          {isSampleTitle(book) ? (
            <p className="mt-1.5 text-[11px] font-semibold text-slate-500">{t('Sample title')}</p>
          ) : hasRealRating(book) ? (
            <div className="flex items-center gap-1 text-xs mt-1.5">
              <div className="flex items-center text-amber-500">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                <span className="font-bold ml-1 text-slate-900 text-[11px]">{formatNumber(book.rating, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
              </div>
              <span className="text-slate-500 text-[10px]">({book.reviewCount})</span>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">{t('New · no ratings yet')}</p>
          )}
        </div>

        {/* Price & Action */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-extrabold text-slate-950">
                {book.isSample ? <span className="text-xs font-semibold text-slate-500">{t('Not for sale')}</span> : book.availability === 'listed' ? <span className="text-xs font-semibold text-indigo-700">{t('Coming soon')}</span> : book.availability === 'elsewhere' ? <span className="text-xs font-semibold text-emerald-700">{t('Recommended')}</span> : book.price === 0 ? t('Free') : formatPrice(book.price)}
              </span>
              {book.originalPrice > book.price && !book.isSample && (
                <span className="text-xs text-slate-500 line-through">
                  {formatPrice(book.originalPrice)}
                </span>
              )}
            </div>
            {book.superPointsEarned > 0 && (
              <span className="text-[10px] text-emerald-700 font-medium flex items-center gap-0.5">
                <Sparkles className="w-2.5 h-2.5" /> {t('+{points} pts', { points: book.superPointsEarned })}
              </span>
            )}
          </div>

          <button
            onClick={() => onAddToCart(book)}
            className="p-1.5 text-slate-700 hover:text-white hover:bg-indigo-600 rounded-lg transition-colors border border-slate-200 hover:border-indigo-600 cursor-pointer"
            title={t('Add to Cart')}
            aria-label={t('Add {title} to the cart', { title: book.title })}
          >
            <ShoppingBag className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
