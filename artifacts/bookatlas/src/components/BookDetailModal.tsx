import { authorPath } from './AuthorProfileModal';
import { ReviewsPanel, Stars } from './ebook/ReviewsPanel';
import { coverProps } from '../utils/coverImage';
import { isSampleTitle } from '../utils/ratings';
import React, { useEffect, useMemo, useState } from 'react';
import { readingLevel } from './reading/readingLevel';
import { openEnquiry } from './StartBookDialog';
import * as Tabs from '@radix-ui/react-tabs';
import * as RadioGroup from '@radix-ui/react-radio-group';
import * as ScrollArea from '@radix-ui/react-scroll-area';
import { AppModal } from './ui/app-modal';
import { X, Star, BookOpen, ShoppingBag, Heart, Headphones, ShieldCheck, Globe, Calendar, FileText, Building, Sparkles, Check, MessageSquare, ThumbsUp, BrainCircuit, Wand2, BookmarkCheck, ExternalLink, Lock, PlayCircle, Share2 } from 'lucide-react';
import { ShareBookDialog } from './share/ShareDialog';
import { Link } from 'wouter';
import { PLUS_DAYS, PLUS_PRICE, plusOpensAudio, plusOpensBook } from './plus/plus';
import { Book } from '../types';
import { ReaderPublicationAccess } from './publishing/ReaderPublicationAccess';
import { useAccount } from '../auth/AuthContext';
import { audioOnSale, audioProductOf, isNarrated } from '../audioEdition';
import { NaturalVoiceInfo } from './ebook/NaturalVoiceInfo';
import { useT, rich } from '../i18n';
import { tk } from '../i18n/core';

/** Moods of the AI teaser; the value is sent to the server, the label is shown. */
/** The narrator of a natural audiobook is stored as "Sulafat (BooksAtlas natural voice)"; the label is translated. */
const NATURAL_VOICE = / \(BooksAtlas natural voice\)$/;
const VIBE_LABELS = { cinematic: tk('mood::cinematic'), suspense: tk('mood::suspense'), bedtime: tk('mood::bedtime') } as const;

interface BookDetailModalProps {
  book: Book | null;
  onClose: () => void;
  onReadSample: (book: Book) => void;
  /** Opens the reader with the narration already playing in the pop-up player (owner request 2026-11-22). */
  onListen?: (book: Book) => void;
  /** Bought by this account (TASK-0004): the whole book opens in the reader. */
  owned?: boolean;
  /** Bought the natural audiobook add-on (cycle 9). */
  ownsAudio?: boolean;
  /** The reader has a running Plus Unlimited membership. */
  unlimited?: boolean;
  onAddToCart: (book: Book) => void;
  onToggleWishlist: (book: Book) => void;
  onPlayAudioSample: (book: Book) => void;
  isWishlisted: boolean;
  currencySymbol?: string;
  hasAiAccess?: boolean;
  onRequireAiAccess?: (featureTitle: string, featureDescription: string, action: () => void) => void;
}

export const BookDetailModal: React.FC<BookDetailModalProps> = (props) => {
  if (!props.book) return null;
  return <BookDetailContent {...props} book={props.book} />;
};

/**
 * A recommended book (availability 'elsewhere', 2026-12-04): not sold on BooksAtlas. Instead of formats and a price,
 * where to get it: Amazon, Lulu and a free online eBook, for the edition named. Links open in a new tab.
 */
const ElsewhereLinks: React.FC<{ book: Book; isWishlisted: boolean; onToggleWishlist: (book: Book) => void }> = ({ book, isWishlisted, onToggleWishlist }) => {
  const { t } = useT();
  const e = book.elsewhere ?? {};
  const shops = [
    // The author's or publisher's own page (MINESEC school books, 2026-12-22).
    e.website ? { href: e.website, label: t('Get it from {source}', { source: e.websiteLabel || e.publisherName || t('the publisher') }) } : null,
    e.amazon ? { href: e.amazon, label: t('Buy on Amazon') } : null,
    e.lulu ? { href: e.lulu, label: t('Buy on Lulu') } : null,
    e.ebook ? { href: e.ebook, label: e.ebookSource ? t('Read free online at {source}', { source: e.ebookSource }) : t('Read the eBook online') } : null,
  ].filter((s): s is { href: string; label: string } => !!s);
  const [first, ...rest] = shops;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs font-bold uppercase tracking-wider text-slate-500">
        <span>{t('Where to get it')}</span>
        <span className="text-emerald-700 font-semibold lowercase flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> {t('Recommended by BooksAtlas')}</span>
      </div>
      {e.edition && <p className="text-xs text-slate-600">{t('Edition: {edition}', { edition: e.edition })}</p>}
      {!shops.length && e.publisherName && <p className="text-sm text-slate-700">{t('Available from the publisher, {publisher}, and from bookshops.', { publisher: e.publisherName })}</p>}
      <div className="pt-1 flex items-center gap-3">
        {first && (
          <a href={first.href} target="_blank" rel="noopener noreferrer"
            className="flex-1 py-3 px-5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-md transition-colors">
            <ExternalLink className="w-4 h-4 text-amber-300" aria-hidden /><span>{first.label}</span>
          </a>
        )}
        <button onClick={() => onToggleWishlist(book)} title={isWishlisted ? t('Saved to Wishlist') : t('Add to Wishlist')}
          className={`p-3 rounded-xl border transition-colors cursor-pointer ${isWishlisted ? 'bg-rose-50 border-rose-300 text-rose-600' : 'border-slate-300 text-slate-700 hover:bg-slate-100'}`}>
          <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-rose-600' : ''}`} />
        </button>
      </div>
      {rest.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {rest.map((s) => (
            <a key={s.href} href={s.href} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-indigo-400 hover:bg-indigo-50">
              {s.label} <ExternalLink className="h-3.5 w-3.5 text-slate-400" aria-hidden />
            </a>
          ))}
        </div>
      )}
      <p className="text-[11px] text-slate-500">{t('BooksAtlas does not sell this book and earns nothing from these links.')}</p>
    </>
  );
};

const BookDetailContent: React.FC<BookDetailModalProps & { book: Book }> = ({
  book,
  onClose,
  onReadSample,
  onListen,
  owned = false,
  ownsAudio: boughtAudio = false,
  unlimited = false,
  onAddToCart,
  onToggleWishlist,
  onPlayAudioSample,
  isWishlisted,
  hasAiAccess = true,
  onRequireAiAccess,
}) => {
  const publicationId = (book as Book & { publicationId?: string }).publicationId;
  const isGenerated = !!publicationId;
  // Prepared eBooks (TASK-0003): everyone gets the preview; free books open in full for signed-in readers. No ratings until real readers leave them.
  const prepared = !!book.hasReaderContent;
  // Listed, not yet on sale: the wishlist instead of the cart.
  const comingSoon = book.availability === 'listed' && !prepared;
  // Recommended, sold by other shops: links instead of formats and a price.
  const recommended = book.availability === 'elsewhere' && !prepared;
  // Only real reviews (TASK-0009): demo titles and books without reviews show no rating at all.
  const unrated = isGenerated || !prepared || !book.reviewCount;
  const readsFree = prepared && book.price === 0;
  // Open through Plus Unlimited, without owning it: the book can still be bought to keep.
  const inMembership = unlimited && !owned && plusOpensBook(book);
  const ownsAudio = boughtAudio || (unlimited && plusOpensAudio(book));
  const opensInFull = prepared && (readsFree || owned || inMembership);
  // Cycle 9: a narrated book is sold with its natural audiobook included, or with the audiobook as an add-on.
  const narrated = isNarrated(book);
  const audioAddOn = audioOnSale(book);
  const audioPrice = book.audioPrice ?? 0;
  const { t, tn, formatPrice, formatNumber, formatDate } = useT();
  // Release dates are stored in English ("December 3, 2026"); shown in the reader's language when they parse.
  const releaseDate = book.publishDate && !/^\d{4}$/.test(book.publishDate.trim()) && !Number.isNaN(Date.parse(book.publishDate)) ? formatDate(book.publishDate, { day: 'numeric', month: 'long', year: 'numeric' }) : book.publishDate;
  const audioHours = book.audioDurationMinutes ? (book.audioDurationMinutes >= 90 ? t('{hours} hours', { hours: formatNumber(Math.round(book.audioDurationMinutes / 6) / 10) }) : t('{minutes} min', { minutes: book.audioDurationMinutes })) : '';
  const money = (n: number) => (n === 0 ? t('Free') : formatPrice(n));
  const oneDecimal = (n: number) => formatNumber(Number(n.toFixed(1)), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const { account, requireSignIn } = useAccount();
  const openFullBook = () => { if (account) onReadSample(book); else requireSignIn('reading the full book'); };

  // Reading level (Curriculum Intelligence Layer): estimated from the free preview's own text.
  const level = useMemo(() => readingLevel((book.sampleChapters ?? []).flatMap((c) => c.content ?? []), book.language), [book.sampleChapters, book.language]);
  const [activeTab, setActiveTab] = useState<'overview' | 'ai_summary' | 'reviews' | 'author'>('overview');
  const [sharing, setSharing] = useState(false);
  /** The book's real chapter titles (prepared books), for "Sample excerpt included". */
  const [outline, setOutline] = useState<{ title: string; subtitle: string | null; preview: boolean }[] | null>(null);
  useEffect(() => {
    if (!book.hasReaderContent) return;
    let cancelled = false;
    fetch(`/api/book-outline/${encodeURIComponent(book.id)}`).then((r) => (r.ok ? r.json() : null))
      .then((r) => { if (!cancelled && r?.chapters) setOutline(r.chapters); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [book.id, book.hasReaderContent]);
  const [selectedFormat, setSelectedFormat] = useState<'ebook' | 'audiobook'>('ebook');
  /** What "Buy" adds when the audiobook is chosen: the add-on, plus the eBook unless it is owned or free. */
  const buysAudio = narrated && audioAddOn && !ownsAudio && selectedFormat === 'audiobook';
  const buyAudio = () => { if (!owned && !readsFree) onAddToCart(book); onAddToCart(audioProductOf(book)); };
  const audioTotal = (owned || readsFree ? 0 : book.price) + audioPrice;
  const [aiSummary, setAiSummary] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [previewVibe, setPreviewVibe] = useState<'cinematic' | 'bedtime' | 'suspense'>('cinematic');
  const [generatedPreview, setGeneratedPreview] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const discountPercent =
    book.originalPrice > book.price
      ? Math.round(((book.originalPrice - book.price) / book.originalPrice) * 100)
      : 0;

  // Load AI Summary
  const fetchAISummary = async () => {
    if (aiSummary) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await fetch('/api/ai/book-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ book })
      });
      if (res.ok) {
        const data = await res.json();
        setAiSummary(data.data);
      } else {
        throw new Error(res.status === 401 ? 'Sign in to get the book in 5 minutes.' : 'The AI briefing could not be made right now.');
      }
    } catch (e) {
      // Never invented text presented as AI analysis: say it failed and offer a retry.
      setAiError(e instanceof Error && e.message.startsWith('Sign in') ? t('Sign in to get the book in 5 minutes.') : t('The 5-minute summary could not be made right now. Please try again in a moment.'));
    } finally {
      setAiLoading(false);
    }
  };

  const changeTab = (value: string) => {
    const tab = value as typeof activeTab;
    if (tab !== 'ai_summary') { setActiveTab(tab); return; }
    const openAiSummary = () => { setActiveTab('ai_summary'); void fetchAISummary(); };
    // Visitors stay on the book: the tab explains and offers sign-in (back to this book).
    if (!account) { setActiveTab('ai_summary'); return; }
    if (hasAiAccess || !onRequireAiAccess) openAiSummary();
    else onRequireAiAccess(t('The book in 5 minutes'), t('A 5-minute summary, the key themes and a short story preview of this book.'), openAiSummary);
  };

  // Generate dynamic custom story preview
  const handleGenerateStoryPreview = async () => {
    setPreviewLoading(true);
    try {
      const res = await fetch('/api/ai/generate-story-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookTitle: book.title,
          genre: book.primaryGenre,
          mood: previewVibe,
        })
      });
      if (res.ok) {
        const data = await res.json();
        setGeneratedPreview(data.preview || t('Story intro generated.'));
      } else {
        throw new Error('Fallback needed');
      }
    } catch {
      setGeneratedPreview(t('"The air in the canal-side library was cool and scented with old parchment. When the clock struck midnight, the true manuscript began to reveal its hidden text..." (Dynamic {mood} preview for {title})', { mood: t(VIBE_LABELS[previewVibe]), title: book.title }));
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <AppModal onClose={onClose} label={book.title} overlayClassName="z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6 animate-fade-in motion-reduce:animate-none">
      <div 
        className="relative w-full max-w-4xl bg-white shadow-2xl overflow-hidden flex flex-col h-[100dvh] sm:h-auto sm:my-auto sm:max-h-[92vh] sm:rounded-3xl sm:border sm:border-slate-200 animate-sheet-up sm:animate-none motion-reduce:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar with close button */}
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md pl-4 pr-2 sm:px-6 py-2 sm:py-3.5 pt-[max(0.5rem,env(safe-area-inset-top))] border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-500">
            <span className="hidden shrink-0 sm:inline">{t(book.primaryGenre)}</span>
            <span className="hidden sm:inline" aria-hidden>/</span>
            <span className="text-slate-900 font-bold truncate">{book.title}</span>
          </div>
          <button
            onClick={onClose}
            aria-label={t('Close')}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Scrollable */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-8 space-y-6 sm:space-y-8">
          
          {/* Main Book Hero Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8">
            
            {/* Left: 3D Book Cover & Media Buttons */}
            <div className="md:col-span-4 flex flex-col items-center">
              <div className="relative w-44 sm:w-56 aspect-[2/3] rounded-r-xl rounded-l-xs overflow-hidden shadow-xl border-r-2 border-t border-b border-slate-200 group">
                <img
                  {...coverProps(book.coverImage, 380)}
                  alt={book.title}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
                {/* Spine gradient */}
                <div className="absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-black/40 to-transparent pointer-events-none"></div>

                {discountPercent > 0 && (
                  <span className="absolute top-2 left-2 bg-indigo-600 text-white text-xs font-black px-2 py-0.5 rounded-md shadow-xs">
                    {t('-{percent}%', { percent: discountPercent })}
                  </span>
                )}
              </div>

              {/* Instant Preview Buttons below cover */}
              <div className="w-full mt-4 space-y-2">
                {(!recommended || book.elsewhere?.ebook) && <button
                  onClick={() => (recommended ? window.open(book.elsewhere!.ebook!, '_blank', 'noopener,noreferrer') : onReadSample(book))}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-950 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-amber-400" />
                  <span>{recommended ? t('Read the eBook online') : opensInFull && account ? t('Open the Book') : prepared ? t('Read & Listen to the Free Preview') : t('Read Free Instant Sample')}</span>
                </button>}

                {/* Share and invite (phase 10): send the book to a friend. */}
                <button type="button" onClick={() => setSharing(true)} data-testid="share-book-button"
                  className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer">
                  <Share2 className="w-4 h-4 text-indigo-600" aria-hidden /><span>{t('Share with a friend')}</span>
                </button>
                <ShareBookDialog book={{ id: book.id, title: book.title, author: book.author }} open={sharing} onOpenChange={setSharing} />

                {/* Owner request 2026-11-16: every book has a real audio sample, for everyone (recommended books have no text to read). */}
                {!recommended && (
                  <button
                    onClick={() => (narrated ? (onListen ?? onReadSample)(book) : onPlayAudioSample(book))}
                    className="w-full py-2.5 px-4 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Headphones className="w-4 h-4 text-indigo-600" />
                    <span>{narrated ? (ownsAudio || (opensInFull && !audioAddOn) ? t('Listen to the audiobook') : t('Listen to the narrated preview')) : t('Listen to Audio Sample')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right: Book Details & Purchase Panel */}
            <div className="md:col-span-8 flex flex-col justify-between space-y-4">
              <div>
                {/* Badges */}
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  {book.isBestseller && !isSampleTitle(book) && (
                    <span className="bg-slate-900 text-white text-xs font-bold px-2.5 py-0.5 rounded-md uppercase tracking-wide">
                      {t('#1 Bestseller')}
                    </span>
                  )}
                  {(book.isBookatlasPlus) && (
                    <span className="bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold px-2.5 py-0.5 rounded-md flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-500" /> {t('BooksAtlas Plus Eligible')}
                    </span>
                  )}
                  {book.isSample && (
                    <span className="bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold px-2.5 py-0.5 rounded-md uppercase tracking-wide">{t('Sample title · not for sale')}</span>
                  )}
                  {recommended && (
                    <span className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-md uppercase tracking-wide">{t('Recommended by BooksAtlas')}</span>
                  )}
                  {book.availability === 'listed' && (
                    <span className="bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold px-2.5 py-0.5 rounded-md uppercase tracking-wide">{t('Coming soon to BooksAtlas')}</span>
                  )}
                  {prepared && book.isNewRelease && (
                    <span className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-md uppercase tracking-wide">{t('New release')}</span>
                  )}
                  {isGenerated ? (
                    <span className="text-xs text-violet-800 bg-violet-50 border border-violet-200 font-bold px-2 py-0.5 rounded-md">{t('AI-assisted short edition')}</span>
                  ) : book.isbn ? (
                    <span className="text-xs text-slate-500 font-medium">{t('ISBN: {isbn}', { isbn: book.isbn })}</span>
                  ) : null}
                </div>

                {/* Title & Subtitle */}
                <h1 className="text-2xl sm:text-3xl font-serif font-extrabold text-slate-950 leading-tight">
                  {book.title}
                </h1>
                {book.subtitle && (
                  <p className="text-base text-slate-600 font-serif italic mt-1">
                    {book.subtitle}
                  </p>
                )}

                {/* Author & Narrator */}
                <div className="mt-2 text-sm text-slate-700">
                  {rich(t('By <0>{author}</0>', { author: book.author }), [(c) => (prepared ? (
                    // Real books link to the author's page (TASK-0009); sample authors are fictional.
                    <a href={authorPath(book.author)} className="font-bold text-indigo-600 hover:underline">{c}</a>
                  ) : (
                    <button onClick={() => setActiveTab('author')} className="font-bold text-indigo-600 hover:underline cursor-pointer">{c}</button>
                  ))])}
                  {/* Sample titles are fictional: naming a real actor as their narrator would mislead (2026-11-22). */}
                  {book.narrator && !isSampleTitle(book) && (
                    <span className="text-slate-500 ml-2">
                      {rich(t('• Narrated by <0>{narrator}</0>', { narrator: NATURAL_VOICE.test(book.narrator) ? t('{voice} (BooksAtlas natural voice)', { voice: book.narrator.replace(NATURAL_VOICE, '') }) : book.narrator }), [(c) => <span className="font-medium text-slate-800">{c}</span>])}
                    </span>
                  )}
                </div>

                {/* Star rating summary: real reviews only */}
                {unrated ? (
                  <p className="mt-3 text-xs text-slate-500">{isGenerated ? t('Generated from an uploaded source and reviewed by a BooksAtlas editor. No reader ratings yet.') : prepared ? t('New on BooksAtlas. No reader ratings yet.') : recommended ? t('BooksAtlas recommends this book. It is not sold here: the links below show where to get it.') : comingSoon ? t('Coming soon from {author}. Add it to your wishlist and you will find it in your library when it is out.', { author: book.author }) : t('Sample title on BooksAtlas: shown as an example, without reader ratings.')}</p>
                ) : (
                  <button type="button" onClick={() => setActiveTab('reviews')} className="mt-3 flex items-center gap-2 cursor-pointer">
                    <Stars value={book.rating} />
                    <span className="text-sm font-bold text-slate-900">{oneDecimal(book.rating)}</span>
                    <span className="text-xs text-slate-500 underline-offset-2 hover:underline">{tn(book.reviewCount, '({count} reader review)', '({count} reader reviews)', { count: formatNumber(book.reviewCount) })}</span>
                  </button>
                )}
                {isGenerated && publicationId && (
                  <div className="mt-4">
                    <ReaderPublicationAccess publicationId={publicationId} />
                  </div>
                )}
              </div>

              {/* Format Switcher */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                {recommended ? <ElsewhereLinks book={book} isWishlisted={isWishlisted} onToggleWishlist={onToggleWishlist} /> : <>
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <span>{t('Select Format')}</span>
                  <span className="text-emerald-700 font-semibold lowercase flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> {t('Instant digital delivery')}
                  </span>
                </div>

                <RadioGroup.Root value={selectedFormat} onValueChange={(v) => setSelectedFormat(v as 'ebook' | 'audiobook')} aria-label={t('Format')} className="grid grid-cols-2 gap-2">
                  <RadioGroup.Item value="ebook" className="group relative p-3 rounded-xl border text-left transition-all cursor-pointer bg-white/60 border-slate-200 hover:bg-white hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 data-[state=checked]:bg-white data-[state=checked]:border-indigo-600 data-[state=checked]:ring-2 data-[state=checked]:ring-indigo-600/15 data-[state=checked]:shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                      <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-indigo-600" /> {t('eBook')}
                      </span>
                      <span className="font-extrabold text-sm text-slate-900">
                        {money(book.price)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">{isGenerated ? t('EPUB, reader sign-in required') : prepared ? (readsFree ? t('EPUB • about {pages} pages • free with a BooksAtlas account', { pages: book.pageCount }) : t('EPUB • about {pages} pages', { pages: book.pageCount })) : t('EPUB & PDF • {pages} pages', { pages: book.pageCount })}</p>
                  </RadioGroup.Item>

                  {prepared && !narrated ? (
                    // Not narrated yet: no audiobook to sell, but a real sample of the book, read aloud.
                    <button type="button" onClick={() => onPlayAudioSample(book)}
                      className="group p-3 rounded-xl border border-dashed border-indigo-200 bg-indigo-50/40 text-left transition-all hover:border-indigo-400 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                        <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                          <Headphones className="w-4 h-4 text-indigo-600" /> {t('Audiobook')}
                        </span>
                        <PlayCircle className="w-5 h-5 text-indigo-600 transition-transform group-hover:scale-110" aria-hidden />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">{t('Free audio sample • full audiobook not narrated yet')}</p>
                    </button>
                  ) : comingSoon ? null : (
                    <RadioGroup.Item value="audiobook" className="group relative p-3 rounded-xl border text-left transition-all cursor-pointer bg-white/60 border-slate-200 hover:bg-white hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 data-[state=checked]:bg-white data-[state=checked]:border-indigo-600 data-[state=checked]:ring-2 data-[state=checked]:ring-indigo-600/15 data-[state=checked]:shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                      <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                        <Headphones className="w-4 h-4 text-indigo-600" /> {t('Audiobook')}
                      </span>
                      <span className="font-extrabold text-sm text-slate-900">
                        {narrated ? (ownsAudio ? (boughtAudio ? t('Owned') : t('Included')) : audioAddOn ? `+${money(audioPrice)}` : t('Included')) : formatPrice(book.price + 4.99)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {narrated ? [`${t('Natural voice')}${book.narrator ? ` (${book.narrator.replace(/ \(BooksAtlas natural voice\)$/, '')})` : ''}`, audioHours, audioAddOn ? t('add-on to the eBook') : t('included with the eBook')].filter(Boolean).join(' • ') : isGenerated ? t('Chapter narration, reader sign-in required') : book.audioDurationMinutes ? t('{hours} hrs unabridged', { hours: Math.round(book.audioDurationMinutes / 60) }) : t('Full audio track')}
                    </p>
                    </RadioGroup.Item>
                  )}
                </RadioGroup.Root>
                {narrated && audioAddOn && !ownsAudio && (
                  <p className="-mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                    <span>{t('The audiobook keeps playing with your screen off; reading along with your device’s voice stays free.')}</span>
                    <NaturalVoiceInfo />
                  </p>
                )}

                {/* The printed book, sold by Amazon or Lulu */}
                {(book.printLinks?.amazon || book.printLinks?.lulu) && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t('Also in print')}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {book.printLinks.amazon && (
                        <a href={book.printLinks.amazon} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-amber-400 hover:bg-amber-50">
                          {t('Paperback on Amazon')} <ExternalLink className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                        </a>
                      )}
                      {book.printLinks.lulu && (
                        <a href={book.printLinks.lulu} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-indigo-400 hover:bg-indigo-50">
                          {t('Print edition on Lulu')} <ExternalLink className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Buy / Cart Action Row */}
                <div className="pt-2 flex items-center gap-3">
                  <button
                    onClick={() => (comingSoon ? (!isWishlisted && onToggleWishlist(book)) : buysAudio ? buyAudio() : opensInFull ? openFullBook() : onAddToCart(book))}
                    className="flex-1 py-3 px-5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4 text-amber-300" />
                    <span>
                      {comingSoon ? (isWishlisted ? t('Coming soon · on your wishlist') : t('Coming soon: add to wishlist')) : buysAudio ? (owned || readsFree ? t('Add the Audiobook for {price}', { price: money(audioPrice) }) : t('Buy eBook + Audiobook for {price}', { price: money(audioTotal) })) : owned || inMembership ? t('Read the Full Book') : readsFree ? (account ? t('Read the Full Book Free') : t('Sign In to Read Free')) : t('Buy Now for {price}', { price: selectedFormat === 'ebook' || narrated ? money(book.price) : formatPrice(book.price + 4.99) })}
                    </span>
                  </button>

                  <button
                    onClick={() => onToggleWishlist(book)}
                    className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                      isWishlisted
                        ? 'bg-rose-50 border-rose-300 text-rose-600'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                    title={isWishlisted ? t('Saved to Wishlist') : t('Add to Wishlist')}
                  >
                    <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-rose-600' : ''}`} />
                  </button>
                </div>

                {/* A member hears the audiobook while subscribed, and can still buy it to keep. */}
                {unlimited && audioAddOn && !boughtAudio && plusOpensAudio(book) && (
                  <button type="button" onClick={buyAudio} data-testid="keep-audio" className="min-h-11 w-full cursor-pointer rounded-xl bg-white px-3 text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200 hover:bg-indigo-50">
                    {owned || readsFree ? t('Buy the audiobook to keep for {price}', { price: money(audioPrice) }) : t('Buy the eBook and audiobook to keep for {price}', { price: money(book.price + audioPrice) })}
                  </button>
                )}

                {(book.isBookatlasPlus) && (
                  <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                    <span className="text-slate-700 font-medium">
                      {rich(t('Included with <0>BooksAtlas Plus</0>'), [(c) => <span className="font-bold text-indigo-700">{c}</span>])}
                    </span>
                    {inMembership && !readsFree
                      ? <button type="button" onClick={() => onAddToCart(book)} className="min-h-9 cursor-pointer rounded-full bg-white px-3 text-[11px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200 hover:bg-indigo-50">{t('Buy to keep for {price}', { price: money(book.price) })}</button>
                      : !unlimited && <Link href="/plus" data-testid="detail-plus" className="inline-flex min-h-9 items-center rounded-full bg-white px-3 text-[11px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200 hover:bg-indigo-50">{t('{price} every {days} days', { price: formatPrice(PLUS_PRICE), days: PLUS_DAYS })}</Link>}
                  </div>
                )}
                </>}
              </div>
            </div>
          </div>

          {/* Book Metadata Ribbon */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl text-xs border border-slate-200">
            <div className="space-y-1">
              <span className="text-slate-500 flex items-center gap-1 font-medium">
                <FileText className="w-3.5 h-3.5" /> {t('Length')}
              </span>
              <p className="font-bold text-slate-900">{t('{pages} Pages / ~{words} words', { pages: book.pageCount, words: formatNumber(Math.round(book.pageCount * 280)) })}</p>
            </div>
            <div className="space-y-1">
              <span className="text-slate-500 flex items-center gap-1 font-medium">
                <Building className="w-3.5 h-3.5" /> {t('Publisher')}
              </span>
              <p className="font-bold text-slate-900 truncate">{book.publisher}</p>
            </div>
            <div className="space-y-1">
              <span className="text-slate-500 flex items-center gap-1 font-medium">
                <Calendar className="w-3.5 h-3.5" /> {t('Release Date')}
              </span>
              <p className="font-bold text-slate-900">{releaseDate}</p>
            </div>
            <div className="space-y-1">
              <span className="text-slate-500 flex items-center gap-1 font-medium">
                <Globe className="w-3.5 h-3.5" /> {t('Language')}
              </span>
              <p className="font-bold text-slate-900">{t(book.language)}</p>
            </div>
            {level && (
              <p data-testid="reading-level" className="col-span-2 sm:col-span-4 border-t border-slate-200 pt-3 text-slate-700">
                {rich(t('<0>Reading level: </0><1>{level}, for {who}{group}</1><2> · estimated from the sentences and words of the free preview, not an official AVI or CLIB level.</2>', { level: level.label, who: level.who, group: level.groep ? ` (${level.groep})` : '' }), [
                  (c) => <span className="font-medium text-slate-600">{c}</span>,
                  (c) => <span className="font-bold text-slate-900">{c}</span>,
                  (c) => <span className="text-slate-600">{c}</span>,
                ])}
              </p>
            )}
          </div>

          <p className="-mt-3 text-right text-[11px] text-slate-600">
            <button type="button" data-testid="report-copyright" onClick={() => openEnquiry('copyright', { title: t('{title} by {author} ({url})', { title: book.title, author: book.author, url: `${typeof window !== 'undefined' ? window.location.origin : ''}/books/${book.id}` }) })}
              className="cursor-pointer underline underline-offset-2 hover:text-slate-800">{t('Report a copyright problem')}</button>
          </p>

          {/* Tabs: Synopsis, AI Briefing, Reviews, Author */}
          <Tabs.Root value={activeTab} onValueChange={changeTab} className="space-y-4">
            <Tabs.List aria-label={t('About this book')} className="flex border-b border-slate-200 text-sm font-semibold overflow-x-auto gap-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <Tabs.Trigger value="overview" className="pb-2.5 px-3 -mb-px transition-colors cursor-pointer border-b-2 border-transparent flex items-center gap-1.5 whitespace-nowrap text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-t-md data-[state=active]:border-indigo-600 data-[state=active]:text-indigo-600 data-[state=active]:font-bold">{t('Synopsis & Details')}</Tabs.Trigger>
              <Tabs.Trigger value="ai_summary" className="pb-2.5 px-3 -mb-px transition-colors cursor-pointer border-b-2 border-transparent flex items-center gap-1.5 whitespace-nowrap text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-t-md data-[state=active]:border-indigo-600 data-[state=active]:text-indigo-600 data-[state=active]:font-bold">
                <BrainCircuit className="w-4 h-4 text-indigo-600" />
                <span>{t('The book in 5 minutes')}</span>
              </Tabs.Trigger>
              <Tabs.Trigger value="reviews" className="pb-2.5 px-3 -mb-px transition-colors cursor-pointer border-b-2 border-transparent flex items-center gap-1.5 whitespace-nowrap text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-t-md data-[state=active]:border-indigo-600 data-[state=active]:text-indigo-600 data-[state=active]:font-bold">
                <MessageSquare className="w-4 h-4" />
                <span>{prepared && book.reviewCount ? t('Reader Reviews ({count})', { count: book.reviewCount }) : t('Reader Reviews')}</span>
              </Tabs.Trigger>
              <Tabs.Trigger value="author" className="pb-2.5 px-3 -mb-px transition-colors cursor-pointer border-b-2 border-transparent flex items-center gap-1.5 whitespace-nowrap text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-t-md data-[state=active]:border-indigo-600 data-[state=active]:text-indigo-600 data-[state=active]:font-bold">{t('About {author}', { author: book.author })}</Tabs.Trigger>
            </Tabs.List>

            {/* Tab: Overview */}
            <Tabs.Content value="overview" className="focus-visible:outline-none">
              <div className="space-y-5">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    {t('Book Synopsis')}
                  </h2>
                  <p className="text-slate-700 leading-relaxed text-sm sm:text-base font-serif">
                    {book.synopsis}
                  </p>
                </div>

                {book.editorialReview && !isSampleTitle(book) && (
                  <div className="p-4 bg-amber-50/70 border-l-4 border-amber-600 rounded-r-xl">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 mb-1">
                      {t('BooksAtlas Editorial Review')}
                    </h3>
                    <p className="text-sm italic text-slate-800 font-serif">
                      {book.editorialReview}
                    </p>
                  </div>
                )}

                {/* Chapter outline: the sample title's sample chapters, or a published book's real chapters */}
                {(outline?.length || book.sampleChapters?.length) ? (
                  <div className="space-y-2">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {outline?.length ? t('Inside this book') : t('Sample Excerpt Included')}
                    </h2>
                    <ScrollArea.Root type="auto" className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      <ScrollArea.Viewport className="max-h-64 w-full">
                        <ul className="divide-y divide-slate-200/70 p-1.5 text-xs">
                          {(outline ?? book.sampleChapters.map((c) => ({ title: c.title, subtitle: c.subtitle ?? null, preview: true }))).map((ch, idx) => (
                            <li key={idx} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-slate-700 transition-colors hover:bg-white">
                              <span className="min-w-0 truncate font-semibold">{ch.title}</span>
                              {outline ? (
                                ch.preview
                                  ? <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">{t('Free preview')}</span>
                                  : <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label={t('In the full book')} />
                              ) : <span className="shrink-0 text-[11px] text-slate-500">{ch.subtitle || t('Excerpt')}</span>}
                            </li>
                          ))}
                        </ul>
                      </ScrollArea.Viewport>
                      <ScrollArea.Scrollbar orientation="vertical" className="flex w-2 touch-none select-none p-0.5">
                        <ScrollArea.Thumb className="relative flex-1 rounded-full bg-slate-300 hover:bg-slate-400" />
                      </ScrollArea.Scrollbar>
                    </ScrollArea.Root>
                    {outline && (
                      <button type="button" onClick={() => onReadSample(book)} className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 hover:underline cursor-pointer">
                        <BookOpen className="h-3.5 w-3.5" aria-hidden />{t('Read the free preview')}
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            </Tabs.Content>

            {/* Tab: AI Summary & Generator */}
            <Tabs.Content value="ai_summary" className="focus-visible:outline-none">
              <div className="space-y-6">
                {!account ? (
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 text-center space-y-3">
                    <Sparkles className="mx-auto h-6 w-6 text-indigo-600" aria-hidden />
                    <p className="text-sm font-semibold text-slate-900">{t('This book in 5 minutes: summary, key themes and who it is for.')}</p>
                    <p className="text-xs text-slate-600">{t('Free with a BooksAtlas account. You come straight back to this book.')}</p>
                    <button type="button" onClick={() => requireSignIn('the AI briefing', `/books/${encodeURIComponent(book.id)}`)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer">
                      {t('Sign in for the 5-minute summary')}
                    </button>
                  </div>
                ) : aiError ? (
                  <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-center space-y-2">
                    <p className="text-xs text-rose-800">{aiError}</p>
                    <button type="button" onClick={() => void fetchAISummary()} className="rounded-full bg-rose-700 px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-600 cursor-pointer">{t('Try again')}</button>
                  </div>
                ) : aiLoading ? (
                  <div className="p-8 text-center space-y-3">
                    <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
                    <p className="text-xs font-semibold text-slate-600">{t('Reading the book for its story and themes…')}</p>
                  </div>
                ) : aiSummary ? (
                  <div className="space-y-5">
                    {/* Executive Summary Card */}
                    <div className="p-4.5 bg-indigo-50/80 border border-indigo-200 rounded-2xl space-y-2">
                      <div className="flex items-center gap-2 text-indigo-900 font-bold text-xs uppercase tracking-wider">
                        <Sparkles className="w-4 h-4 text-indigo-600" />
                        <span>{t('Summary')}</span>
                      </div>
                      <p className="text-sm text-slate-800 leading-relaxed font-medium">
                        {aiSummary.executiveSummary}
                      </p>
                    </div>

                    {/* Core Takeaways & Target Reader */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">{t('Core Takeaways')}</h3>
                        <div className="flex flex-wrap gap-1.5">
                          {Array.isArray(aiSummary.coreTakeaways) ? (
                            aiSummary.coreTakeaways.map((takeaway: string, i: number) => (
                              <span key={i} className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700">
                                {takeaway}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-700">{aiSummary.coreTakeaways}</span>
                          )}
                        </div>
                      </div>

                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">{t('Ideal Reader Profile')}</h3>
                        <p className="text-xs text-slate-700 leading-relaxed">{aiSummary.targetAudience}</p>
                      </div>
                    </div>

                    {aiSummary.philosophicalQuestion && (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-1.5">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-700">{t('Philosophical Question')}</h3>
                        <p className="text-xs text-amber-900 leading-relaxed italic">{aiSummary.philosophicalQuestion}</p>
                      </div>
                    )}

                    {Array.isArray(aiSummary.keyQuotes) && aiSummary.keyQuotes.length > 0 && (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">{t('Key Quotes')}</h3>
                        <ul className="space-y-1.5">
                          {aiSummary.keyQuotes.map((q: string, i: number) => (
                            <li key={i} className="text-xs text-slate-700 italic leading-relaxed">{t('"{quote}"', { quote: q })}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* AI Dynamic Story Preview Generator */}
                    <div className="p-5 bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-2xl space-y-4 shadow-lg">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Wand2 className="w-4 h-4 text-amber-400" />
                          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                            {t('Story preview')}
                          </h3>
                        </div>
                        <div className="flex gap-1">
                          {(['cinematic', 'suspense', 'bedtime'] as const).map((m) => (
                            <button
                              key={m}
                              onClick={() => setPreviewVibe(m)}
                              className={`px-2 py-1 text-[11px] capitalize rounded-md transition-colors cursor-pointer ${
                                previewVibe === m ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                              }`}
                            >
                              {t(VIBE_LABELS[m])}
                            </button>
                          ))}
                        </div>
                      </div>

                      <p className="text-xs text-slate-300">
                        {t('Generate a custom dramatic teaser customized for your preferred mood before opening the chapter.')}
                      </p>

                      <div className="flex gap-3">
                        <button
                          onClick={handleGenerateStoryPreview}
                          disabled={previewLoading}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          {previewLoading ? (
                            <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          )}
                          <span>{t('Generate {mood} Teaser', { mood: t(VIBE_LABELS[previewVibe]) })}</span>
                        </button>
                      </div>

                      {generatedPreview && (
                        <div className="p-3.5 bg-slate-900/90 rounded-xl border border-slate-700 text-xs italic font-serif leading-relaxed text-indigo-100 animate-in fade-in">
                          {generatedPreview}
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </Tabs.Content>

            {/* Tab: Reviews (real readers only) */}
            <Tabs.Content value="reviews" className="focus-visible:outline-none">{prepared
              ? <ReviewsPanel bookId={book.id} />
              : <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">{t('This is a sample title. Reviews are available for books published on BooksAtlas.')}</p>}</Tabs.Content>

            {/* Tab: Author */}
            <Tabs.Content value="author" className="focus-visible:outline-none">
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <h2 className="font-bold text-base text-slate-950">{book.author}</h2>
                <p className="text-sm text-slate-700 leading-relaxed">{book.authorBio}</p>
                <div className="pt-2 text-xs text-indigo-600 font-semibold">
                  <span>{t('More titles by {author} available on BooksAtlas eBook Store', { author: book.author })}</span>
                </div>
              </div>
            </Tabs.Content>
          </Tabs.Root>

        </div>
      </div>
    </AppModal>
  );
};

