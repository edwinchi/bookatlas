import { coverProps } from '../utils/coverImage';
import React from 'react';
import { Sparkles, BookOpen, ShoppingBag, Award, Star, Compass, ArrowRight } from 'lucide-react';
import { Book } from '../types';
import { hasRealRating } from '../utils/ratings';
import { useT } from '../i18n';

interface FeaturedPromotionProps {
  featuredBook: Book;
  onOpenDetail: (book: Book) => void;
  onReadSample: (book: Book) => void;
  onAddToCart: (book: Book) => void;
  currencySymbol?: string;
}

export const PromotionalFeatureBanner: React.FC<FeaturedPromotionProps> = ({
  featuredBook,
  onOpenDetail,
  onReadSample,
  onAddToCart,
}) => {
  const { t, formatPrice, formatNumber } = useT();
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl border border-indigo-500/20 my-6">
      {/* Background glowing ambient elements */}
      <div className="absolute -right-20 -top-20 w-80 h-80 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none"></div>
      <div className="absolute left-1/3 -bottom-20 w-80 h-80 rounded-full bg-amber-500/10 blur-3xl pointer-events-none"></div>

      <div className="relative p-6 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
        {/* Left Book Cover 3D display */}
        <div className="md:col-span-4 flex justify-center">
          <div
            onClick={() => onOpenDetail(featuredBook)}
            className="relative cursor-pointer group w-44 sm:w-52 aspect-[3/4] rounded-xl overflow-hidden shadow-2xl transition-transform duration-300 group-hover:scale-105"
          >
            <img
              {...coverProps(featuredBook.coverImage, 300)}
              alt={featuredBook.title}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            {/* 3D Spine & Gloss Overlay */}
            <div className="absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-black/50 to-transparent pointer-events-none"></div>
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
            <span className="absolute bottom-3 left-3 bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-sm">
              {t('Spotlight of the Week')}
            </span>
          </div>
        </div>

        {/* Right Info & Actions */}
        <div className="md:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-indigo-500/30 text-indigo-300 text-xs font-bold px-3 py-1 rounded-full border border-indigo-400/30 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-400" />
              {t('Atlantean Globals Curated Selection • Zwolle')}
            </span>
            {hasRealRating(featuredBook) && (
              <div className="flex items-center text-amber-400 text-xs">
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                <span className="ml-1 font-bold">{formatNumber(featuredBook.rating)}</span>
                <span className="text-slate-400 ml-1">{t('({count} reviews)', { count: featuredBook.reviewCount })}</span>
              </div>
            )}
          </div>

          <h2
            className="text-2xl sm:text-4xl font-serif font-black text-white hover:text-amber-300 transition-colors leading-tight"
          ><button type="button" onClick={() => onOpenDetail(featuredBook)} className="cursor-pointer text-left rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">{featuredBook.title}</button></h2>

          <p className="text-sm text-indigo-200 font-semibold">
            {t('By {author} • {genre} • {pages} Pages', { author: featuredBook.author, genre: t(featuredBook.primaryGenre), pages: featuredBook.pageCount })}
          </p>

          <p className="text-xs sm:text-sm text-slate-300 line-clamp-3 leading-relaxed max-w-2xl">
            {featuredBook.synopsis}
          </p>

          {/* Price & Action Row */}
          <div className="pt-3 flex flex-wrap items-center gap-3">
            <div className="mr-4">
              <div className="text-xs text-slate-400">{t('Special Digital Price')}</div>
              <div className="text-2xl font-black text-white">
                {featuredBook.price === 0 ? t('FREE') : formatPrice(featuredBook.price)}
                {featuredBook.originalPrice > featuredBook.price && (
                  <span className="text-xs text-slate-400 line-through ml-2 font-normal">
                    {formatPrice(featuredBook.originalPrice)}
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={() => onAddToCart(featuredBook)}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold rounded-xl shadow-lg flex items-center gap-2 transition-all cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 text-amber-300" />
              <span>{t('Add to Cart')}</span>
            </button>

            <button
              onClick={() => onReadSample(featuredBook)}
              className="px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold rounded-xl border border-white/20 flex items-center gap-2 transition-all cursor-pointer backdrop-blur-sm"
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
              <span>{t('Read Free Sample')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const EditorialCuratorBlock: React.FC<{
  onExploreGenre: (genre: string) => void;
  onOpenMatchmaker: () => void;
}> = ({ onExploreGenre, onOpenMatchmaker }) => {
  const { t } = useT();
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 my-8">
      {/* Editorial 1: African Literary Renaissance & Afrofuturism */}
      <div className="bg-gradient-to-br from-amber-900/90 via-orange-950 to-slate-900 text-white p-5 rounded-2xl border border-amber-500/30 flex flex-col justify-between space-y-4 shadow-md hover:border-amber-400/50 transition-all">
        <div className="space-y-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 bg-amber-900/60 border border-amber-500/30 px-2.5 py-0.5 rounded-full flex items-center gap-1 w-fit">
            <span>🌍</span> {t('African Literary Renaissance')}
          </span>
          <h3 className="text-base font-serif font-extrabold text-white">
            {t('Dogon Astronomy, Afrofuturism & Pan-African Classics')}
          </h3>
          <p className="text-xs text-amber-100/80 leading-relaxed">
            {t('Explore ancient Timbuktu manuscripts, cosmic Dogon star voyages, and groundbreaking speculative fiction from visionary African writers.')}
          </p>
        </div>
        <button
          onClick={() => onExploreGenre('Afrofuturism & Speculative Fiction')}
          className="text-xs font-bold text-amber-300 hover:text-amber-200 flex items-center justify-between cursor-pointer pt-2 border-t border-white/10"
        >
          <span>{t('Explore African Literature')}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Editorial 2: Consciousness Community & Kemetic Sacred Wisdom */}
      <div className="bg-gradient-to-br from-emerald-950 via-teal-950 to-slate-900 text-white p-5 rounded-2xl border border-emerald-500/30 flex flex-col justify-between space-y-4 shadow-md hover:border-emerald-400/50 transition-all">
        <div className="space-y-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 bg-emerald-900/60 border border-emerald-500/30 px-2.5 py-0.5 rounded-full flex items-center gap-1 w-fit">
            <span>👁️</span> {t('Consciousness Community')}
          </span>
          <h3 className="text-base font-serif font-extrabold text-white">
            {t('Kemetic Science, Sacred Geometry & Quantum Awakening')}
          </h3>
          <p className="text-xs text-emerald-100/80 leading-relaxed">
            {t("Delve into the 42 Laws of Ma'at, Hermetic universal principles, bio-resonance, and mind mastery for higher sovereign living.")}
          </p>
        </div>
        <button
          onClick={() => onExploreGenre('Kemetic Science & Sacred Geometry')}
          className="text-xs font-bold text-emerald-300 hover:text-emerald-200 flex items-center justify-between cursor-pointer pt-2 border-t border-white/10"
        >
          <span>{t('Explore Consciousness Texts')}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Editorial 3: BooksAtlas Matchmaker */}
      <div className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white p-5 rounded-2xl border border-indigo-500/30 flex flex-col justify-between space-y-4 shadow-md hover:border-indigo-400/50 transition-all">
        <div className="space-y-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 bg-indigo-800/80 px-2.5 py-0.5 rounded-full flex items-center gap-1 w-fit">
            <Sparkles className="w-3 h-3 text-amber-400" />
            {t('Reading Intelligence')}
          </span>
          <h3 className="text-base font-serif font-extrabold text-white">
            {t('BooksAtlas Matchmaker')}
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            {t('Tell us your mood or the question on your mind, and we suggest books that match your growth, your favourite atmosphere or your philosophical questions.')}
          </p>
        </div>
        <button
          onClick={onOpenMatchmaker}
          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center justify-between cursor-pointer transition-colors shadow-sm"
        >
          <span>{t('Open the Matchmaker')}</span>
          <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
        </button>
      </div>

      {/* Editorial 4: BooksAtlas Plus Unlimited */}
      <div className="bg-gradient-to-br from-purple-500/10 via-purple-100/40 to-white p-5 rounded-2xl border border-purple-200/80 flex flex-col justify-between space-y-4">
        <div className="space-y-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-800 bg-purple-200/60 px-2.5 py-0.5 rounded-full">
            {t('Subscription Freedom')}
          </span>
          <h3 className="text-base font-serif font-extrabold text-slate-900">
            {t('BooksAtlas Plus (coming soon)')}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {t('Unlimited reading & listening across all screens and e-Ink devices with full offline eReader support.')}
          </p>
        </div>
        <button
          onClick={() => onExploreGenre('All Genres')}
          className="text-xs font-bold text-purple-900 hover:text-purple-700 flex items-center justify-between cursor-pointer pt-2 border-t border-purple-100"
        >
          <span>{t('Browse Plus Catalog')}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
