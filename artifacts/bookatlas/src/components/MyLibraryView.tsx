import { coverProps } from '../utils/coverImage';
import { isNarrated } from '../audioEdition';
import { libraryStats } from '../libraryStats';
import React, { useState, useEffect } from 'react';
import { useAccount } from '../auth/AuthContext';
import { 
  BookOpen, 
  Flame, 
  Trophy, 
  CheckCircle, 
  Clock, 
  Star, 
  Play, 
  Trash2, 
  ShoppingBag, 
  Heart,
  Headphones,
  Sparkles,
  FileDown,
  DownloadCloud,
  CheckCircle2,
  HardDriveDownload,
  Wifi,
  WifiOff,
  Layers,
  ArrowRight,
  Receipt,
  TrendingUp,
  Award
} from 'lucide-react';
import { OfflineShelf } from './reader/OfflineShelf';
import { UserLibraryItem, Book } from '../types';
import { exportUserLibraryPDF } from '../utils/exportLibraryPdf';
import { OrdersPanel, ORDERS_SECTION_ID } from './AccountInvoices';
import { useT, rich } from '../i18n';
import { wishlistShareUrl } from './share/shareLinks';

interface MyLibraryViewProps {
  library: UserLibraryItem[];
  wishlist: Book[];
  onOpenReader: (item: UserLibraryItem) => void;
  /** Opens the book with its narration playing in the pop-up player (narrated books). */
  onListen?: (item: UserLibraryItem) => void;
  onOpenBookDetail: (book: Book) => void;
  onRemoveFromLibrary: (bookId: string) => void;
  onRemoveFromWishlist: (bookId: string) => void;
  onAddToCart: (book: Book) => void;
  onExploreStore: () => void;
  /** Not used any more: the site language (useT) decides. */
  language?: 'en' | 'nl';
  userEmail?: string;
  userName?: string;
  initialTab?: 'reading' | 'wishlist';
}

export const MyLibraryView: React.FC<MyLibraryViewProps> = ({
  library,
  onListen,
  wishlist,
  onOpenReader,
  onOpenBookDetail,
  onRemoveFromLibrary,
  onRemoveFromWishlist,
  onAddToCart,
  onExploreStore,
  userEmail = '',
  userName = 'Reader',
  initialTab = 'reading',
}) => {
  const { account } = useAccount();
  const storagePrefix = `bookatlas:account:${account?.id || 'guest'}:`;
  const { t, tn, lang, formatPrice } = useT();
  const [activeTab, setActiveTab] = useState<'reading' | 'all' | 'finished' | 'wishlist'>(initialTab);
  const [shareNote, setShareNote] = useState('');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfSuccessBanner, setPdfSuccessBanner] = useState(false);
  const [libraryNotice, setLibraryNotice] = useState('');
  
  // Dynamic Reading Stats
  const currentlyReading = library.filter((item) => !item.finished && item.progressPercent < 100);
  const finishedBooks = library.filter((item) => item.finished || item.progressPercent >= 100);
  const totalHighlightsCount = library.reduce((sum, item) => sum + (item.highlights?.length || 0), 0);
  const { completedBooks, totalReadingHours, recordedStreakDays: readingStreakDays } = libraryStats(library);

  const handleExportPDF = async () => {
    setIsExportingPdf(true);
    setLibraryNotice('');
    try {
      await exportUserLibraryPDF({
        userEmail, userName, streakDays: readingStreakDays, totalReadingHours,
        booksCompleted: completedBooks, totalShelfCount: library.length,
        libraryItems: library, wishlistItems: wishlist, highlightsCount: totalHighlightsCount,
      }, lang === 'nl' ? 'nl' : 'en');
      setPdfSuccessBanner(true);
      setTimeout(() => setPdfSuccessBanner(false), 5000);
    } catch {
      setLibraryNotice(t('PDF download failed. Please try again.'));
    } finally { setIsExportingPdf(false); }
  };

  const getFilteredItems = () => {
    switch (activeTab) {
      case 'reading':
        return currentlyReading;
      case 'finished':
        return finishedBooks;
      case 'all':
        return library;
      default:
        return library;
    }
  };

  const filteredItems = getFilteredItems();

  // Arriving from "Orders & invoices" in the account bar (/user-portal#orders-and-invoices).
  useEffect(() => {
    if (window.location.hash === `#${ORDERS_SECTION_ID}`) {
      const timer = window.setTimeout(() => document.getElementById(ORDERS_SECTION_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, []);

  return (
    <div className="space-y-8 animate-fadeIn">
      
      {libraryNotice && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">{libraryNotice}</p>}
      {/* Offline reading (phase 11): books saved on this device, readable with no connection. */}
      <OfflineShelf onOpen={(b) => { const item = library.find((i) => i.book.id === b.id); if (item) onOpenReader(item); else onOpenBookDetail(b.book as Book); }} />
      {/* PDF Success Alert Banner */}
      {pdfSuccessBanner && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-950">{t('Library reading report generated and downloaded successfully!')}</p>
              <p className="text-xs text-emerald-700">{t('Official reader manifest & reading stats downloaded as PDF.')}</p>
            </div>
          </div>
          <button 
            onClick={() => setPdfSuccessBanner(false)}
            className="text-xs text-emerald-700 hover:text-emerald-950 font-bold underline cursor-pointer"
          >
            {t('Dismiss')}
          </button>
        </div>
      )}

      {/* Reading Goal & Stats Hero Banner */}
      <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-800">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-amber-400 text-slate-950 text-xs font-extrabold px-3 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                {t('My Digital Bookshelf')}
              </span>
              <span className="text-xs text-slate-400 font-medium">
                {t('{email} • Saved in this browser', { email: userEmail })}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-serif font-extrabold text-white leading-tight">
              {t('Your Personal Digital Library')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
              {t('Your bookshelf and reading progress are saved for this account in this browser. Other devices have their own local library.')}
            </p>

            {/* Reading Challenge 2026 Progress */}
            <div className="pt-1 max-w-md bg-white/5 p-4 rounded-2xl border border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs font-bold text-slate-200 mb-2">
                <span className="flex items-center gap-1.5 text-amber-300">
                  <Trophy className="w-4 h-4" /> {t('2026 Reading Challenge')}
                </span>
                <span>{t('{count} of 20 books', { count: completedBooks })}</span>
              </div>
              <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden border border-white/10">
                <div 
                  className="h-full bg-gradient-to-r from-amber-400 via-rose-500 to-indigo-500 rounded-full transition-all duration-500" 
                  style={{ width: `${Math.min(100, Math.round(((completedBooks) / 20) * 100))}%` }}
                ></div>
              </div>
            </div>

            {/* Action Bar: orders and Export PDF */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a href={`#${ORDERS_SECTION_ID}`}
                onClick={(e) => { e.preventDefault(); document.getElementById(ORDERS_SECTION_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); history.replaceState(null, '', `#${ORDERS_SECTION_ID}`); }}
                className="px-4 py-2.5 bg-white/10 hover:bg-white/15 text-white border border-white/15 font-bold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer">
                <Receipt className="w-4 h-4" aria-hidden />
                <span>{t('Orders & invoices')}</span>
              </a>
              <button
                onClick={handleExportPDF}
                disabled={isExportingPdf}
                className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
                title={t('Download a beautifully formatted personal reading log, active progress, and shelf manifest in PDF')}
              >
                {isExportingPdf ? (
                  <span className="flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-950 border-t-transparent animate-spin"></span>
                    <span>{t('Generating PDF...')}</span>
                  </span>
                ) : (
                  <>
                    <FileDown className="w-4 h-4" />
                    <span>{t('Export Library Report (PDF)')}</span>
                  </>
                )}
              </button>


            </div>
          </div>

          {/* Right Reading Stats Grid */}
          <div className="lg:col-span-5 grid grid-cols-3 gap-3 bg-slate-950/80 p-5 rounded-2xl border border-white/10 text-center">
            <div className="space-y-1.5 p-2">
              <div className="flex items-center justify-center text-amber-400">
                <Flame className="w-5 h-5 fill-amber-400" />
              </div>
              <div className="text-2xl font-extrabold text-white">{readingStreakDays}</div>
              <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">{t('Recorded reading streak')}</p>
            </div>

            <div className="space-y-1.5 p-2 border-x border-white/10">
              <div className="flex items-center justify-center text-indigo-400">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="text-2xl font-extrabold text-white">{library.length}</div>
              <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">{t('Titles')}</p>
            </div>

            <div className="space-y-1.5 p-2">
              <div className="flex items-center justify-center text-emerald-400">
                <Clock className="w-5 h-5" />
              </div>
              <div className="text-2xl font-extrabold text-white">{t('{hours}h', { hours: totalReadingHours })}</div>
              <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">{t('Total Read Time')}</p>
            </div>
          </div>

        </div>
      </div>

      {/* Purchases: the same orders as "Orders & invoices" in the account bar */}
      <section id={ORDERS_SECTION_ID} aria-labelledby="shelf-orders-title" className="scroll-mt-24 rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-indigo-50/40 p-5 sm:p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="shelf-orders-title" className="flex items-center gap-2 font-serif text-xl font-extrabold text-slate-950">
              <Receipt className="h-5 w-5 text-indigo-600" aria-hidden />{t('Orders & invoices')}
            </h2>
            <p className="mt-1 text-xs text-slate-600">{rich(t('Bought eBooks open in full on every device you sign in on. Download VAT invoices and request a refund within 14 days. <0>Refund Policy</0>'), [(c) => <a href={`${import.meta.env.BASE_URL}refunds`} className="font-semibold text-indigo-700 underline">{c}</a>])}</p>
          </div>
        </div>
        <OrdersPanel active wide />
      </section>

      {/* Library Navigation & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <button
            onClick={() => setActiveTab('reading')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'reading'
                ? 'bg-slate-950 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-4 h-4 text-amber-400" />
            <span>{t('Currently Reading ({count})', { count: currentlyReading.length })}</span>
          </button>

          <button
            onClick={() => setActiveTab('all')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'all'
                ? 'bg-slate-950 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4 text-indigo-400" />
            <span>{t('All Bookshelf ({count})', { count: library.length })}</span>
          </button>

          <button
            onClick={() => setActiveTab('finished')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'finished'
                ? 'bg-slate-950 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            <span>{t('Finished Books ({count})', { count: finishedBooks.length })}</span>
          </button>

          <button
            onClick={() => setActiveTab('wishlist')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'wishlist'
                ? 'bg-slate-950 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Heart className="w-4 h-4 text-rose-400" />
            <span>{t('Wishlist ({count})', { count: wishlist.length })}</span>
          </button>
        </div>

        <button
          onClick={onExploreStore}
          className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1.5 cursor-pointer py-1.5 px-3 rounded-lg hover:bg-indigo-50 transition-colors"
        >
          <span>{t('Discover More Books')}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Tab Content */}
      {activeTab === 'wishlist' && wishlist.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-xs text-rose-950">
          <span>{t('Share your wishlist: friends and family see these books, no account needed. Only your first name is in the link.')}</span>
          <button type="button" data-testid="share-wishlist" onClick={async () => {
            const url = wishlistShareUrl(wishlist.map((b) => b.id), account?.name ?? '');
            try { if (navigator.share) { await navigator.share({ title: t('My BooksAtlas wishlist'), url }); return; } } catch { return; }
            try { await navigator.clipboard.writeText(url); setShareNote(t('Link copied. Paste it in a message.')); } catch { setShareNote(url); }
          }} className="cursor-pointer rounded-full bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700">{t('Share my wishlist')}</button>
          {shareNote && <p role="status" className="w-full break-all font-semibold">{shareNote}</p>}
        </div>
      )}
      {activeTab === 'wishlist' ? (
        wishlist.length === 0 ? (
          <div className="text-center py-16 bg-slate-50 rounded-3xl border border-dashed border-slate-300">
            <Heart className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-serif font-bold text-slate-900 mb-1">{t('Your wishlist is empty')}</h3>
            <p className="text-xs text-slate-500 mb-5">{t('Save interesting titles while browsing the catalog.')}</p>
            <button
              onClick={onExploreStore}
              className="px-5 py-2.5 bg-slate-950 text-white text-xs font-bold rounded-xl shadow hover:bg-slate-800 cursor-pointer"
            >
              {t('Browse Bookstore')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {wishlist.map((book) => (
              <div
                key={book.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div 
                    onClick={() => onOpenBookDetail(book)}
                    className="aspect-[2/3] w-full rounded-xl overflow-hidden mb-3 bg-slate-100 cursor-pointer relative group"
                  >
                    <img 
                      {...coverProps(book.coverImage, 160)} 
                      alt={book.title} 
                      referrerPolicy="no-referrer" 
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <h3 
                    className="font-serif font-bold text-slate-900 text-sm line-clamp-1 hover:text-indigo-600"
                  ><button type="button" onClick={() => onOpenBookDetail(book)} className="cursor-pointer text-left rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">{book.title}</button></h3>
                  <p className="text-xs text-slate-500">{book.author}</p>
                  <p className="text-xs font-bold text-slate-900 mt-1">{formatPrice(book.price)}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 mt-3">
                  <button
                    onClick={() => onAddToCart(book)}
                    className="flex-1 py-2 bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
                    <span>{t('Add to Cart')}</span>
                  </button>
                  <button
                    onClick={() => onRemoveFromWishlist(book.id)}
                    className="p-2 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-slate-100 cursor-pointer"
                    title={t('Remove')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        filteredItems.length === 0 ? (
          <div className="text-center py-16 bg-slate-50 rounded-3xl border border-dashed border-slate-300">
            <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-serif font-bold text-slate-900 mb-1">
              {activeTab === 'reading'
                ? t('No active books being read right now')
                : activeTab === 'finished'
                ? t('No finished books yet')
                : t('Your bookshelf is empty')}
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              {t('Explore the eBooks and audiobooks in our store and add them to your shelf.')}
            </p>
            <button
              onClick={onExploreStore}
              className="px-5 py-2.5 bg-slate-950 text-white text-xs font-bold rounded-xl shadow hover:bg-slate-800 cursor-pointer"
            >
              {t('Discover Titles in Store')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => (
              <div
                key={item.book.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div className="flex gap-4">
                  <div 
                    onClick={() => onOpenReader(item)}
                    className="w-24 h-36 flex-shrink-0 rounded-xl overflow-hidden bg-slate-100 cursor-pointer shadow-sm relative group"
                  >
                    <img
                      {...coverProps(item.book.coverImage, 160)}
                      alt={item.book.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Play className="w-7 h-7 text-white fill-white" />
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md">
                          {item.format === 'audiobook' ? t('Audiobook') : 'EPUB3'}
                        </span>
                        {item.finished && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md flex items-center gap-1">
                            <CheckCircle className="w-3 h-3" /> {t('Finished')}
                          </span>
                        )}
                      </div>

                      <h3 
                        className="font-serif font-bold text-slate-900 text-sm line-clamp-1 hover:text-indigo-600"
                      ><button type="button" onClick={() => onOpenBookDetail(item.book)} className="cursor-pointer text-left rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">{item.book.title}</button></h3>
                      <p className="text-xs text-slate-500 font-medium truncate">{item.book.author}</p>
                    </div>

                    {/* Progress Bar */}
                    <div className="pt-2 space-y-1">
                      <div className="flex justify-between text-xs font-bold text-slate-700">
                        <span>{item.finished ? t('{percent}% Done', { percent: item.progressPercent }) : t('{percent}% Read', { percent: item.progressPercent })}</span>
                        <span className="text-[11px] text-slate-400 font-normal">
                          {t('Ch. {current} of {total}', { current: item.currentChapterIndex + 1, total: item.book.sampleChapters?.length || 4 })}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            item.progressPercent >= 100 ? 'bg-emerald-500' : 'bg-indigo-600'
                          }`}
                          style={{ width: `${item.progressPercent}%` }}
                        ></div>
                      </div>
                    </div>

                    {item.highlights && item.highlights.length > 0 && (
                      <p className="text-[11px] text-amber-700 pt-1 font-medium flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> {tn(item.highlights.length, '{n} saved insights', '{n} saved insights')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions Bottom */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2 mt-4">
                  <button
                    onClick={() => onOpenReader(item)}
                    className="flex-1 py-2.5 px-4 bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                    <span>{item.progressPercent > 0 ? t('Continue Reading') : t('Start Reading')}</span>
                  </button>
                  {onListen && isNarrated(item.book) && (
                    <button
                      type="button"
                      onClick={() => onListen(item)}
                      aria-label={t('Listen to {title}', { title: item.book.title })}
                      className="py-2.5 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Headphones className="w-3.5 h-3.5" />
                      <span>{t('Listen')}</span>
                    </button>
                  )}

                  <button
                    onClick={() => onRemoveFromLibrary(item.book.id)}
                    className="p-2.5 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                    title={t('Remove from Shelf')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

    </div>
  );
};
