import { lazyPage } from './utils/lazyPage';
import { sharedVisit, withoutShareMarks } from './components/share/socialKit';
import { useLang, useT, type Vars } from './i18n';
import { pathForLang, tk } from './i18n/core';
import { ErrorBoundary } from './components/error-boundary';
import { showRequirements, type RequirementsTab } from './utils/requirementsLink';
import { AuthorProfileModal } from './components/AuthorProfileModal';
import { useEbookApi } from './components/ebook/ebookApi';
import { MobileFooter } from './components/MobileFooter';
import { SocialLinks } from './components/SocialLinks';
import { AUDIO_SUFFIX, audioOnSale, audioProductOf, isAudioAddOn, isNarrated } from './audioEdition';
import { fetchFullBook, needsFullRecord, useCatalogFacets, useCatalogSearch, useShelves } from './hooks/useCatalog';
import { AppModal } from './components/ui/app-modal';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { HeroCarousel } from './components/HeroCarousel';
import { ContinueShelf } from './components/reader/ContinueShelf';
import { FollowedShelf } from './components/FollowedShelf';
import { SharedListShelf } from './components/SharedListShelf';
import { FilterSidebar } from './components/FilterSidebar';
import { MobileFilters } from './components/MobileFilters';
import { BookCard, focusOpener } from './components/BookCard';
import { HorizontalProductCarousel } from './components/HorizontalProductCarousel';
import { AudioBundles } from './components/AudioBundles';
import { PromotionalFeatureBanner, EditorialCuratorBlock } from './components/EditorialBlock';
import { ReadingIntelligenceShowcase } from './components/reading/ReadingIntelligenceShowcase';
import { parseTryTool, type TryTool } from './components/reader/tryTools';
import { honestSample, isSampleTitle } from './utils/ratings';
import { StartBookDialog } from './components/StartBookDialog';
import { EmptyCategory } from './components/EmptyCategory';
import { BookDetailModal } from './components/BookDetailModal';
import { AudiobookPlayerDock } from './components/AudiobookPlayerDock';
import { CartDrawer } from './components/CartDrawer';
import { MobileBottomNav } from './components/MobileBottomNav';
import { useAccount, useAccountList } from './auth/AuthContext';
import { AIAccessGateModal } from './components/AIAccessGateModal';
import { Link } from 'wouter';
import { PLUS_DAYS, PLUS_PRICE, plusOpensBook } from './components/plus/plus';
import { PublishingLanding } from './components/landing/PublishingLanding';
import { safeReaderReturnPath } from './auth/navigation';
import { INITIAL_BOOKS } from './data/booksData';
import { usePayments } from './components/checkout/usePayments';

import { Book, CartItem, UserLibraryItem, FilterOptions, SubscriberTier } from './types';
import { 
  Sparkles, 
  ArrowUpDown, 
  BookOpen, GraduationCap, 
  Headphones, 
  Tag, 
  ShieldCheck, 
  Layers, 
  Heart, 
  HelpCircle,
  TrendingUp,
  Award,
  Bot,
  Lock,
  Unlock,
  Globe,
  Compass,
  Library,
  ShoppingBag
} from 'lucide-react';

import { SelectBox } from './components/ui/select-box';
// Loaded when first opened, so the storefront's first script stays small (measured 2026-11-18: 1.59 MB in one file).
const AIMatchmakerModal = lazyPage(() => import('./components/AIMatchmakerModal').then((m) => m.AIMatchmakerModal));
const ArchitectureGuideModal = lazyPage(() => import('./components/ArchitectureGuideModal').then((m) => m.ArchitectureGuideModal));
const AIStudioHub = lazyPage(() => import('./components/AIStudioHub').then((m) => m.AIStudioHub));
const GeminiChatbotModal = lazyPage(() => import('./components/GeminiChatbotModal').then((m) => m.GeminiChatbotModal));
const LiveVoiceCompanionModal = lazyPage(() => import('./components/LiveVoiceCompanionModal').then((m) => m.LiveVoiceCompanionModal));
const VeoVideoAnimatorModal = lazyPage(() => import('./components/VeoVideoAnimatorModal').then((m) => m.VeoVideoAnimatorModal));
const GoogleSearchGroundingModal = lazyPage(() => import('./components/GoogleSearchGroundingModal').then((m) => m.GoogleSearchGroundingModal));
const ExportDocsModal = lazyPage(() => import('./components/ExportDocsModal').then((m) => m.ExportDocsModal));
const UnsubscribePageModal = lazyPage(() => import('./components/UnsubscribePageModal').then((m) => m.UnsubscribePageModal));
const EReaderModal = lazyPage(() => import('./components/EReaderModal').then((m) => m.EReaderModal));
const MyLibraryView = lazyPage(() => import('./components/MyLibraryView').then((m) => m.MyLibraryView));
const ManagerPortal = lazyPage(() => import('./components/ManagerPortal').then((m) => m.ManagerPortal));
const EbookPublishing = lazyPage(() => import('./components/ebook/EbookPublishing').then((m) => m.EbookPublishing));
/** Renders its children only once `when` is true, loading their code then. */
const Deferred = ({ when, children }: { when: unknown; children: React.ReactNode }) => (when ? <React.Suspense fallback={null}>{children}</React.Suspense> : null);

const GUEST_CART_KEY = 'bookatlas:guest-cart:v1';
const STORE_PREFERENCES_KEY = 'bookatlas:store-preferences:v1';
const STORE_CURRENCIES = new Set(['EUR', 'USD', 'GBP', 'CAD', 'JPY']);
type StoreLanguage = 'en' | 'nl';
type StorePreferences = { currency: string; language: StoreLanguage };

function readStorePreferences(): StorePreferences {
  const defaults: StorePreferences = { currency: 'EUR', language: 'en' };
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORE_PREFERENCES_KEY) || 'null');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return defaults;
    const values = stored as Record<string, unknown>;
    return {
      currency: typeof values.currency === 'string' && STORE_CURRENCIES.has(values.currency)
        ? values.currency
        : defaults.currency,
      language: values.language === 'nl' ? 'nl' : defaults.language,
    };
  } catch {
    return defaults;
  }
}

type ReaderTab = 'store' | 'library' | 'deals' | 'audiobooks' | 'bookatlasplus' | 'manager' | 'publish';
function readGuestCart(): CartItem[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(GUEST_CART_KEY) || '[]');
    return Array.isArray(stored) ? stored.filter((item): item is CartItem =>
      !!item && typeof item === 'object' && typeof item.book?.id === 'string' &&
      ['ebook', 'audiobook'].includes(item.format) && Number.isFinite(item.addedAt),
    ) : [];
  } catch { return []; }
}
function cartFingerprint(cart: CartItem[]) {
  return cart.map(item => `${item.book.id}:${item.format}`).sort().join('|');
}
const normalizeCartReturn = (returnTo: string) =>
  safeReaderReturnPath(returnTo, window.location.origin, import.meta.env.BASE_URL);

/** Loads the next page when the reader scrolls near the end of the grid; the button is the fallback. */
function LoadMoreSentinel({ loading, onLoadMore }: { loading: boolean; onLoadMore: () => void }) {
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) onLoadMore(); }, { rootMargin: '800px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [onLoadMore]);
  return (
    <div ref={ref} className="flex justify-center pt-2">
      <button type="button" onClick={onLoadMore} disabled={loading} className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer">
        {loading ? t('Loading…') : t('Show more titles')}
      </button>
    </div>
  );
}

/** The book id in /books/<id>, if the address is a book page. */
const bookIdFromPath = () => {
  const path = window.location.pathname.slice(import.meta.env.BASE_URL.length - 1);
  const m = /^\/books\/([^/]+)\/?$/.exec(path);
  return m ? decodeURIComponent(m[1]!) : null;
};
type NoticeAction = { label: string; onClick: () => void };
const bookPath = (id: string) => `${import.meta.env.BASE_URL}books/${encodeURIComponent(id)}`;
/** The author slug in /author/<slug>, if the address is an author page (TASK-0009). */
const authorSlugFromPath = () => /^\/author\/([a-z0-9-]{2,80})\/?$/.exec(window.location.pathname.slice(import.meta.env.BASE_URL.length - 1))?.[1] ?? null;

export default function App({ initialTab = 'store', initialLibraryTab = 'reading', resumeCheckout = false, pendingReaderService }: {
  initialTab?: ReaderTab;
  initialLibraryTab?: 'reading' | 'wishlist';
  resumeCheckout?: boolean;
  pendingReaderService?: string;
}) {
  const { account, tier: accountTier, unlimited, requireSignIn, requireAdmin, signOut, loading: accountLoading } = useAccount();
  const { t, tn, formatPrice, formatNumber } = useT();
  const [books, setBooks] = useState<Book[]>(() => INITIAL_BOOKS.map(honestSample));
  const [activeTab, setActiveTabState] = useState<ReaderTab>(initialTab);
  const setActiveTab = (tab: typeof activeTab) => {
    if (tab === 'library' && !requireSignIn('library', '/user-portal')) return;
    if (tab === 'manager' && !requireAdmin()) return;
    if (tab === 'publish' && !requireSignIn('eBook publishing', '/user-portal?view=publish')) return;
    setActiveTabState(tab);
  };
  // Prices are shown in euros, the currency every checkout charges (2026-11-28: the old picker changed only the symbol,
  // so a €9.99 book showed as £9.99 or $9.99). Other currencies come back once prices are really converted.
  const [, setCurrency] = useState<string>(() => readStorePreferences().currency);
  const currency = 'EUR';
  const currencySymbol = '€';
  // The site language comes from src/i18n (2026-11-29); the library and unsubscribe screens still take the old en/nl value.
  const siteLang = useLang();
  const language: StoreLanguage = siteLang === 'nl' ? 'nl' : 'en';

  useEffect(() => {
    try {
      localStorage.setItem(STORE_PREFERENCES_KEY, JSON.stringify({ currency, language }));
    } catch {
      // The storefront remains usable when browser storage is unavailable.
    }
  }, [currency, language]);

  const registeredUser = account;

  // AI feature access — Member/VIP Patron subscribers only
  const [currentUserTier, setCurrentUserTier] = useState<SubscriberTier>(accountTier);
  const [aiAccessGate, setAiAccessGate] = useState<{ featureTitle: string; featureDescription: string } | null>(null);
  const hasAiAccess = currentUserTier === 'member_subscriber' || currentUserTier === 'vip_patron';

  useEffect(() => {
    setCurrentUserTier(accountTier);
  }, [accountTier]);

  const requireAiAccess = (featureTitle: string, featureDescription: string, action: () => void) => {
    if (!account) {
      const service = featureTitle.toLowerCase().includes('voice') ? 'voice'
        : featureTitle.toLowerCase().includes('matchmaker') ? 'matchmaker'
          : featureTitle.toLowerCase().includes('literary assistant') ? 'chat'
            : featureTitle.toLowerCase().includes('search') ? 'search' : 'studio';
      requireSignIn('ai', `/user-portal?view=ai&service=${service}`);
      return;
    }
    if (hasAiAccess) {
      action();
    } else {
      setAiAccessGate({ featureTitle, featureDescription });
    }
  };

  // 1-Click Unsubscribe Modal state
  const [isUnsubscribeModalOpen, setIsUnsubscribeModalOpen] = useState(false);
  const [unsubTargetEmail, setUnsubTargetEmail] = useState('');
  const [unsubTargetToken, setUnsubTargetToken] = useState('');

  // Check URL parameters for 1-click unsubscribe links
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const action = params.get('action');
      const emailParam = params.get('email');
      const tokenParam = params.get('token');
      if (emailParam) setUnsubTargetEmail(emailParam);
      if (tokenParam) setUnsubTargetToken(tokenParam);

      if (action === 'unsubscribe' || params.get('unsub') === 'true' || (emailParam && tokenParam)) {
        setIsUnsubscribeModalOpen(true);
      }
    } catch (e) {}
  }, []);

  // The top of the catalogue for the landing page, hero, matchmaker and admin studio: one small,
  // edge-cached page. Lists and shelves query the API themselves (TASK-0005).
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/catalog/search?limit=100', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Catalog is temporarily unavailable.');
        return res.json();
      })
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data.books)) {
          setBooks(data.books.map((card: Partial<Book>) => honestSample({ sampleChapters: [], reviews: [], editorialReview: '', authorBio: '', ...card } as Book)));
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) console.warn('Catalog refresh failed:', err);
      });
    return () => controller.abort();
  }, []);

  // Manager Book CRUD handlers
  const handleAddBook = (newBook: Book) => {
    setBooks((prev) => [newBook, ...prev.filter(book => book.id !== newBook.id)]);
  };

  const handleUpdateBook = (updatedBook: Book) => {
    setBooks((prev) => prev.map((b) => (b.id === updatedBook.id ? updatedBook : b)));
  };

  const handleDeleteBook = (bookId: string) => {
    setBooks((prev) => prev.filter((b) => b.id !== bookId));
    fetch(`/api/books/${bookId}`, { method: 'DELETE' }).catch(() => {});
  };

  // Filters State
  const [filters, setFilters] = useState<FilterOptions>({
    searchQuery: '',
    genre: 'All Genres',
    format: 'all',
    priceCategory: 'all',
    minRating: 0,
    sortBy: 'featured',
    bookatlasPlusOnly: false,
  });

  // User State: Cart, Wishlist, Library
  const [accountCart, setAccountCart] = useAccountList<CartItem>('cart');
  const [guestCart, setGuestCart] = useState<CartItem[]>(readGuestCart);
  const [libraryDefaultTab, setLibraryDefaultTab] = useState<'reading' | 'wishlist'>(initialLibraryTab);
  const cart = account ? accountCart : guestCart;
  const setCart: React.Dispatch<React.SetStateAction<CartItem[]>> = update => {
    if (account) setAccountCart(update);
    else setGuestCart(update);
  };
  const guestCartFingerprint = cartFingerprint(guestCart);
  const [showGuestCartMerge, setShowGuestCartMerge] = useState(false);
  useEffect(() => {
    try {
      if (guestCart.length) sessionStorage.setItem(GUEST_CART_KEY, JSON.stringify(guestCart));
      else sessionStorage.removeItem(GUEST_CART_KEY);
    } catch { console.warn('The guest cart could not be saved in this browser session.'); }
  }, [guestCart]);
  useEffect(() => {
    if (!account || !guestCart.length) { setShowGuestCartMerge(false); return; }
    try {
      setShowGuestCartMerge(!sessionStorage.getItem(`bookatlas:guest-cart-merge-dismissed:${account.id}:${guestCartFingerprint}`));
    } catch { setShowGuestCartMerge(true); }
  }, [account?.id, guestCartFingerprint, guestCart.length]);
  const dismissGuestCartMerge = () => {
    if (account && guestCartFingerprint) {
      try { sessionStorage.setItem(`bookatlas:guest-cart-merge-dismissed:${account.id}:${guestCartFingerprint}`, 'true'); } catch { /* keep browsing regardless */ }
    }
    setShowGuestCartMerge(false);
  };
  const mergeGuestCart = () => {
    if (!account || !guestCart.length) return;
    setAccountCart(previous => {
      const existing = new Set(previous.map(item => `${item.book.id}:${item.format}`));
      return [...previous, ...guestCart.filter(item => !existing.has(`${item.book.id}:${item.format}`))];
    });
    setGuestCart([]);
    setShowGuestCartMerge(false);
  };
  const [wishlist, setWishlist] = useAccountList<Book>('wishlist');
  const [library, setLibrary] = useAccountList<UserLibraryItem>('library');

  // Active Modals & Views
  const [selectedBookForDetail, setDetailBook] = useState<Book | null>(null);
  // Every book has its own address, /books/<id> (SEO cycle 2): opening a book puts it in the address bar,
  // closing it or pressing Back restores the page before, and opening the address opens the book.
  const bookPushedRef = useRef(false);
  // Visits from shared book links (TASK-0021): reported once, then the marks leave the address.
  useEffect(() => {
    const id = bookIdFromPath();
    const visit = id ? sharedVisit(window.location.search) : null;
    if (!id || !visit) return;
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${withoutShareMarks(window.location.search)}${window.location.hash}`);
    fetch('/api/social/visits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookId: id, ...visit }), keepalive: true }).catch(() => undefined);
  }, []);
  const [authorSlug, setAuthorSlug] = useState<string | null>(() => authorSlugFromPath());
  useEffect(() => {
    const sync = () => setAuthorSlug(authorSlugFromPath());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const setSelectedBookForDetail = useCallback((book: Book | null, fromAddress = false) => {
    setDetailBook(book);
    if (book && needsFullRecord(book)) {
      fetchFullBook(book.id).then((full) => { if (full) setDetailBook((current) => (current?.id === full.id ? full : current)); }).catch(() => undefined);
    }
    if (fromAddress) return;
    const onBookAddress = bookIdFromPath() !== null;
    if (book && bookIdFromPath() !== book.id) {
      if (onBookAddress) window.history.replaceState(null, '', bookPath(book.id));
      else { window.history.pushState(null, '', bookPath(book.id)); bookPushedRef.current = true; }
    } else if (!book && onBookAddress) {
      if (bookPushedRef.current) window.history.back();
      else window.history.replaceState(null, '', import.meta.env.BASE_URL);
      bookPushedRef.current = false;
    }
  }, []);
  useEffect(() => {
    // Arriving on /books/<id>, and the Back and Forward buttons.
    const sync = () => {
      const id = bookIdFromPath();
      if (!id) { bookPushedRef.current = false; setDetailBook(null); return; }
      setDetailBook((current) => {
        if (current?.id === id) return current;
        fetchFullBook(id).then((full) => {
          if (full) setDetailBook(full);
          else {
            // An old or mistyped link: say so instead of silently showing the front page (found 2026-11-20).
            window.history.replaceState(null, '', import.meta.env.BASE_URL);
            setCheckoutNotice({ tone: 'info', text: tk('We could not find that book. It may have been renamed or removed; search the store to find it.') });
          }
        }).catch(() => undefined);
        return current;
      });
    };
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  useEffect(() => {
    if (!selectedBookForDetail) return;
    const before = document.title;
    document.title = t('{title} by {author} | BooksAtlas', { title: selectedBookForDetail.title, author: selectedBookForDetail.author });
    return () => { document.title = before; };
  }, [selectedBookForDetail?.id, t]);
  const [activeReadingBook, setActiveReadingBook] = useState<{ book: Book; chapterIndex: number; paragraphIndex: number; listen?: boolean } | null>(null);
  const [activeAudiobook, setActiveAudiobook] = useState<Book | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAIMatchmakerOpen, setIsAIMatchmakerOpen] = useState(false);
  const [isArchitectureGuideOpen, setIsArchitectureGuideOpen] = useState(false);
  useEffect(() => {
    if (resumeCheckout) setIsCartOpen(true);
  }, [resumeCheckout]);

  // New Gemini AI & Export Modals State
  const [isAIHubOpen, setIsAIHubOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const [isVideoOpen, setIsVideoOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  useEffect(() => {
    if (!account || !pendingReaderService) return;
    if (!hasAiAccess) {
      setAiAccessGate({
        featureTitle: tk('BooksAtlas Plus membership required'),
        featureDescription: tk('These reading tools are part of BooksAtlas Plus Unlimited.'),
      });
      return;
    }
    if (pendingReaderService === 'chat') setIsChatOpen(true);
    else if (pendingReaderService === 'voice') setIsVoiceOpen(true);
    else if (pendingReaderService === 'matchmaker') setIsAIMatchmakerOpen(true);
    else if (pendingReaderService === 'search') setIsSearchOpen(true);
    else setIsAIHubOpen(true);
  }, [account?.id, pendingReaderService, hasAiAccess]);
  const [isDocsOpen, setIsDocsOpen] = useState(false);

  // Administrative tools live only on the independently guarded /admin route.
  const isAdminAuthenticated = false;
  const adminEmail = 'Administrator';

  const openAdminAuthForFeature = (featureName: string, callback?: () => void) => {
    if (requireAdmin(featureName)) callback?.();
  };

  const handleAdminLogout = () => {
    signOut();
  };


  // The grid is one paged query; the tabs narrow it the way the old in-browser filter did.
  const catalogPage = useCatalogSearch({
    q: filters.searchQuery,
    genre: filters.genre,
    format: activeTab === 'audiobooks' ? 'audiobook' : filters.format,
    price: activeTab === 'deals' && filters.priceCategory === 'all' ? 'deals' : filters.priceCategory,
    minRating: filters.minRating || undefined,
    language: filters.language && filters.language !== 'all' ? filters.language : undefined,
    plusOnly: activeTab === 'bookatlasplus' || filters.bookatlasPlusOnly || undefined,
    sort: filters.sortBy,
  });
  const facets = useCatalogFacets();

  // Home-page shelves: each a small query answered by the API.
  const shelves = useShelves(['hero', 'onSale', 'african', 'consciousness', 'recommended', 'classics', 'school', 'amsterdam', 'plus', 'scifi', 'audio', 'thriller']);
  const africanLitPicks = shelves.african ?? [];
  const consciousnessPicks = shelves.consciousness ?? [];
  const recommendedPicks = shelves.recommended ?? [];
  const classicPicks = shelves.classics ?? [];
  const schoolPicks = shelves.school ?? [];
  // Books that can be bought now lead the home page (2026-12-11): the carousel and their own row.
  const onSalePicks = shelves.onSale ?? [];
  const amsterdamPicks = shelves.amsterdam ?? [];
  const plusPicks = shelves.plus ?? [];
  const sciFiPicks = shelves.scifi ?? [];
  const audioPicks = shelves.audio ?? [];
  // The Audiobook Collection opens with the finished audiobooks the home page already has, while the whole list loads
  // (2026-12-31: after a quiet spell the list took seconds, and the page looked empty).
  const plainAudioTab = activeTab === 'audiobooks' && !filters.searchQuery.trim() && filters.genre === 'All Genres' && filters.priceCategory === 'all'
    && !filters.minRating && !filters.bookatlasPlusOnly && (!filters.language || filters.language === 'all') && filters.sortBy === 'featured';
  const fromShelf = plainAudioTab && (catalogPage.stale || !catalogPage.books.length) && (catalogPage.loading || !!catalogPage.error || catalogPage.stale);
  const filteredBooks = fromShelf
    ? audioPicks.filter((b) => b.hasReaderContent && (b.format === 'bundle' || b.format === 'audiobook')) : catalogPage.books;
  const totalBooks = fromShelf ? filteredBooks.length : Math.max(catalogPage.total, filteredBooks.length);
  const thrillerPicks = shelves.thriller ?? [];
  const featuredSpotlight = useMemo(() => {
    const hero = shelves.hero ?? [];
    // A book that is for sale comes first; a sample title is featured only when there is none.
    return (shelves.onSale ?? [])[0] || hero.find(b => !isSampleTitle(b)) || books.find(b => !isSampleTitle(b)) || hero[0] || books[0];
  }, [shelves.hero, shelves.onSale, books]);

  // Cart & Wishlist Actions
  const handleAddToCart = (book: Book, format: 'ebook' | 'audiobook' = 'ebook') => {
    if (book.isSample) {
      setCheckoutNotice({ tone: 'info', text: tk('"{title}" is a sample title to show what BooksAtlas offers. It is not for sale.'), vars: { title: book.title } });
      return;
    }
    if (book.availability === 'elsewhere') {
      setCheckoutNotice({ tone: 'info', text: tk('"{title}" is recommended by BooksAtlas and sold by other shops. Open the book to see where to get it.'), vars: { title: book.title } });
      return;
    }
    if (book.availability === 'listed') {
      setCheckoutNotice({ tone: 'info', text: tk('"{title}" is coming soon to BooksAtlas. Add it to your wishlist and we will show it in your library when it is available.'), vars: { title: book.title } });
      return;
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.book.id === book.id && item.format === format);
      if (existing) return prev;
      return [...prev, { book, format, addedAt: Date.now() }];
    });
    setIsCartOpen(true);
  };

  const handleRemoveFromCart = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const handleToggleWishlist = (book: Book) => {
    if (!requireSignIn('wishlist', '/user-portal?view=wishlist')) return;
    setWishlist((prev) => {
      const exists = prev.some((b) => b.id === book.id);
      if (exists) {
        return prev.filter((b) => b.id !== book.id);
      } else {
        return [...prev, book];
      }
    });
  };
  const openWishlist = () => {
    if (!requireSignIn('wishlist', '/user-portal?view=wishlist')) return;
    setLibraryDefaultTab('wishlist');
    setActiveTab('library');
  };

  const handleReadSample = async (card: Book, opts?: { listen?: boolean }) => {
    const book = needsFullRecord(card) ? (await fetchFullBook(card.id).catch(() => null)) ?? card : card;
    const existingLib = library.find((i) => i.book.id === book.id);
    setActiveAudiobook(null);
    setActiveReadingBook({
      book,
      chapterIndex: existingLib ? existingLib.currentChapterIndex : 0,
      paragraphIndex: existingLib ? existingLib.currentParagraphIndex : 0,
      listen: !!opts?.listen,
    });
  };
  /** The home page's Continue row: the book is loaded by id and opens at this device's saved place. */
  /** A book from a home row that only knows its id: its page opens. */
  const openBookById = async (id: string) => {
    const book = booksRef.current.find((b) => b.id === id) ?? (await fetchFullBook(id).catch(() => null));
    if (book) setSelectedBookForDetail(book);
    else setCheckoutNotice({ tone: 'info', text: tk('That book is no longer in the store.') });
  };
  const continueBook = async (id: string, listen: boolean) => {
    const book = booksRef.current.find((b) => b.id === id) ?? (await fetchFullBook(id).catch(() => null));
    if (book) await handleReadSample(book, { listen });
    else setCheckoutNotice({ tone: 'info', text: tk('That book is no longer in the store.') });
  };
  /** Listening (owner request 2026-11-22): the reader opens with the pop-up player already playing. */
  const handleListen = (b: Book) => { setSelectedBookForDetail(null); void handleReadSample(b, { listen: true }); };
  /** The sample player pops up on its own; the book window closes so nothing sits over it. */
  const playAudioSample = (b: Book) => { setSelectedBookForDetail(null); setActiveAudiobook(b); };

  // Payments (TASK-0004): the books this account bought, and the return from Stripe Checkout.
  const payments = usePayments();
  const [ownedBookIds, setOwnedBookIds] = useState<string[]>([]);
  // The text is an English key (tk), shown with t() so it follows the language; raw text (a server message) is shown as it is.
  const [checkoutNotice, setCheckoutNotice] = useState<{ tone: 'ok' | 'info' | 'error'; text: string; vars?: Vars; raw?: boolean; actions?: NoticeAction[] } | null>(null);
  const booksRef = useRef(books);
  booksRef.current = books;
  useEffect(() => {
    if (!account) { setOwnedBookIds([]); return; }
    payments.purchases().then(setOwnedBookIds).catch(() => undefined);
  }, [account?.id]);
  // Back from paying for an audiobook narration (TASK-0008).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get('narration');
    if (!outcome || !account) return;
    const sessionId = params.get('session_id');
    params.delete('narration'); params.delete('session_id');
    window.history.replaceState(null, '', `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`);
    if (outcome === 'cancelled') { setCheckoutNotice({ tone: 'info', text: tk('Narration order cancelled. You have not been charged.') }); return; }
    if (outcome !== 'paid' || !sessionId) return;
    payments.confirmNarration(sessionId).catch(() => undefined).finally(() => setCheckoutNotice({
      tone: 'ok', text: tk('Payment received for your natural audiobook, thank you. An administrator approves it, usually within 2 working days; follow its progress under Publish, on your book. Your invoice is under "Orders & invoices".'),
    }));
  }, [account?.id]);
  // "Try it now" (2026-11-26): /?try=<tool> opens a book that has the full reader, on that tool.
  const [tryTool, setTryTool] = useState<TryTool | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tool = parseTryTool(params.get('try'));
    if (!tool || !books.length) return;
    const book = books.find((b) => b.hasReaderContent) ?? books[0]!;
    params.delete('try');
    window.history.replaceState(null, '', `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`);
    setTryTool(tool);
    void handleReadSample(book, { listen: tool === 'listen' });
  }, [books.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // Reading Studio (owner request 2026-12-24): /?open=<book id>&tool=<tool>&back=ri opens that book in the reader on
  // that tool (none: plain reading); closing the reader goes back to the Studio on the Reading Intelligence page.
  const backToStudio = useRef(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('open');
    if (!id) return;
    const tool = parseTryTool(params.get('tool'));
    backToStudio.current = params.get('back') === 'ri';
    for (const k of ['open', 'tool', 'back']) params.delete(k);
    window.history.replaceState(null, '', `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`);
    void (async () => {
      const book = booksRef.current.find((b) => b.id === id) ?? (await fetchFullBook(id).catch(() => null));
      if (!book) { setCheckoutNotice({ tone: 'info', text: tk('That book is no longer in the store.') }); return; }
      setTryTool(tool);
      await handleReadSample(book, { listen: tool === 'listen' });
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Closing the reader ends the "try" (the next book opens normally); only after it was open.
  const readerWasOpen = useRef(false);
  useEffect(() => {
    if (activeReadingBook) { readerWasOpen.current = true; return; }
    if (!readerWasOpen.current) return;
    readerWasOpen.current = false;
    setTryTool(null);
    if (backToStudio.current) {
      backToStudio.current = false;
      const root = import.meta.env.BASE_URL.replace(/\/$/, '');
      window.location.assign(`${pathForLang(`${root}/reading-intelligence`, siteLang, root)}#studio`);
    }
  }, [activeReadingBook]);
  // Reader Phase 3 (cycle 10): an invite link (?join=CODE) joins the reading group and opens its book.
  const readerApi = useEbookApi();
  const [joinGroupId, setJoinGroupId] = useState<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('join');
    if (!code || accountLoading) return;
    if (!account) { requireSignIn('joining a reading group', `/?join=${encodeURIComponent(code.slice(0, 10))}`); return; }
    params.delete('join');
    window.history.replaceState(null, '', `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`);
    readerApi.joinGroup(code).then(async (g) => {
      // A study group (TASK-0034) has no book: it opens in Study Together.
      if (g.bookId.startsWith('study.')) { const root = import.meta.env.BASE_URL.replace(/\/$/, ''); window.location.assign(`${pathForLang(`${root}/study-together`, siteLang, root)}#groups`); return; }
      setCheckoutNotice(g.bookTitle
        ? { tone: 'ok', text: tk('You joined the reading group "{name}" for {book}.'), vars: { name: g.name, book: g.bookTitle } }
        : { tone: 'ok', text: tk('You joined the reading group "{name}".'), vars: { name: g.name } });
      const book = await fetchFullBook(g.bookId).catch(() => null);
      if (book) { setJoinGroupId(g.id); await handleReadSample(book); }
    }).catch((e) => setCheckoutNotice(e instanceof Error ? { tone: 'error', text: e.message, raw: true } : { tone: 'error', text: tk('The invite link could not be used.') }));
  }, [account?.id, accountLoading]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Card (Stripe): ?checkout=success&session_id=…; crypto (CoinGate): ?crypto=paid&order=…; mobile money (pawaPay): ?mobilemoney=return&order=…
    const crypto = params.get('crypto');
    const mobile = params.get('mobilemoney') === 'return';
    const outcome = mobile ? 'success' : crypto ? (crypto === 'paid' ? 'success' : 'cancelled') : params.get('checkout');
    if (!outcome) return;
    const clearParams = () => {
      params.delete('checkout'); params.delete('session_id'); params.delete('crypto'); params.delete('order'); params.delete('mobilemoney'); params.delete('depositId');
      window.history.replaceState(null, '', `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`);
    };
    if (outcome === 'cancelled') { setCheckoutNotice({ tone: 'info', text: crypto ? tk('Crypto payment cancelled. Nothing was charged.') : tk('Checkout cancelled. You have not been charged.') }); clearParams(); return; }
    const sessionId = crypto || mobile ? params.get('order') : params.get('session_id');
    if (outcome !== 'success' || !sessionId || !account) return;
    let cancelled = false;
    setCheckoutNotice({ tone: 'info', text: mobile ? tk('Confirming your mobile money payment… Approve it on your phone with your PIN if you have not yet.') : crypto ? tk('Waiting for the network to confirm your crypto payment… This usually takes a few minutes; you can keep browsing.') : tk('Confirming your payment…') });
    (async () => {
      // Card payments confirm at once; some methods take a few seconds; crypto waits for block confirmations.
      for (let attempt = 0; attempt < (crypto ? 90 : mobile ? 60 : 15) && !cancelled; attempt += 1) {
        try {
          const result = mobile ? await payments.mobileMoneyStatus(sessionId) : crypto ? await payments.cryptoStatus(sessionId) : await payments.status(sessionId);
          // The catalogue may still be loading; wait for the bought books to appear in it.
          const bought = booksRef.current.filter((b) => result.bookIds.includes(b.id));
          // An audiobook add-on is not a separate library book.
          const ebookIds = result.bookIds.filter((id) => !isAudioAddOn(id));
          if (result.paid && (bought.length === ebookIds.length || attempt >= 5)) {
            setOwnedBookIds((ids) => [...new Set([...ids, ...result.bookIds])]);
            setCart((prev) => prev.filter((item) => !result.bookIds.includes(item.book.id)));
            setLibrary((prev) => [
              ...bought.filter((b) => !prev.some((i) => i.book.id === b.id)).map((book): UserLibraryItem => ({
                book, format: 'ebook', progressPercent: 0, currentChapterIndex: 0, currentParagraphIndex: 0,
                lastReadTimestamp: Date.now(), highlights: [], bookmarks: [],
              })),
              ...prev,
            ]);
            const audioOnly = !ebookIds.length;
            // Straight from the payment to the book (owner request 2026-11-22): one press to read or to listen.
            const audioIds = result.bookIds.filter(isAudioAddOn).map((id) => id.slice(0, -AUDIO_SUFFIX.length));
            const target = bought.length === 1 ? bought[0]! : audioOnly && audioIds.length === 1 ? booksRef.current.find((b) => b.id === audioIds[0]) : undefined;
            const actions: NoticeAction[] = target ? [
              ...(audioOnly ? [] : [{ label: tk('Read now'), onClick: () => { setCheckoutNotice(null); void handleReadSample(target); } }]),
              ...(isNarrated(target) ? [{ label: tk('Listen now'), onClick: () => { setCheckoutNotice(null); void handleReadSample(target, { listen: true }); } }] : []),
            ] : [{ label: tk('Go to my library'), onClick: () => { setCheckoutNotice(null); setLibraryDefaultTab('reading'); setActiveTab('library'); } }];
            const withAudio = result.bookIds.length > ebookIds.length;
            setCheckoutNotice({ tone: 'ok', actions, ...(audioOnly
              ? { text: tk('Payment received, thank you. The whole audiobook is yours: press “Listen now”, or open the book any time and choose “Listen to the audiobook”. Your invoice is under "Orders & invoices".') }
              : bought.length === 1
                ? { text: withAudio
                  ? tk('Payment received, thank you. "{title}" is in your library, ready to read and listen to. Your invoice is under "Orders & invoices".')
                  : tk('Payment received, thank you. "{title}" is in your library, ready to read. Your invoice is under "Orders & invoices".'), vars: { title: bought[0]!.title } }
                : { text: withAudio
                  ? tk('Payment received, thank you. Your books are in your library, ready to read and listen to. Your invoice is under "Orders & invoices".')
                  : tk('Payment received, thank you. Your books are in your library, ready to read. Your invoice is under "Orders & invoices".') }) });
            clearParams();
            return;
          }
          if (!result.paid && !result.pending) break;
        } catch { /* retry */ }
        await new Promise((resolve) => setTimeout(resolve, crypto || mobile ? 4000 : 2000));
      }
      if (!cancelled) {
        setCheckoutNotice({ tone: 'error', text: mobile
          ? tk('Your mobile money payment was not completed. If money left your wallet, your books appear in your library within a few minutes; otherwise nothing was charged and you can try again.')
          : crypto
          ? tk('Your crypto payment is not confirmed yet. If you sent it, your books appear in your library as soon as the network confirms it (CoinGate also e-mails you); an expired or underpaid payment is handled by CoinGate.')
          : tk('We could not confirm your payment yet. If you were charged, your books appear in your library within a few minutes; otherwise nothing was charged.') });
        clearParams();
      }
    })();
    return () => { cancelled = true; };
  }, [account?.id]);

  // Opening the cart refreshes each book from the catalogue, so it shows the price checkout charges.
  useEffect(() => {
    if (!isCartOpen || !cart.length) return;
    let cancelled = false;
    // An audiobook add-on (cycle 9) is priced from its eBook's catalogue entry.
    Promise.all(cart.map((item) => fetch(`/api/catalog/books/${encodeURIComponent(isAudioAddOn(item.book.id) ? item.book.id.slice(0, -AUDIO_SUFFIX.length) : item.book.id)}`)
      .then((res) => (res.ok ? res.json() : null)).then((data) => (data?.book as Book | undefined) ?? null)
      .then((b) => (b && isAudioAddOn(item.book.id) ? (audioOnSale(b) ? audioProductOf(b) : null) : b)).catch(() => null)))
      .then((fresh) => {
        if (cancelled) return;
        const byId = new Map(fresh.filter((b): b is Book => !!b).map((b) => [b.id, b]));
        setCart((prev) => {
          const changed = prev.some((item) => { const b = byId.get(item.book.id); return !!b && (b.price !== item.book.price || b.title !== item.book.title); });
          if (!changed) return prev;
          return prev.map((item) => {
            const b = byId.get(item.book.id);
            return b ? { ...item, book: { ...item.book, title: b.title, price: b.price, originalPrice: b.originalPrice, coverImage: b.coverImage, isDeal: b.isDeal } } : item;
          });
        });
      });
    return () => { cancelled = true; };
  }, [isCartOpen]);

  const requestCheckout = () => {
    if (!account) {
      const returnTo = normalizeCartReturn('/user-portal?resume=checkout');
      requireSignIn('checkout', returnTo);
      return false;
    }
    return true;
  };
  // Keep a ref to activeReadingBook so handleSaveProgress does not need it in dependencies
  const activeReadingBookRef = useRef(activeReadingBook);
  useEffect(() => {
    activeReadingBookRef.current = activeReadingBook;
  }, [activeReadingBook]);

  const handleSaveProgress = useCallback((chapterIndex: number, paragraphIndex: number, progressPct: number) => {
    // Public samples remain readable for guests, but reader progress belongs
    // only to an authenticated account.
    if (!account) return;
    const currentActive = activeReadingBookRef.current;
    if (!currentActive) return;
    const targetBook = currentActive.book;
    
    setLibrary((prev) => {
      const exists = prev.some((i) => i.book.id === targetBook.id);
      if (exists) {
        return prev.map((item) =>
          item.book.id === targetBook.id
            ? {
                ...item,
                currentChapterIndex: chapterIndex,
                currentParagraphIndex: paragraphIndex,
                progressPercent: Math.max(item.progressPercent, progressPct),
                lastReadTimestamp: Date.now(),
                finished: progressPct >= 100,
              }
            : item
        );
      } else {
        return [
          {
            book: targetBook,
            format: 'ebook',
            progressPercent: progressPct,
            currentChapterIndex: chapterIndex,
            currentParagraphIndex: paragraphIndex,
            lastReadTimestamp: Date.now(),
            highlights: [],
            bookmarks: [],
            finished: progressPct >= 100,
          },
          ...prev,
        ];
      }
    });
  }, []);

  const handleViewAllCategory = (genreName: string, formatName: 'all' | 'ebook' | 'audiobook' = 'all') => {
    setFilters((f) => ({
      ...f,
      genre: genreName,
      format: formatName,
      searchQuery: '',
    }));
    setActiveTab('store');
    // Scroll to catalog grid smoothly
    const catalogElement = document.getElementById('catalog-grid-section');
    if (catalogElement) {
      catalogElement.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const isFrontPage = activeTab === 'store' && !filters.searchQuery && filters.genre === 'All Genres';

  // Header and landing links: show the unfiltered front page, then scroll once it has rendered.
  const goToSection = (id: string) => {
    if (id === 'publish') { setActiveTab('publish'); window.scrollTo({ top: 0 }); return; }
    if (id.startsWith('requirements:')) {
      // A guide in "What a complete book needs" on the Publish page (Products → Printed books). Recorded first: a
      // signed-out visitor goes through sign-in and the Publish page opens the guide afterwards.
      showRequirements(id.slice('requirements:'.length) as RequirementsTab);
      setActiveTab('publish');
      window.scrollTo({ top: 0 });
      return;
    }
    if (id.startsWith('author-hub:')) {
      // Author hub tiles live on the Publish page (which asks visitors to sign in first).
      setActiveTab('publish');
      window.scrollTo({ top: 0 });
      const tile = id.slice('author-hub:'.length);
      [200, 700].forEach((ms) => setTimeout(() => window.dispatchEvent(new CustomEvent('bookatlas:author-hub', { detail: tile })), ms));
      return;
    }
    if (id === 'audiobook-publishing' && account) {
      // Signed in: the Publish page's "Natural audiobook narration" service, opened. Signed out: the landing section.
      setActiveTab('publish');
      window.scrollTo({ top: 0 });
      requestAnimationFrame(() => requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('bookatlas:open-service', { detail: 'narration' }))));
      return;
    }
    setActiveTab('store');
    setFilters((f) => ({ ...f, genre: 'All Genres', searchQuery: '' }));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  };

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-[#1c1d1f] flex flex-col antialiased">
      {checkoutNotice && (
        <div role="status" className={`fixed top-4 left-1/2 z-[90] w-[min(36rem,calc(100%-2rem))] -translate-x-1/2 rounded-xl border px-4 py-3 text-sm shadow-lg flex items-start gap-3 ${
          checkoutNotice.tone === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
            : checkoutNotice.tone === 'error' ? 'border-amber-200 bg-amber-50 text-amber-950' : 'border-slate-200 bg-white text-slate-800'
        }`}>
          <div className="flex-1">
            <p>{checkoutNotice.raw ? checkoutNotice.text : t(checkoutNotice.text, checkoutNotice.vars)}</p>
            {checkoutNotice.actions && checkoutNotice.actions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {checkoutNotice.actions.map((a, i) => (
                  <button key={a.label} type="button" onClick={a.onClick}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer ${i === 0 ? 'bg-emerald-700 text-white hover:bg-emerald-800' : 'bg-white text-emerald-900 ring-1 ring-inset ring-emerald-300 hover:bg-emerald-100'}`}>
                    {t(a.label)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button onClick={() => setCheckoutNotice(null)} className="text-xs font-semibold opacity-70 hover:opacity-100 cursor-pointer" aria-label={t('Dismiss')}>{t('Close')}</button>
        </div>
      )}
      
      {/* Top Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        searchQuery={filters.searchQuery}
        setSearchQuery={(q) => setFilters((f) => ({ ...f, searchQuery: q }))}
        selectedGenre={filters.genre}
        setSelectedGenre={(g) => setFilters((f) => ({ ...f, genre: g }))}
        cartCount={cart.length}
        wishlistCount={wishlist.length}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenWishlist={openWishlist}
        onOpenArchitectureGuide={() => setIsArchitectureGuideOpen(true)}
        onOpenAIMatchmaker={() => requireAiAccess(tk('BooksAtlas Matchmaker'), tk('Personal book suggestions, matched to your mood and favourite themes.'), () => setIsAIMatchmakerOpen(true))}
        onOpenAIHub={() => requireAiAccess(tk('Reading Companion'), tk('Talk about books, hear them read aloud, and explore ideas with a companion that knows your taste.'), () => setIsAIHubOpen(true))}
        onOpenChat={() => requireAiAccess(tk('Interactive Literary Assistant'), tk('Talk about books with your reading companion.'), () => setIsChatOpen(true))}
        onOpenVoice={() => requireAiAccess(tk('Live Voice Companion'), tk('Talk out loud about books with your voice companion.'), () => setIsVoiceOpen(true))}
        onOpenVideo={() => setIsVideoOpen(true)}
        onOpenSearch={() => requireAiAccess(tk('Search Grounding Literary Radar'), tk('Get real-time bestseller trends and literary news grounded in live Google Search.'), () => setIsSearchOpen(true))}
        onOpenDocs={() => setIsDocsOpen(true)}
        currency={currency}
        setCurrency={setCurrency}
        isAdminAuthenticated={isAdminAuthenticated}
        adminEmail={adminEmail}
        onOpenAdminAuth={openAdminAuthForFeature}
        onAdminLogout={handleAdminLogout}
        registeredUser={registeredUser}
        categoryCounts={facets ? Object.fromEntries(facets.categories.map((c) => [c.name, c.count])) : null}
        onNavigateSection={goToSection}
      />


      {/* Publishing landing on the unfiltered front page; the bookstore follows below */}
      {isFrontPage && (
        <PublishingLanding
          books={books}
          onOpenBook={(b) => setSelectedBookForDetail(b)}
          onBrowseStore={() => goToSection('bookstore')}
          onNavigateSection={goToSection}
        />
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-8 pb-24 lg:pb-8">
        <React.Suspense fallback={<p role="status" className="py-16 text-center text-sm text-slate-500">{t('Loading…')}</p>}>
        
        {/* VIEW 1: SINGLE MANAGER OPERATIONS STUDIO (SECURED ADMIN ZONE) */}
        {activeTab === 'manager' ? (
          isAdminAuthenticated ? (
            <ManagerPortal
              books={books}
              onAddBook={handleAddBook}
              onUpdateBook={handleUpdateBook}
              onDeleteBook={handleDeleteBook}
              onPreviewBook={handleReadSample}
              onReturnToStore={() => setActiveTab('store')}
              onOpenAIHub={() => requireAiAccess(tk('Reading Companion'), tk('Talk about books, hear them read aloud, and explore ideas with a companion that knows your taste.'), () => setIsAIHubOpen(true))}
              onOpenChat={() => requireAiAccess(tk('Interactive Literary Assistant'), tk('Talk about books with your reading companion.'), () => setIsChatOpen(true))}
              onOpenVoice={() => requireAiAccess(tk('Live Voice Companion'), tk('Talk out loud about books with your voice companion.'), () => setIsVoiceOpen(true))}
              onOpenVideo={() => setIsVideoOpen(true)}
              onOpenSearch={() => requireAiAccess(tk('Search Grounding Literary Radar'), tk('Get real-time bestseller trends and literary news grounded in live Google Search.'), () => setIsSearchOpen(true))}
              onOpenDocs={() => setIsDocsOpen(true)}
              currencySymbol={currencySymbol}
              adminEmail={adminEmail}
              onAdminLogout={handleAdminLogout}
            />
          ) : (
            <div className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200 shadow-xl max-w-2xl mx-auto text-center space-y-6 my-12 animate-scaleUp">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-inner">
                <Lock className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-700 bg-amber-100/70 px-3 py-1 rounded-full border border-amber-200">
                  {t('Secured Administrator Zone')}
                </span>
                <h2 className="text-2xl font-serif font-bold text-slate-900">
                  {t('Manager Studio is Locked')}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                  {t('This operational studio is restricted to verified administrator accounts. Sign in with an authorized account to proceed.')}
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  onClick={() => openAdminAuthForFeature(t('BooksAtlas Master Operations Studio'), () => setActiveTab('manager'))}
                  className="w-full sm:w-auto px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Unlock className="w-4 h-4" />
                  <span>{t('Sign in as administrator')}</span>
                </button>
                <button
                  onClick={() => setActiveTab('store')}
                  className="w-full sm:w-auto px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer"
                >
                  {t('Return to Storefront')}
                </button>
              </div>
            </div>
          )
        ) : activeTab === 'publish' ? (
          <EbookPublishing />
        ) : activeTab === 'library' ? (

          /* User's Bookshelf View */
          <MyLibraryView
            library={library}
            wishlist={wishlist}
            language={language}
            userEmail={registeredUser?.email || ''}
            userName={registeredUser?.name || t('Reader')}
            initialTab={libraryDefaultTab}
            onOpenReader={(item) => {
              setActiveReadingBook({
                book: item.book,
                chapterIndex: item.currentChapterIndex,
                paragraphIndex: item.currentParagraphIndex,
              });
            }}
            onListen={(item) => {
              setActiveAudiobook(null);
              setActiveReadingBook({ book: item.book, chapterIndex: item.currentChapterIndex, paragraphIndex: item.currentParagraphIndex, listen: true });
            }}
            onOpenBookDetail={(book) => setSelectedBookForDetail(book)}
            onRemoveFromLibrary={(id) => setLibrary((prev) => prev.filter((i) => i.book.id !== id))}
            onRemoveFromWishlist={(id) => setWishlist((prev) => prev.filter((b) => b.id !== id))}
            onAddToCart={handleAddToCart}
            onExploreStore={() => setActiveTab('store')}
          />
        ) : (
          /* Store View (eBooks, Audiobooks, BooksAtlas Plus, Deals) */
          <>
            {isFrontPage && (
              <div id="bookstore" className="scroll-mt-36 lg:scroll-mt-44 pt-6 text-center space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-600">{t('Bookstore')}</p>
                <h2 className="text-3xl sm:text-4xl font-serif font-bold text-slate-900">{t('The BooksAtlas bookstore')}</h2>
                <p className="text-sm text-slate-600">{t('eBooks and audiobooks you can read and listen to right in your browser.')}</p>
              </div>
            )}

            {/* Editorial Hero Carousel (shown on general store view) */}
            {isFrontPage && (
              <HeroCarousel
                books={[...onSalePicks, ...books.filter((b) => !onSalePicks.some((s) => s.id === b.id))]}
                onOpenBookDetail={(b) => setSelectedBookForDetail(b)}
                onReadSample={handleReadSample}
                onAddToCart={handleAddToCart}
                onExploreBookatlasPlus={() => setActiveTab('bookatlasplus')}
              />
            )}

            {/* Special Section Banners for Sub-Tabs */}
            {activeTab === 'bookatlasplus' && (
              <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-purple-900 text-white rounded-2xl p-6 sm:p-8 shadow-lg flex flex-col md:flex-row items-center justify-between gap-6 border border-indigo-400/20">
                <div className="space-y-2 max-w-xl">
                  <span className="text-xs font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full flex items-center gap-1 w-fit text-amber-300">
                    <Sparkles className="w-3.5 h-3.5" /> {t('BooksAtlas Plus Unlimited')}
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-serif font-extrabold text-white">
                    {t('Read & Listen All You Want for {price} every {days} days', { price: formatPrice(PLUS_PRICE), days: PLUS_DAYS })}
                  </h1>
                  <p className="text-xs sm:text-sm text-indigo-100">
                    {unlimited ? t('Your membership is active: open any book below and read or listen to all of it.') : t('Every book marked Plus and its audiobook, the audiobooks of our free classics, the reading tools and Inner Atlas. No due dates. Cancel online at any time.')}
                  </p>
                </div>
                <Link href="/plus" data-testid="plus-banner-link" className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-amber-400 px-6 text-sm font-bold text-slate-950 hover:bg-amber-300">
                  {unlimited ? t('Manage membership') : t('Subscribe')}
                </Link>
              </div>
            )}

            {activeTab === 'deals' && (
              <div className="bg-gradient-to-r from-amber-600 to-amber-700 text-white rounded-2xl p-6 shadow-md flex items-center justify-between">
                <div>
                  <h1 className="text-xl sm:text-2xl font-serif font-extrabold">
                    {t('Today’s Daily Deals & Free eBooks')}
                  </h1>
                  <p className="text-xs text-amber-100 mt-0.5">
                    {t('Titles with a lower price right now.')}
                  </p>
                </div>

              </div>
            )}

            {/* Netflix-Style Horizontal Product Carousels & Editorial Blocks */}
            {activeTab === 'store' && !filters.searchQuery && filters.genre === 'All Genres' && (
              <div className="space-y-8 my-6">
                <SharedListShelf onOpen={(b) => setSelectedBookForDetail(b)} wishlistIds={wishlist.map((w) => w.id)} onToggleWishlist={handleToggleWishlist} />
                <ContinueShelf onOpen={continueBook} />
                {account && <FollowedShelf accountId={account.id} onOpen={openBookById} />}

                {/* Category Quick Pills */}
                <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
                  {[
                    { name: tk('✨ All Categories'), genre: 'All Genres' },
                    { name: tk('🌍 African Literature & Classics'), genre: 'African Literature & Classics' },
                    { name: tk('🚀 Afrofuturism & Speculative'), genre: 'Afrofuturism & Speculative Fiction' },
                    { name: tk('👁️ Consciousness & Wisdom'), genre: 'Consciousness & Ancient Wisdom' },
                    { name: tk('☥ Kemetic Science & Geometry'), genre: 'Kemetic Science & Sacred Geometry' },
                    { name: tk('🔮 Metaphysics & Quantum'), genre: 'Metaphysics & Higher Dimensions' },
                    { name: tk('🌌 Sci-Fi & Fantasy'), genre: 'Sci-Fi & Fantasy' },
                    { name: tk('🕵️ Mystery & Thriller'), genre: 'Mystery & Suspense' },
                    { name: tk('🏛️ Dutch & European Classics'), genre: 'Dutch & European Classics' },
                    { name: tk('💡 Self-Improvement'), genre: 'Self-Improvement & Psychology' },
                  ].map((cat) => (
                    <button
                      key={cat.name}
                      onClick={() => handleViewAllCategory(cat.genre)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 transition-colors cursor-pointer shadow-2xs"
                    >
                      {t(cat.name)}
                    </button>
                  ))}
                </div>

                {onSalePicks.length > 0 && <HorizontalProductCarousel
                  title={t('Now on sale')}
                  subtitle={t('Read and listen today, on any device, wherever you are.')}
                  badge={t('Available now')}
                  icon={<ShoppingBag className="w-5 h-5 text-emerald-700" />}
                  books={onSalePicks}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />}

                {/* Carousel 1: African Literature, Afrofuturism & Pan-African Classics */}
                <HorizontalProductCarousel
                  title={t('African Literature & Pan-African Renaissance')}
                  subtitle={t('From ancient Timbuktu manuscripts to cosmic Dogon astronomy & contemporary diaspora classics')}
                  badge={t('🌍 African Spotlight')}
                  icon={<Globe className="w-5 h-5 text-amber-600" />}
                  books={africanLitPicks}
                  onViewAll={() => handleViewAllCategory('African Literature & Classics')}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />

                {/* Read smarter (owner request 2026-11-26): the Reading Intelligence tools and the children's programs. */}
                <ReadingIntelligenceShowcase onOpenBook={() => handleViewAllCategory('All Genres')} />

                {/* Carousel 2: Consciousness Community, Kemetic Science & Quantum Wisdom */}
                <HorizontalProductCarousel
                  title={t('Consciousness Community & Sacred Wisdom')}
                  subtitle={t("Kemetic sciences, the 42 Laws of Ma'at, bio-resonance, and quantum mind mastery")}
                  badge={t('👁️ Consciousness')}
                  icon={<Compass className="w-5 h-5 text-emerald-600" />}
                  books={consciousnessPicks}
                  onViewAll={() => handleViewAllCategory('Consciousness & Ancient Wisdom')}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />

                {/* Recommended reading (owner request 2026-12-10): books in copyright that BooksAtlas recommends and links to; it does not sell them. */}
                {recommendedPicks.length > 0 && <HorizontalProductCarousel
                  title={t('Recommended reading')}
                  subtitle={t('Classic books on Gnosticism, early Christianity and the Western esoteric tradition, chosen by BooksAtlas and sold by other shops')}
                  badge={t('Recommended')}
                  icon={<Library className="w-5 h-5 text-emerald-700" />}
                  books={recommendedPicks}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />}

                {/* Free classics (owner request 2026-12-22): public-domain books hosted in the reader, after the owner's own shelves. */}
                {classicPicks.length > 0 && <HorizontalProductCarousel
                  title={t('Free classics')}
                  subtitle={t('Great books that belong to everyone: read them free in the BooksAtlas reader, and listen with your device’s voice')}
                  badge={t('Free')}
                  icon={<BookOpen className="w-5 h-5 text-emerald-700" />}
                  books={classicPicks}
                  onViewAll={() => handleViewAllCategory('Free Classics')}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />}

                {/* Audiobook bundles (owner request 2026-12-22): narrated free classics for one low price. */}
                <AudioBundles ownedIds={ownedBookIds} onAddToCart={handleAddToCart} />

                {/* School books (owner request 2026-12-22): Cameroon's MINESEC official list and nursery and primary books; the set books in the public domain are free in the reader. */}
                {schoolPicks.length > 0 && <HorizontalProductCarousel
                  title={t('School books for Cameroon')}
                  subtitle={t('Nursery, primary and secondary books, with the MINESEC official list for 2024/2025. Public-domain set books are free to read here')}
                  badge={t('Schools')}
                  icon={<GraduationCap className="w-5 h-5 text-indigo-700" />}
                  books={schoolPicks}
                  onViewAll={() => handleViewAllCategory('School Set Books')}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />}

                {/* Carousel 3: Atlantean Curated Picks & Trending in the Netherlands */}
                <HorizontalProductCarousel
                  title={t('Trending in the Netherlands & Europe')}
                  subtitle={t('Curated by Atlantean Globals Services editorial team in Zwolle')}
                  badge={t('Curator Choice')}
                  icon={<Award className="w-5 h-5 text-amber-500" />}
                  books={amsterdamPicks}
                  onViewAll={() => handleViewAllCategory('Dutch & European Classics')}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />

                {/* Carousel 2: BooksAtlas Plus Unlimited */}
                <HorizontalProductCarousel
                  title={t('BooksAtlas Plus: Unlimited Reading & Listening')}
                  subtitle={t('Open to members in full, with the audiobook when there is one')}
                  badge={t('Included in Plus')}
                  icon={<Sparkles className="w-5 h-5 text-indigo-600" />}
                  books={plusPicks}
                  onViewAll={() => setActiveTab('bookatlasplus')}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />

                {/* Promotional Featured-Book Spotlight Banner */}
                {featuredSpotlight && (
                  <PromotionalFeatureBanner
                    featuredBook={featuredSpotlight}
                    onOpenDetail={(b) => setSelectedBookForDetail(b)}
                    onReadSample={handleReadSample}
                    onAddToCart={handleAddToCart}
                    currencySymbol={currencySymbol}
                  />
                )}

                {/* Carousel 3: Bestselling Sci-Fi & Speculative Masterpieces */}
                <HorizontalProductCarousel
                  title={t('Science Fiction & Cosmic Sagas')}
                  subtitle={t('Imaginative future worlds, deep space exploration, and AI dystopias')}
                  badge={t('Top Rated')}
                  icon={<BookOpen className="w-5 h-5 text-indigo-500" />}
                  books={sciFiPicks}
                  onViewAll={() => handleViewAllCategory('Sci-Fi & Fantasy')}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />

                {/* Editorial Content Blocks */}
                <EditorialCuratorBlock
                  onExploreGenre={(genre) => handleViewAllCategory(genre)}
                  onOpenMatchmaker={() => requireAiAccess(tk('BooksAtlas Matchmaker'), tk('Personal book suggestions, matched to your mood and favourite themes.'), () => setIsAIMatchmakerOpen(true))}
                />

                {/* Carousel 4: Immersive Audiobooks with Narrator Previews */}
                <HorizontalProductCarousel
                  title={t('Audiobooks')}
                  subtitle={t('Hear a free sample of every audiobook on any device')}
                  badge={t('Audio Exclusive')}
                  icon={<Headphones className="w-5 h-5 text-purple-600" />}
                  books={audioPicks}
                  onViewAll={() => handleViewAllCategory('All Genres', 'audiobook')}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />

                {/* Carousel 5: Thrillers & Crime */}
                <HorizontalProductCarousel
                  title={t('Atmospheric Thrillers & Crime Fiction')}
                  subtitle={t('Page-turners, psychological suspense, and gripping whodunits')}
                  badge={t('Page-turners')}
                  books={thrillerPicks}
                  onViewAll={() => handleViewAllCategory('Mystery & Suspense')}
                  onOpenDetail={(b) => setSelectedBookForDetail(b)}
                  onReadSample={handleReadSample}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onPlayAudioSample={playAudioSample}
                  wishlistIds={wishlist.map((w) => w.id)}
                  currencySymbol={currencySymbol}
                />
              </div>
            )}

            {/* Main Catalog Grid with Filter Sidebar */}
            <div id="catalog-grid-section" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pt-4">
              
              {/* Left Filters Sidebar */}
              <div className="lg:col-span-3">
                {(() => {
                  const sidebar = (
                    <FilterSidebar
                      filters={filters}
                      setFilters={setFilters}
                      totalResults={totalBooks}
                      languages={(facets?.languages ?? []).map((l) => l.name).sort()}
                      categoryCounts={facets ? Object.fromEntries(facets.categories.map((c) => [c.name, c.count])) : null}
                      catalogTotal={facets?.total ?? null}
                    />
                  );
                  // Phones and tablets: a Filters button with a bottom sheet; the sidebar from desktop width.
                  return (<>
                    <div className="hidden lg:block">{sidebar}</div>
                    <MobileFilters total={totalBooks}>{sidebar}</MobileFilters>
                  </>);
                })()}
              </div>

              {/* Right Book Catalog Grid */}
              <div className="lg:col-span-9 space-y-6">
                
                {/* Catalog Controls Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {filters.genre !== 'All Genres' ? t(filters.genre) : activeTab === 'audiobooks' ? t('Audiobook Collection') : activeTab === 'deals' ? t('Special Offers') : t('Complete Bookstore Catalog')}
                    </h2>
                    <p role="status" aria-live="polite" className="text-xs text-slate-500">
                      {catalogPage.loading && !filteredBooks.length ? t('Searching…') : t('Showing {shown} of {total} titles', { shown: formatNumber(filteredBooks.length), total: formatNumber(totalBooks) })}
                    </p>
                  </div>

                  {/* Sorting dropdown */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-500 font-medium flex items-center gap-1">
                      <ArrowUpDown className="w-3.5 h-3.5" /> {t('Sort By:')}
                    </span>
                    <SelectBox
                      aria-label={t('Sort by')}
                      value={filters.sortBy}
                      onChange={(e) => setFilters((f) => ({ ...f, sortBy: e.target.value as any }))}
                      className="bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-900 font-semibold py-1.5 px-3 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-600 cursor-pointer"
                    >
                      <option value="featured">{t('Featured & Editorial Picks')}</option>
                      <option value="bestseller">{t('Bestselling Rank')}</option>
                      <option value="rating">{t('Highest Rated (★)')}</option>
                      <option value="priceAsc">{t('Price: Low to High')}</option>
                      <option value="priceDesc">{t('Price: High to Low')}</option>
                      <option value="newest">{t('New Releases')}</option>
                    </SelectBox>
                  </div>
                </div>

                {/* The finished audiobooks are shown, but the full list did not load. */}
                {fromShelf && catalogPage.error && filteredBooks.length > 0 && (
                  <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <span className="flex-1">{catalogPage.error}</span>
                    <button type="button" onClick={catalogPage.retry} className="min-h-11 rounded-lg bg-amber-700 px-4 text-xs font-bold text-white hover:bg-amber-600 cursor-pointer">{t('Try again')}</button>
                  </div>
                )}

                {/* Books Grid */}
                {catalogPage.error && !filteredBooks.length ? (
                  <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <span className="flex-1">{catalogPage.error}</span>
                    <button type="button" onClick={catalogPage.retry} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-500 cursor-pointer">{t('Try again')}</button>
                  </div>
                ) : catalogPage.loading && !filteredBooks.length ? (
                  <div className="space-y-3">
                    {catalogPage.slow && <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{t('BooksAtlas is busier than usual. Still loading…')}</p>}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-6" aria-hidden>
                      {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[3/5] rounded-xl bg-slate-200/70 animate-pulse" />)}
                    </div>
                  </div>
                ) : filteredBooks.length === 0 && filters.genre !== 'All Genres' && !filters.searchQuery.trim() && filters.format === 'all' && filters.priceCategory === 'all' && !filters.minRating && !filters.bookatlasPlusOnly && (!filters.language || filters.language === 'all') ? (
                  // A category with no books at all (not a narrowed search): invite authors to publish the first one.
                  <EmptyCategory
                    category={filters.genre}
                    onBrowseAll={() => setFilters((f) => ({ ...f, genre: 'All Genres' }))}
                    onHowItWorks={() => goToSection('how-it-works')}
                  />
                ) : filteredBooks.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                    <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
                    <h3 className="text-base font-bold text-slate-900">{t('No books found matching your filters')}</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      {t('Try clearing some filters or searching for different titles or authors.')}
                    </p>
                    <button
                      onClick={() => {
                        setFilters({
                          searchQuery: '',
                          genre: 'All Genres',
                          format: 'all',
                          priceCategory: 'all',
                          minRating: 0,
                          sortBy: 'featured',
                          bookatlasPlusOnly: false,
                        });
                      }}
                      className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-500 cursor-pointer shadow-sm"
                    >
                      {t('Reset Filters')}
                    </button>
                  </div>
                ) : (
                  <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-6">
                    {filteredBooks.map((book) => (
                      <div key={book.id} className="[content-visibility:auto] [contain-intrinsic-size:auto_420px]">
                      <BookCard
                        book={book}
                        onOpenDetail={(b) => setSelectedBookForDetail(b)}
                        onReadSample={handleReadSample}
                        onAddToCart={handleAddToCart}
                        onToggleWishlist={handleToggleWishlist}
                        onPlayAudioSample={playAudioSample}
                        isWishlisted={wishlist.some((w) => w.id === book.id)}
                        currencySymbol={currencySymbol}
                      />
                      </div>
                    ))}
                  </div>
                  {catalogPage.hasMore && (
                    <LoadMoreSentinel loading={catalogPage.loading} onLoadMore={catalogPage.loadMore} />
                  )}
                  </>
                )}

              </div>
            </div>
          </>
        )}

        </React.Suspense>
      </main>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-400 text-xs pb-28 mt-20 border-t border-slate-800 sm:py-12">
        {/* Phones: fold-out sections, language, new-book e-mails, logo and legal links. */}
        <MobileFooter
          signedIn={!!registeredUser}
          newBookEmails={async () => { await readerApi.setNewBookEmails(true); }}
          onEmailPreferences={() => { setUnsubTargetEmail(registeredUser?.email || ''); setIsUnsubscribeModalOpen(true); }}
          sections={[
            { title: t('About BooksAtlas'), note: t('The eBook store and in-browser reader by Atlantean Globals Services, registered in the Netherlands. Discover eBooks and audiobooks chosen with care, from independent authors and timeless classics.'), links: [] },
            { title: t('Store & Formats'), links: [
              { label: t('All eBooks'), onSelect: () => setActiveTab('store') },
              { label: t('Audiobooks'), onSelect: () => setActiveTab('audiobooks') },
              { label: t('BooksAtlas Plus Unlimited'), onSelect: () => setActiveTab('bookatlasplus') },
              { label: t('Daily Deals Under {price}', { price: formatPrice(4.99) }), onSelect: () => setActiveTab('deals') },
            ] },
            { title: t('Reading Experience'), links: [
              { label: t('BooksAtlas Matchmaker'), accent: <Sparkles className="h-4 w-4 text-purple-400" aria-hidden />, onSelect: () => requireAiAccess(tk('BooksAtlas Matchmaker'), tk('Personal book suggestions, matched to your mood and favourite themes.'), () => setIsAIMatchmakerOpen(true)) },
              { label: t('My Bookshelf & Reading Progress'), onSelect: () => setActiveTab('library') },
            ] },
            { title: t('Buying on BooksAtlas'), note: t('Your book opens in the BooksAtlas reader right after payment. Prices include VAT. Payments are handled by Stripe.'), links: [
              { label: t('Read our refund policy'), href: `${import.meta.env.BASE_URL}refunds`, accent: <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden /> },
            ] },
          ]} />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 hidden sm:grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          
          <div className="space-y-3">
            <img src={`${import.meta.env.BASE_URL}logo-96.webp`} srcSet={`${import.meta.env.BASE_URL}logo-96.webp 1x, ${import.meta.env.BASE_URL}logo-192.webp 2x`} alt="BooksAtlas" width={344} height={96} loading="lazy" className="h-12 w-auto drop-shadow-[0_0_10px_rgba(250,204,21,0.45)]" />
            <p className="text-slate-400 leading-relaxed text-[11px]">
              {t('The eBook store and in-browser reader by Atlantean Globals Services, registered in the Netherlands. Discover eBooks and audiobooks chosen with care, from independent authors and timeless classics.')}
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-white uppercase tracking-wider text-[11px]">{t('Store & Formats')}</h4>
            <ul className="space-y-0.5 [&>li>button]:min-h-6">
              <li><button onClick={() => setActiveTab('store')} className="hover:text-white cursor-pointer">{t('All eBooks')}</button></li>
              <li><button onClick={() => setActiveTab('audiobooks')} className="hover:text-white cursor-pointer">{t('Audiobooks')}</button></li>
              <li><button onClick={() => setActiveTab('bookatlasplus')} className="hover:text-white cursor-pointer">{t('BooksAtlas Plus Unlimited')}</button></li>
              <li><button onClick={() => setActiveTab('deals')} className="hover:text-white cursor-pointer">{t('Daily Deals Under {price}', { price: formatPrice(4.99) })}</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-white uppercase tracking-wider text-[11px]">{t('Reading Experience')}</h4>
            <ul className="space-y-0.5 [&>li>button]:min-h-6">
              <li><button onClick={() => requireAiAccess(tk('BooksAtlas Matchmaker'), tk('Personal book suggestions, matched to your mood and favourite themes.'), () => setIsAIMatchmakerOpen(true))} className="hover:text-white cursor-pointer flex items-center gap-1"><Sparkles className="w-3 h-3 text-purple-400" /> {t('BooksAtlas Matchmaker')}</button></li>
              <li><button onClick={() => setActiveTab('library')} className="hover:text-white cursor-pointer">{t('My Bookshelf & Reading Progress')}</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-white uppercase tracking-wider text-[11px]">{t('Buying on BooksAtlas')}</h4>
            <p className="text-[11px] text-slate-400">
              {t('Your book opens in the BooksAtlas reader right after payment. Prices include VAT. Payments are handled by Stripe.')}
            </p>
            <a href={`${import.meta.env.BASE_URL}refunds`} className="pt-2 inline-flex items-center gap-1.5 text-emerald-400 font-semibold text-[11px] hover:text-emerald-300 underline-offset-2 hover:underline">
              <ShieldCheck className="w-4 h-4" />
              <span>{t('Read our refund policy')}</span>
            </a>
          </div>

        </div>

        <SocialLinks className="mt-10 hidden sm:block" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 hidden sm:block"><div className="pt-8 border-t border-slate-800 flex flex-col items-center text-center gap-4 text-[11px] text-slate-400">
          <p>{t('© 2026 Atlantean Globals Services (Netherlands), KvK 89423496. All rights reserved. BooksAtlas™ eBook Store & Reader.')}</p>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
            <a href={`${import.meta.env.BASE_URL}privacy`} className="inline-flex min-h-6 items-center text-slate-400 hover:text-slate-200 underline">
              {t('Privacy Notice')}
            </a>
            <a href={`${import.meta.env.BASE_URL}legal`} className="inline-flex min-h-6 items-center text-slate-400 hover:text-slate-200 underline">
              {t('Legal Notice')}
            </a>
            <a href={`${import.meta.env.BASE_URL}refunds`} className="inline-flex min-h-6 items-center text-slate-400 hover:text-slate-200 underline">
              {t('Refund Policy')}
            </a>
            <button onClick={() => setIsArchitectureGuideOpen(true)} className="inline-flex min-h-6 items-center hover:text-white underline cursor-pointer">
              {t('Technical Architecture & EPUB Specs')}
            </button>
            <button 
              onClick={() => {
                setUnsubTargetEmail(registeredUser?.email || '');
                setIsUnsubscribeModalOpen(true);
              }} 
              className="text-slate-400 hover:text-slate-200 underline cursor-pointer"
            >
              {t('Email Preferences & 1-Click Opt-Out')}
            </button>
          </div>
        </div></div>
      </footer>

      {/* Floating Audiobook Player Dock */}
      {activeAudiobook && (
        <AudiobookPlayerDock
          book={activeAudiobook}
          onClose={() => setActiveAudiobook(null)}
          onOpenDetail={(b) => setSelectedBookForDetail(b)}
          onReadSample={(b) => void handleReadSample(b)}
          onAddToCart={handleAddToCart}
          owned={ownedBookIds.includes(activeAudiobook.id) || (unlimited && plusOpensBook(activeAudiobook))}
          currencySymbol={currencySymbol}
        />
      )}

      {/* Book Detail Modal */}
      {authorSlug && (
        <AuthorProfileModal slug={authorSlug}
          onClose={() => { setAuthorSlug(null); if (authorSlugFromPath()) window.history.replaceState(null, '', import.meta.env.BASE_URL); }}
          onOpenBook={(b) => { setAuthorSlug(null); setSelectedBookForDetail(b); }} />
      )}
      <BookDetailModal
        book={selectedBookForDetail}
        onClose={() => { const id = selectedBookForDetail?.id; setSelectedBookForDetail(null); focusOpener(id); }}
        // The reader replaces the book window; it used to open behind it (found 2026-11-16).
        onReadSample={(b) => { setSelectedBookForDetail(null); void handleReadSample(b); }}
        onListen={handleListen}
        onAddToCart={handleAddToCart}
        onToggleWishlist={handleToggleWishlist}
        onPlayAudioSample={playAudioSample}
        isWishlisted={selectedBookForDetail ? wishlist.some((w) => w.id === selectedBookForDetail.id) : false}
        owned={selectedBookForDetail ? ownedBookIds.includes(selectedBookForDetail.id) : false}
        ownsAudio={selectedBookForDetail ? ownedBookIds.includes(`${selectedBookForDetail.id}.audio`) : false}
        currencySymbol={currencySymbol}
        unlimited={unlimited}
        hasAiAccess={hasAiAccess}
        onRequireAiAccess={requireAiAccess}
      />

      {/* In-Browser eReader Modal */}
      {activeReadingBook && (
        // A crash inside the reader shows a way back instead of emptying the whole page (2026-11-25).
        <ErrorBoundary resetKey={activeReadingBook.book.id} FallbackComponent={({ resetError }) => (
          <div role="alertdialog" aria-labelledby="reader-crash-title" className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/70 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
              <h2 id="reader-crash-title" className="text-lg font-bold text-slate-900">{t('The reader stopped unexpectedly')}</h2>
              <p className="mt-2 text-sm text-slate-600">{t('We have been told about it. Your place in the book is saved.')}</p>
              <div className="mt-5 flex justify-center gap-2">
                <button type="button" onClick={resetError} className="cursor-pointer rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500">{t('Open it again')}</button>
                <button type="button" onClick={() => { setActiveReadingBook(null); setJoinGroupId(null); }} className="cursor-pointer rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">{t('Close')}</button>
              </div>
            </div>
          </div>
        )}>
        <React.Suspense fallback={null}>
        <EReaderModal
          book={activeReadingBook.book}
          onClose={() => { setActiveReadingBook(null); setJoinGroupId(null); }}
          onAddToCart={handleAddToCart}
          openGroupId={joinGroupId}
          initialChapterIndex={activeReadingBook.chapterIndex}
          initialParagraphIndex={activeReadingBook.paragraphIndex}
          autoListen={!!activeReadingBook.listen}
          initialTool={tryTool}
          onSaveProgress={handleSaveProgress}
          hasAiAccess={hasAiAccess}
          onRequireAiAccess={requireAiAccess}
        />
        </React.Suspense>
        </ErrorBoundary>
      )}

      {/* Slide-out Cart Drawer */}
      <StartBookDialog />
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        onRemoveItem={handleRemoveFromCart}
        onCheckout={requestCheckout}
        isAuthenticated={!!account}
        currencySymbol={currencySymbol}
      />
      {showGuestCartMerge && account && guestCart.length > 0 && (
        <AppModal onClose={dismissGuestCartMerge} label={t('Your guest cart')} overlayClassName="z-[80] grid place-items-center bg-slate-950/60 p-4">
          <section aria-labelledby="guest-cart-title" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <h2 id="guest-cart-title" className="text-xl font-bold text-slate-950">{t('Your guest cart')}</h2>
            <p className="text-sm leading-relaxed text-slate-600">
              {tn(guestCart.length,
                'You added {n} book while browsing. Choose whether to merge these specific books into your reader account. Your bookshelf and saved data stay separate.',
                'You added {n} books while browsing. Choose whether to merge these specific books into your reader account. Your bookshelf and saved data stay separate.')}
            </p>
            <ul className="max-h-44 space-y-2 overflow-y-auto" aria-label={t('Books in the guest cart')}>
              {guestCart.map((item, index) => <li className="flex justify-between gap-3 border-b border-slate-100 py-2 text-sm" key={`${item.book.id}-${index}`}>
                <span className="font-medium text-slate-800">{item.book.title}</span>
                <span className="shrink-0 text-slate-500">{item.format === 'audiobook' ? t('Audiobook') : t('eBook')}</span>
              </li>)}
            </ul>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" onClick={mergeGuestCart} className="min-h-12 flex-1 rounded-xl bg-indigo-700 px-4 font-bold text-white">{t('Merge these books')}</button>
              <button type="button" onClick={dismissGuestCartMerge} className="min-h-12 rounded-xl border border-slate-300 px-4 font-semibold text-slate-800">{t('Keep as guest cart')}</button>
            </div>
            <p className="text-xs text-slate-500">{t('Only these new guest-cart items are offered. Older browser data is never imported.')}</p>
          </section>
        </AppModal>
      )}

      {/* AI Book Matchmaker Modal */}
      <Deferred when={isAIMatchmakerOpen}>
        <AIMatchmakerModal
          isOpen={isAIMatchmakerOpen}
          onClose={() => setIsAIMatchmakerOpen(false)}
          books={books}
          onOpenBookDetail={(b) => setSelectedBookForDetail(b)}
          onReadSample={handleReadSample}
          onAddToCart={handleAddToCart}
        />
      </Deferred>

      {/* AI Feature Subscription Gate — Member/VIP Patron only */}
      <AIAccessGateModal
        isOpen={!!aiAccessGate}
        onClose={() => setAiAccessGate(null)}
        featureTitle={aiAccessGate ? t(aiAccessGate.featureTitle) : ''}
        featureDescription={aiAccessGate ? t(aiAccessGate.featureDescription) : ''}
      />

      {/* Architecture Guide Blueprint Modal */}
      <Deferred when={isArchitectureGuideOpen}>
        <ArchitectureGuideModal
          isOpen={isArchitectureGuideOpen}
          onClose={() => setIsArchitectureGuideOpen(false)}
        />
      </Deferred>

      {/* Reading Companion (formerly AI Studio) */}
      <Deferred when={isAIHubOpen}>
        <AIStudioHub
          isOpen={isAIHubOpen}
          onClose={() => setIsAIHubOpen(false)}
          onOpenChat={() => requireAiAccess(tk('Interactive Literary Assistant'), tk('Talk about books with your reading companion.'), () => setIsChatOpen(true))}
          onOpenVoice={() => requireAiAccess(tk('Live Voice Companion'), tk('Talk out loud about books with your voice companion.'), () => setIsVoiceOpen(true))}
          onOpenVideo={() => setIsVideoOpen(true)}
          onOpenSearch={() => requireAiAccess(tk('Search Grounding Literary Radar'), tk('Get real-time bestseller trends and literary news grounded in live Google Search.'), () => setIsSearchOpen(true))}
          onOpenDocs={() => setIsDocsOpen(true)}
          booksCount={books.length}
          isAdminAuthenticated={false}
          onOpenAdminAuth={openAdminAuthForFeature}
        />
      </Deferred>

      {/* Multi-Turn Gemini Literary Chatbot Modal */}
      <Deferred when={isChatOpen}>
        <GeminiChatbotModal
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          books={books}
          onOpenBookDetail={(b) => setSelectedBookForDetail(b)}
          onReadSample={handleReadSample}
        />
      </Deferred>

      {/* Real-Time Live Voice Companion Modal */}
      <Deferred when={isVoiceOpen}>
        <LiveVoiceCompanionModal
          isOpen={isVoiceOpen}
          onClose={() => setIsVoiceOpen(false)}
        />
      </Deferred>

      {/* Veo Image-to-Video Animator Modal */}
      <Deferred when={isVideoOpen}>
        <VeoVideoAnimatorModal
          isOpen={isVideoOpen}
          onClose={() => setIsVideoOpen(false)}
          books={books}
        />
      </Deferred>

      {/* Google Search Grounding Modal */}
      <Deferred when={isSearchOpen}>
        <GoogleSearchGroundingModal
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
        />
      </Deferred>

      {/* Platform Specification & Docs Export Modal (Word .docx + PDF .pdf) */}
      <Deferred when={isDocsOpen}>
        <ExportDocsModal
          isOpen={isDocsOpen}
          onClose={() => setIsDocsOpen(false)}
          books={books}
        />
      </Deferred>

      {/* 1-Click Unsubscribe & Preference Center Modal */}
      <Deferred when={isUnsubscribeModalOpen}>
        <UnsubscribePageModal
          isOpen={isUnsubscribeModalOpen}
          onClose={() => setIsUnsubscribeModalOpen(false)}
          initialEmail={unsubTargetEmail || registeredUser?.email}
          token={unsubTargetToken}
          language={language}
        />
      </Deferred>

      {/* Mobile-First Sticky Bottom Navigation Bar (Thumb Reachable) */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        cartCount={cart.length}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenAIHub={() => setIsAIHubOpen(true)}
      />
    </div>
  );
}

