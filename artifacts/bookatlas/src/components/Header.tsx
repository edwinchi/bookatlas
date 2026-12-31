import React, { useState, useEffect, useRef, useContext } from 'react';
import { HeaderAccountSlot } from '../auth/headerAccountSlot';
import { LanguagePicker } from '../i18n/LanguagePicker';
import { useT } from '../i18n';
import { tk } from '../i18n/core';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { 
  Search, 
  ShoppingBag, 
  Heart, 
  BookOpen, 
  Sparkles, BookHeart, MessagesSquare, Sunrise, 
  HelpCircle, 
  Menu, 
  X, 
  Headphones, 
  Tag, 
  Layers, 
  Globe,
  Compass,
  Award,
  ShieldCheck,
  Zap,
  Bot,
  FileText,
  Lock,
  Unlock,
  KeyRound,
  ShieldAlert,
  UserCheck,
  PenTool,
  GraduationCap, MessageCircle,
  Library,
  Ruler,
  BookCopy,
  Globe2,
  Crown,
  ListOrdered,
  Calculator,
  Link2,
  Scale,
  Building2,
  BadgeCheck,
  Mail,
  Upload,
  Gauge,
  Brain,
  Accessibility,
  TrendingUp,
  Sparkle,
  Users,
  Star,
  UserRound,
  LogIn,
  UserPlus,
  Wind,
  Moon,
  Flower2
} from 'lucide-react';
import { SiteNavMenu, MobileNavSections, type SiteMenu } from './HeaderNavMenu';
import { AtlasStar } from './landing/AtlasStar';
import { OPERATOR } from './LegalDocument';
import { enquiryHref, openEnquiry } from './StartBookDialog';

import { GENRES, AFRICAN_LITERATURE_GENRES, CONSCIOUSNESS_COMMUNITY_GENRES, GENERAL_GENRES } from '../data/booksData';

/**
 * The store's departments for the Bookstore menu (owner request 2026-12-30; first four columns, 2026-11-23), A to Z
 * within each. A category not placed below (one added later) still shows, in "Life and leisure". CATALOG_ONLY are
 * categories that exist only in the catalogue; they show once it has titles for them.
 */
const CATALOG_ONLY = ['Free Classics', 'School Textbooks'];
const DEPARTMENTS: { id: string; label: string; description: string; icon: React.ElementType; categories: string[] }[] = (() => {
  const themes = [
    { id: 'stories', label: tk('Fiction and stories'), description: tk('Novels, poetry, comics and books for young readers.'), icon: BookOpen, categories: ['Free Classics', 'Fiction & Literature', 'Sci-Fi & Fantasy', 'Mystery & Suspense', 'Thriller & Crime', 'Romance & Contemporary', 'Historical Fiction', 'Graphic Novels & Manga', 'Poetry & Anthologies', 'Humor', 'Young Adult', "Children's Books", 'Dutch & European Classics'] },
    { id: 'african', label: tk('African voices'), description: tk('Literature, history and thought from Africa and its diaspora.'), icon: Globe2, categories: [...AFRICAN_LITERATURE_GENRES] as string[] },
    { id: 'spirit', label: tk('Mind, body and spirit'), description: tk('Ancient wisdom, inner work, health and family.'), icon: Sunrise, categories: ['Religion & Spirituality', ...CONSCIOUSNESS_COMMUNITY_GENRES, 'Self-Improvement & Psychology', 'Health & Fitness', 'Family & Relationships', 'Parenting'] as string[] },
    { id: 'ideas', label: tk('Ideas and knowledge'), description: tk('True stories, science, business and study.'), icon: Brain, categories: ['School Textbooks', 'School Set Books', 'Non-Fiction & Essays', 'Biography & Memoir', 'History', 'Philosophy & Deep Thought', 'Social Science', 'Science & Technology', 'Engineering', 'Law', 'Education & Language', 'Reference', 'Business & Leadership'] },
    { id: 'life', label: tk('Life and leisure'), description: tk('Art, food, travel, home and free time.'), icon: Compass, categories: ['Art & Photography', 'Music', 'Entertainment', 'Games & Puzzles', 'Sports', 'Travel & Adventure', 'Cookbooks & Food', 'Crafts & Hobbies', 'Home & Garden', 'Pets & Animals', 'Notebooks & Journals', 'Planners'] },
  ];
  const all: string[] = [...new Set<string>([...AFRICAN_LITERATURE_GENRES, ...CONSCIOUSNESS_COMMUNITY_GENRES, ...GENERAL_GENRES])];
  const placed = new Set(themes.flatMap((d) => d.categories));
  themes[4]!.categories.push(...all.filter((c) => !placed.has(c)));
  return themes.map((d) => ({ ...d, categories: [...new Set(d.categories)].filter((c) => all.includes(c) || CATALOG_ONLY.includes(c)) }));
})();
/** The kinds of books authors publish most, for the Products menu; each opens "Start my book" with it filled in. */
const BOOK_TYPES = [tk('Novels'), tk('Poetry collections'), tk('Memoirs and biographies'), tk("Children's books"), tk('Spiritual and wellbeing books'), tk('Educational books and workbooks'), tk('Business and self-help'), tk('Cookbooks'), tk('Comics and graphic novels'), tk('Short-story anthologies')];


import { SelectBox } from './ui/select-box';
import { Link } from 'wouter';
interface HeaderProps {
  activeTab: 'store' | 'library' | 'deals' | 'audiobooks' | 'bookatlasplus' | 'manager' | 'publish';
  setActiveTab: (tab: 'store' | 'library' | 'deals' | 'audiobooks' | 'bookatlasplus' | 'manager' | 'publish') => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedGenre: string;
  setSelectedGenre: (genre: string) => void;
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
  onOpenArchitectureGuide: () => void;
  onOpenAIMatchmaker: () => void;
  onOpenAIHub: () => void;
  onOpenChat: () => void;
  onOpenVoice: () => void;
  onOpenVideo: () => void;
  onOpenSearch: () => void;
  onOpenDocs: () => void;
  currency: string;
  setCurrency: (c: string) => void;
  isAdminAuthenticated: boolean;
  adminEmail: string;
  onOpenAdminAuth: (featureName: string, callback?: () => void) => void;
  onAdminLogout: () => void;
  registeredUser?: { email: string; name?: string } | null;
  /** Titles per category, for the Bookstore menu; null until the catalogue has loaded. */
  categoryCounts?: Record<string, number> | null;
  /** Shows the front page and scrolls to one of its sections (landing section ids or 'bookstore'). */
  onNavigateSection: (id: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  searchQuery,
  setSearchQuery,
  selectedGenre,
  setSelectedGenre,
  cartCount,
  wishlistCount,
  onOpenCart,
  onOpenWishlist,
  onOpenArchitectureGuide,
  onOpenAIMatchmaker,
  onOpenAIHub,
  onOpenChat,
  onOpenVoice,
  onOpenVideo,
  onOpenSearch,
  onOpenDocs,
  currency,
  setCurrency,
  isAdminAuthenticated,
  adminEmail,
  onOpenAdminAuth,
  onAdminLogout,
  registeredUser,
  categoryCounts,
  onNavigateSection
}) => {
  const { t, tn, lang } = useT();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const accountSlot = useContext(HeaderAccountSlot);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);

  useEffect(() => {
    const closeMenus = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMobileMenuOpen(false); setCategoryDropdownOpen(false); }
    };
    window.addEventListener('keydown', closeMenus);
    return () => window.removeEventListener('keydown', closeMenus);
  }, []);

  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setMobileMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [mobileMenuOpen]);

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    if (activeTab !== 'store') setActiveTab('store');
  };

  // Helper for Manager Access
  const handleManagerTabClick = () => {
    if (activeTab === 'manager') {
      setActiveTab('store');
    } else {
      if (isAdminAuthenticated) {
        setActiveTab('manager');
      } else {
        onOpenAdminAuth(t('Manager Operations Portal & Control Center'), () => {
          setActiveTab('manager');
        });
      }
    }
  };

  // Helper for Docs Export Access (Secured for Admin)
  const handleDocsClick = () => {
    if (isAdminAuthenticated) {
      onOpenDocs();
    } else {
      onOpenAdminAuth(t('Platform Specifications & Official Architecture Export'), () => {
        onOpenDocs();
      });
    }
  };

  // Helper for Video Studio Access (Secured for Admin)
  const handleVideoClick = () => {
    if (isAdminAuthenticated) {
      onOpenVideo();
    } else {
      onOpenAdminAuth(t('Veo AI Cover Image-to-Video Commercial Studio'), () => {
        onOpenVideo();
      });
    }
  };

  // Logo: back to the front page of the store
  const goToStoreHome = () => { setActiveTab('store'); setSelectedGenre('All Genres'); setSearchQuery(''); };

  // The site menus: the menu row on large screens and the sections of the phone menu are built from this one list.
  /** A category from the menus: the bookstore section, showing that category. */
  const openCategory = (genre: string) => { onNavigateSection('bookstore'); setSelectedGenre(genre); };
  const bookstoreSearch = (
    <form role="search" className="mb-4" onSubmit={(e) => { e.preventDefault(); const q = searchQuery; onNavigateSection('bookstore'); setSearchQuery(q); (document.activeElement as HTMLElement | null)?.blur(); }}>
      <label className="relative block">
        <span className="sr-only">{t('Search the bookstore')}</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
        <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={t('Search the bookstore: title, author, ISBN or topic')}
          className="w-full rounded-full border border-slate-200 bg-slate-100 py-3 pl-12 pr-4 text-sm text-slate-900 placeholder-slate-500 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20" />
      </label>
    </form>
  );
  /** Inner Atlas, or one of its decks (the page reads the part after #). */
  const innerAtlas = (part = '') => `${import.meta.env.BASE_URL}inner-atlas${part && `#${part}`}`;
  // Categories the catalogue has but no department lists yet join "Life and leisure"; empty catalogue-only ones stay out.
  const placed = new Set(DEPARTMENTS.flatMap((d) => d.categories));
  const newer = Object.keys(categoryCounts ?? {}).filter((c) => !placed.has(c));
  const departments = DEPARTMENTS.map((d, i) => ({
    ...d, categories: [...d.categories.filter((c) => !CATALOG_ONLY.includes(c) || !!categoryCounts?.[c]), ...(i === DEPARTMENTS.length - 1 ? newer : [])],
  }));
  const siteMenus: SiteMenu[] = [
    // Bookstore (owner request 2026-11-23): search and every category in one wide panel, next to the shop's sections.
    { label: t('Bookstore'), mega: true, top: bookstoreSearch, quickLinks: [
              { label: t('All eBooks'), icon: BookOpen, onSelect: () => onNavigateSection('bookstore') },
              { label: t('Audiobooks'), icon: Headphones, onSelect: () => setActiveTab('audiobooks') },
              { label: t('Deals under €4.99'), icon: Tag, onSelect: () => setActiveTab('deals') },
              { label: t('BooksAtlas Plus'), icon: Compass, onSelect: () => setActiveTab('bookatlasplus') },
              { label: t('BooksAtlas Matchmaker'), icon: BookHeart, onSelect: onOpenAIMatchmaker },
              { label: t('Reading Companion'), icon: Bot, onSelect: onOpenAIHub },
              { label: t('Live Voice companion'), icon: Headphones, onSelect: onOpenVoice },
            ], groups: [],
              departments: departments.map((d) => ({
                id: d.id, label: t(d.label), description: t(d.description), icon: d.icon,
                items: d.categories.map((genre) => ({ label: t(genre), count: categoryCounts ? categoryCounts[genre] ?? 0 : undefined, onSelect: () => openCategory(genre) })).sort((a, b) => a.label.localeCompare(b.label, lang)),
              })),
              spotlight: {
                label: t('Inner Atlas'), description: t('Affirmations for every part of your life, with your breath.'), icon: Sunrise,
                action: t('Open Inner Atlas'), href: innerAtlas(), note: t('13 days free, then €4.99 a month.'),
                items: [
                  { label: t('Calm'), icon: Wind, href: innerAtlas('calm') },
                  { label: t('Confidence'), icon: Star, href: innerAtlas('confidence') },
                  { label: t('Ancestral sovereignty'), icon: Crown, href: innerAtlas('blood-code') },
                  { label: t('Bedtime for children'), icon: Moon, href: innerAtlas('kids-bedtime') },
                  { label: t('Flower of Life'), icon: Flower2, href: innerAtlas('flower') },
                ],
              } },
    // Read smarter (owner request 2026-11-25): the Reading Intelligence tools, each opening its part of the page.
    { label: t('Read smarter'), mega: true, groups: [
              { heading: t('Reading Intelligence'), columns: 2, items: [
                { label: t('Fast Read'), description: t('One word or a few at a time, from 100 to 1,500 words a minute, with a speed coach.'), icon: Zap, href: `${import.meta.env.BASE_URL}reading-intelligence#fast-read` },
                { label: t('Reading speed check'), description: t('Find out how fast you read, and follow your progress.'), icon: Gauge, href: `${import.meta.env.BASE_URL}reading-intelligence#speed-check` },
                { label: t('Read and listen'), description: t('Every book read aloud, with the words lit up as they are spoken.'), icon: Headphones, href: `${import.meta.env.BASE_URL}reading-intelligence#listen` },
                { label: t('Reading coach'), description: t('Summaries, explanations, quizzes and answers from the book itself.'), icon: Brain, href: `${import.meta.env.BASE_URL}reading-intelligence#coach` },
                { label: t('Reading aids'), description: t('For dyslexia, attention and low vision: fonts, focus and a reading guide.'), icon: Accessibility, href: `${import.meta.env.BASE_URL}reading-intelligence#aids` },
                { label: t('My reading progress'), description: t('Time read, streaks, books finished and words per minute.'), icon: TrendingUp, href: `${import.meta.env.BASE_URL}reading-intelligence#progress` },
                { label: t('Family reading'), description: t('Up to six readers on one account, with a weekly family challenge.'), icon: Users, href: `${import.meta.env.BASE_URL}reading-intelligence#family` },
                { label: t('Your own text'), description: t('Fast Read an article, a PDF, an EPUB or your notes.'), icon: FileText, href: `${import.meta.env.BASE_URL}reading-intelligence#own-text` },
                { label: t('Schools and teams'), description: t('Reading lists with due dates, class quizzes and everyone’s progress.'), icon: GraduationCap, href: `${import.meta.env.BASE_URL}reading-intelligence#schools` },
              ] },
              { feature: true, items: [
                { label: t('Reading Intelligence'), description: t('All the reading tools in one place, with a Fast Read you can try right now.'), icon: Sparkle, badge: t('New'), href: `${import.meta.env.BASE_URL}reading-intelligence` },
                { label: t('Young readers'), description: t('First words, stories read aloud, letter sounds and word games for children.'), icon: Star, badge: t('Kids'), href: `${import.meta.env.BASE_URL}reading-intelligence/young-readers` },
                { label: t('Inner Atlas'), description: t('Affirmations for every part of your life, with your breath.'), icon: Sunrise, badge: t('New'), href: `${import.meta.env.BASE_URL}inner-atlas` },
                { label: t('Open a book'), description: t('Every tool works inside the BooksAtlas reader.'), icon: BookOpen, onSelect: () => onNavigateSection('bookstore') },
              ] },
            ] },
    // Study Together (owner request 2026-12-30): each item opens its part of the page; the country stays as chosen there.
    { label: t('Study Together'), mega: true, groups: [
              { heading: t('Prepare for your exams'), columns: 2, items: [
                { label: t('Past papers'), description: t('Official exams with marking schemes, opened here.'), icon: FileText, href: `${import.meta.env.BASE_URL}study-together#papers` },
                { label: t('Study Companion'), description: t('Explains, gives hints and checks your answer.'), icon: GraduationCap, href: `${import.meta.env.BASE_URL}study-together#companion` },
                { label: t('Questions and answers'), description: t('Ask other students and teachers.'), icon: MessageCircle, href: `${import.meta.env.BASE_URL}study-together#questions` },
                { label: t('Study groups'), description: t('Prepare with friends in a private group.'), icon: Users, href: `${import.meta.env.BASE_URL}study-together#groups` },
                { label: t('Study books'), description: t('School books and free classics for your level.'), icon: BookOpen, href: `${import.meta.env.BASE_URL}study-together#books` },
                { label: t('For teachers'), description: t('Schemes of work, syllabuses and more.'), icon: PenTool, href: `${import.meta.env.BASE_URL}study-together#teachers` },
                { label: t('Classes'), description: t('Set books for your class and follow progress.'), icon: Building2, href: `${import.meta.env.BASE_URL}study-together#classes` },
                { label: t('Scholarships and jobs'), description: t('Official scholarship sites and teaching jobs.'), icon: Globe2, href: `${import.meta.env.BASE_URL}study-together#opportunities` },
              ] },
              { heading: t('Choose your country'), items: [
                { label: t('Cameroon'), description: t('GCE, Probatoire, Baccalauréat and more.'), icon: BookCopy, href: `${import.meta.env.BASE_URL}study-together?country=cm` },
                { label: t('The Netherlands'), description: t('Vmbo, havo and vwo, with every marking scheme.'), icon: BookCopy, href: `${import.meta.env.BASE_URL}study-together?country=nl` },
                { label: t('International'), description: t('Cambridge IGCSE, AS and A Level, and university.'), icon: Globe2, href: `${import.meta.env.BASE_URL}study-together?country=world` },
                { label: t('Invite friends'), description: t('You both get free days of Plus Unlimited.'), icon: Star, badge: t('New'), href: `${import.meta.env.BASE_URL}study-together#invite` },
              ] },
            ] },
    // Products (owner request 2026-11-23): what an author can make here, the kinds of books, and two guides.
    { label: t('Products'), mega: true, groups: [
              { heading: t('Products'), items: [
                { label: t('eBooks'), description: t('An EPUB, checked and made store-ready, sold here and worldwide. You keep 81%.'), icon: BookOpen, onSelect: () => onNavigateSection('pricing') },
                { label: t('Audiobooks'), description: t('Your book narrated in a natural voice, from €49.'), icon: Headphones, onSelect: () => onNavigateSection('audiobook-publishing') },
                { label: t('Printed books'), description: t('Paperback and hardcover on Amazon KDP and Lulu. Our step-by-step guides walk you through both.'), icon: BookCopy, onSelect: () => onNavigateSection('requirements:print') },
                { label: t('Print-ready files'), description: t('Paperback and hardcover files for Amazon KDP and Lulu, from €99.'), icon: Ruler, onSelect: () => onNavigateSection('pricing') },
                { label: t('Book pages'), description: t('One link for every edition of your book.'), icon: Link2, onSelect: () => onNavigateSection('book-pages') },
                { label: t('All products and prices'), description: t('Every format, what it costs and what each sale earns, next to other platforms.'), icon: Calculator, href: `${import.meta.env.BASE_URL}pricing` },
              ] },
              { heading: t('Popular book types'), columns: 2, items: BOOK_TYPES.map((type) => ({
                label: t(type),
                onSelect: () => openEnquiry('start', { message: t('I would like to publish: {type}.', { type: t(type).toLowerCase() }) }),
              })) },
              { feature: true, items: [
                { label: t('From manuscript to bookshelf in four steps'), description: t('How publishing on BooksAtlas works.'), icon: ListOrdered, badge: t('Guide'), onSelect: () => onNavigateSection('how-it-works') },
                { label: t('Natural-voice audiobooks'), description: t('Turn your eBook into an audiobook readers can buy.'), icon: Headphones, badge: t('New'), onSelect: () => onNavigateSection('audiobook-publishing') },
              ] },
            ] },
    { label: t('Publish'), groups: [
              { items: [
                { label: t('Create and self-publish'), description: t('From manuscript to bookshelf in four steps'), icon: PenTool, onSelect: () => onNavigateSection('how-it-works') },
                { label: t('eBook publishing'), description: t('Sell worldwide and keep 81%'), icon: Globe2, onSelect: () => onNavigateSection('pricing') },
                { label: t('Print-ready files'), description: t('For Amazon KDP and Lulu, from €99'), icon: Ruler, onSelect: () => onNavigateSection('pricing') },
                { label: t('Pricing and royalties'), description: t('See what you keep from every sale'), icon: Calculator, onSelect: () => onNavigateSection('earnings') },
                { label: t('Upload your eBook'), description: t('EPUB checked and made store-ready'), icon: Upload, onSelect: () => onNavigateSection('publish') },
                { label: t('Start a book'), description: t('Tell us about your book'), icon: Mail, href: enquiryHref('start') },
              ] },
              { items: [
                { label: t('Audiobook publishing'), description: t('Natural voice, from €49'), icon: Headphones, badge: t('New'), onSelect: () => onNavigateSection('audiobook-publishing') },
              ] },
            ] },
    { label: t('menu::Author hub'), groups: [
              { items: [
                { label: t('Books and drafts'), description: t('Published, in review and drafts'), icon: Library, onSelect: () => onNavigateSection('author-hub:books') },
                { label: t('Sales and CSV export'), description: t('Every sale, ready for Excel'), icon: FileText, onSelect: () => onNavigateSection('author-hub:sales') },
                { label: t('Royalty statements'), description: t('Monthly, printable as PDF'), icon: Crown, onSelect: () => onNavigateSection('author-hub:statements') },
                { label: t('Public author page'), description: t('Your bio, books and reviews'), icon: Link2, onSelect: () => onNavigateSection('author-hub:page') },
                { label: t('Payout setup'), description: t('Bank account and tax details'), icon: ShieldCheck, onSelect: () => onNavigateSection('author-hub:payout') },
              ] },
              { items: [
                { label: t('Questions?'), description: OPERATOR.email, icon: Mail, href: enquiryHref('question') },
              ] },
            ] },
    { label: t('Resources'), groups: [{ items: [
              { label: t('Publishing guide'), description: t('How BooksAtlas works, step by step'), icon: ListOrdered, onSelect: () => onNavigateSection('how-it-works') },
              { label: t('Who it is for'), description: t('Authors, educators and publishers'), icon: GraduationCap, onSelect: () => onNavigateSection('solutions') },
              { label: t('Book pages'), description: t('One link for every edition'), icon: Link2, onSelect: () => onNavigateSection('book-pages') },
              { label: t('EPUB and technical specs'), description: t('Formats, reader and platform details'), icon: FileText, onSelect: onOpenArchitectureGuide },
              { label: t('Help'), description: t('Send the BooksAtlas team a message'), icon: HelpCircle, href: enquiryHref('help') },
            ] }] },
    // About (owner request 2026-11-23): who runs BooksAtlas and the rules it keeps, in a 2 × 2 grid, with two ways to reach us.
    { label: t('menu::About'), mega: true, groups: [
              { heading: t('About BooksAtlas'), columns: 2, items: [
                { label: t('Who we are'), description: t('{name}, an independent publisher in Zwolle, the Netherlands.', { name: OPERATOR.name }), icon: Building2, onSelect: () => onNavigateSection('about') },
                { label: t('Our promise'), description: t('What authors can count on: your accounts stay yours, clear fixed prices.'), icon: BadgeCheck, onSelect: () => onNavigateSection('promise') },
                { label: t('Privacy and your data'), description: t('What we keep, for how long, and your rights under the GDPR.'), icon: ShieldCheck, href: `${import.meta.env.BASE_URL}privacy` },
                { label: t('Legal notice'), description: t('The company behind BooksAtlas and its registration details.'), icon: Scale, href: `${import.meta.env.BASE_URL}legal` },
              ] },
              { feature: true, items: [
                { label: t('Start your book'), description: t('Tell us about your book. We reply by email before any work starts.'), icon: PenTool, badge: t('Authors'), href: enquiryHref('start') },
                { label: t('Contact us'), description: OPERATOR.email, icon: Mail, badge: t('Questions'), href: enquiryHref('question') },
              ] },
            ] },
  ];

  return (
    <header ref={headerRef} className="sticky top-0 z-40 bg-white border-b border-stone-200 shadow-xs">
      {/* Site menu row, following the Platform Blueprint sitemap: reading first, publishing one click away */}
      <div className="hidden lg:block border-b border-slate-100">
        <div className="relative max-w-7xl mx-auto px-6 flex items-center gap-2 xl:gap-4">
          <button
            onClick={goToStoreHome}
            className="shrink-0 py-2 group focus-visible:outline-2 focus-visible:outline-indigo-600 cursor-pointer"
          >
            <img src={`${import.meta.env.BASE_URL}logo-96.webp`} srcSet={`${import.meta.env.BASE_URL}logo-96.webp 1x, ${import.meta.env.BASE_URL}logo-192.webp 2x`} alt="BooksAtlas" width={344} height={96} className="h-9 w-auto transition-opacity group-hover:opacity-85 xl:h-11" />
          </button>
          <SiteNavMenu menus={siteMenus} />

          <div className="ml-auto flex shrink-0 items-center gap-2 py-1.5 text-xs">
            {isAdminAuthenticated && (
              <SiteNavMenu label={t('Administrator')} menus={[{ label: t('Admin'), align: 'right', width: 'w-72', groups: [{ heading: adminEmail, items: [
                { label: activeTab === 'manager' ? t('Exit Manager Studio') : t('Manager Studio'), icon: Bot, onSelect: handleManagerTabClick },
                { label: t('Specs export'), description: t('Word and PDF platform specifications'), icon: FileText, onSelect: handleDocsClick },
                { label: t('Platform blueprint'), icon: HelpCircle, onSelect: onOpenArchitectureGuide },
                { label: t('Lock administrator session'), icon: Lock, onSelect: onAdminLogout },
              ] }] }]} />
            )}
            <LanguagePicker />
            {/* Dutch and French menu words are longer: the price note gives them the room below 1536 px (it is also in the menu). */}
            <span className={`${lang === 'en' ? 'hidden xl:flex' : 'hidden 2xl:flex'} items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700`} title={t('Every price is in euros, VAT included; your card converts it if needed.')}><span aria-hidden>€ EUR</span><span className="sr-only">{t('Prices in € (EUR)')}</span></span>
          </div>
        </div>
      </div>

      {/* Main navigation row: a navy band on large screens; white on phones, where it also carries the logo */}
      <div className="relative lg:bg-[radial-gradient(ellipse_60%_120%_at_85%_0%,rgba(99,102,241,0.12),transparent),linear-gradient(to_bottom,#232272,#1c1b5a)] lg:shadow-[inset_0_-1px_0_rgba(255,255,255,0.06)]">
        <AtlasStar className="pointer-events-none absolute left-[58%] top-1.5 hidden h-1.5 w-1.5 text-amber-100/60 lg:block" />
        <AtlasStar className="pointer-events-none absolute bottom-2 left-[77%] hidden h-2 w-2 text-amber-100/70 lg:block" />
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3.5">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          
          {/* Logo & Brand (on large screens the logo sits in the site menu row) */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <button
              onClick={goToStoreHome}
              className="flex min-w-0 items-center gap-1.5 sm:gap-2.5 text-left group focus-visible:outline-2 focus-visible:outline-indigo-600 cursor-pointer lg:hidden"
            >
              <img src={`${import.meta.env.BASE_URL}logo-96.webp`} srcSet={`${import.meta.env.BASE_URL}logo-96.webp 1x, ${import.meta.env.BASE_URL}logo-192.webp 2x`} alt="BooksAtlas" width={344} height={96} className="h-9 w-auto shrink-0 sm:h-10 transition-opacity group-hover:opacity-85" />
            </button>

            {/* Categories selector button */}
            <div className="relative hidden xl:block">
              <PopoverPrimitive.Root open={categoryDropdownOpen} onOpenChange={setCategoryDropdownOpen}>
                <PopoverPrimitive.Trigger asChild>
                  <button
                className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-100 hover:text-white rounded-md hover:bg-white/10 transition-colors border border-transparent hover:border-white/15 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
              >
                <Layers className="w-4 h-4 text-indigo-300" />
                <span className="max-w-36 truncate">{selectedGenre === 'All Genres' ? t('Categories') : selectedGenre}</span>
                <span className="text-xs text-slate-400">▾</span>
              </button>
                </PopoverPrimitive.Trigger>
                <PopoverPrimitive.Portal>
                  <PopoverPrimitive.Content
                    id="bookstore-categories"
                    align="start"
                    sideOffset={6}
                    collisionPadding={12}
                    className="w-80 bg-white rounded-xl shadow-2xl border border-stone-200 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150 max-h-[480px] overflow-y-auto"
                  >
                  <div className="px-3.5 py-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between border-b border-slate-100 pb-2 mb-1">
                    <span>{t('Browse Bookstore Taxonomy')}</span>
                    <span className="text-[10px] text-indigo-600 font-bold">{t('{count} Active Genres', { count: GENRES.length - 1 })}</span>
                  </div>

                  {/* All Genres Option */}
                  <button
                    onClick={() => {
                      setSelectedGenre('All Genres');
                      setActiveTab('store');
                      setCategoryDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-sm transition-colors cursor-pointer flex items-center justify-between ${
                      selectedGenre === 'All Genres'
                        ? 'bg-indigo-50 text-indigo-900 font-bold'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950 font-medium'
                    }`}
                  >
                    <span>{t('✨ All Categories & Catalog')}</span>
                    {selectedGenre === 'All Genres' && <span className="w-2 h-2 rounded-full bg-indigo-600"></span>}
                  </button>

                  {/* Section 1: African Literature & Pan-African Studies */}
                  <div className="mt-2 pt-2 border-t border-slate-100">
                    <div className="px-3.5 py-1 text-[11px] font-bold text-amber-900 bg-amber-50/80 rounded mx-2 mb-1 flex items-center gap-1.5">
                      <span>🌍</span>
                      <span>{t('African Literature & Pan-African Studies')}</span>
                    </div>
                    {AFRICAN_LITERATURE_GENRES.map((genre) => (
                      <button
                        key={genre}
                        onClick={() => {
                          setSelectedGenre(genre);
                          setActiveTab('store');
                          setCategoryDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-1.5 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-between ${
                          selectedGenre === genre
                            ? 'bg-amber-100/60 text-amber-950 font-bold'
                            : 'text-slate-700 hover:bg-amber-50/50 hover:text-slate-950'
                        }`}
                      >
                        <span className="truncate">{genre}</span>
                        {selectedGenre === genre && <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>}
                      </button>
                    ))}
                  </div>

                  {/* Section 2: Consciousness Community & Sacred Sciences */}
                  <div className="mt-2 pt-2 border-t border-slate-100">
                    <div className="px-3.5 py-1 text-[11px] font-bold text-emerald-900 bg-emerald-50/80 rounded mx-2 mb-1 flex items-center gap-1.5">
                      <span>👁️</span>
                      <span>{t('Consciousness & Sacred Sciences')}</span>
                    </div>
                    {CONSCIOUSNESS_COMMUNITY_GENRES.map((genre) => (
                      <button
                        key={genre}
                        onClick={() => {
                          setSelectedGenre(genre);
                          setActiveTab('store');
                          setCategoryDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-1.5 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-between ${
                          selectedGenre === genre
                            ? 'bg-emerald-100/60 text-emerald-950 font-bold'
                            : 'text-slate-700 hover:bg-emerald-50/50 hover:text-slate-950'
                        }`}
                      >
                        <span className="truncate">{genre}</span>
                        {selectedGenre === genre && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>}
                      </button>
                    ))}
                  </div>

                  {/* Section 3: General Literature & Classics */}
                  <div className="mt-2 pt-2 border-t border-slate-100">
                    <div className="px-3.5 py-1 text-[11px] font-bold text-indigo-900 bg-indigo-50/80 rounded mx-2 mb-1 flex items-center gap-1.5">
                      <span>📚</span>
                      <span>{t('General & European Literature')}</span>
                    </div>
                    {GENERAL_GENRES.map((genre) => (
                      <button
                        key={genre}
                        onClick={() => {
                          setSelectedGenre(genre);
                          setActiveTab('store');
                          setCategoryDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-1.5 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-between ${
                          selectedGenre === genre
                            ? 'bg-indigo-50 text-indigo-900 font-bold'
                            : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                        }`}
                      >
                        <span className="truncate">{genre}</span>
                        {selectedGenre === genre && <span className="w-1.5 h-1.5 rounded-full bg-indigo-600"></span>}
                      </button>
                    ))}
                  </div>
                </PopoverPrimitive.Content>
                </PopoverPrimitive.Portal>
              </PopoverPrimitive.Root>
            </div>

            <a href={enquiryHref('start')} className="hidden lg:inline-flex shrink-0 whitespace-nowrap rounded-full bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-sm shadow-amber-500/20 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">{t('Start a book')}</a>
          </div>

          {/* Search bar */}
          <div className="min-w-0 flex-1 max-w-xl hidden sm:block">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                aria-label={t('Search the book catalog')}
                placeholder={t('Search title, author, ISBN, genre, or tags…')}
                className="w-full pl-10 pr-10 py-2 bg-slate-100 focus:bg-white border border-slate-200 rounded-full text-sm text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all lg:bg-white lg:border-white/10 lg:focus:ring-amber-300/50 lg:focus:border-amber-300"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  aria-label={t('Clear catalog search')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Right actions: AI Matchmaker, Manager, Wishlist, My Bookshelf, Cart */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            {/* Manager Operations CTA */}
            {isAdminAuthenticated && <button
              onClick={() => setActiveTab(activeTab === 'manager' ? 'store' : 'manager')}
              className={`hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'manager'
                  ? 'bg-slate-900 text-amber-300 ring-2 ring-indigo-500 shadow-sm'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
              }`}
              title={t('Single Manager Operations & AI Auto-Publishing Studio')}
            >
              <Bot className="w-4 h-4 text-indigo-600" />
              <span>{t('Manager Studio')}</span>
            </button>}

            {/* AI Book Matchmaker button */}
            <button
              onClick={onOpenAIMatchmaker}
              className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/20 text-white text-xs sm:text-sm font-semibold hover:bg-white/25 hover:border-amber-300/70 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
              title={t('BooksAtlas Matchmaker: find your next book by mood')}
            >
              <BookHeart className="w-4 h-4 text-amber-300" />
              <span className="hidden md:inline">{t('BooksAtlas Matchmaker')}</span>
              <span className="md:hidden">{t('Matchmaker')}</span>
            </button>

            {/* My Bookshelf tab */}
            <button
              onClick={() => setActiveTab('library')}
              className={`hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                activeTab === 'library'
                  ? 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300 shadow-sm'
                  : 'text-slate-100 hover:bg-white/20 hover:text-white'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span className="hidden lg:inline">{t('My Bookshelf')}</span>
            </button>

            {/* Wishlist */}
            <button
              onClick={onOpenWishlist}
              className="relative hidden lg:flex min-h-12 min-w-12 items-center justify-center p-2 text-slate-100 hover:text-white hover:bg-white/20 rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
              title={t('Saved Wishlist')}
              aria-label={wishlistCount ? t('Open wishlist, {count} saved', { count: wishlistCount }) : t('Open wishlist')}
            >
              <Heart className="w-5 h-5" />
              {wishlistCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-xs">
                  {wishlistCount}
                </span>
              )}
            </button>

            {/* Cart Button */}
            <button
              onClick={onOpenCart}
              className="relative flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer sm:px-3 lg:min-h-12 lg:bg-white lg:text-slate-950 lg:shadow-xs lg:hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
              aria-label={cartCount ? tn(cartCount, 'Open shopping cart, {n} items', 'Open shopping cart, {n} items') : t('Open shopping cart')}
            >
              <ShoppingBag className="h-5 w-5 text-slate-800 lg:h-4 lg:w-4 lg:text-indigo-700" />
              <span className="hidden sm:inline">{t('Cart')}</span>
              {cartCount > 0 && (
                // A badge on the icon on phones, a pill beside the word from tablet width.
                <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-amber-400 px-1 text-[11px] font-bold leading-none text-slate-950 ring-2 ring-white sm:static sm:ring-0">
                  {cartCount}
                </span>
              )}
            </button>

            {/* Account on phones: one icon with the whole account menu (drawn by the auth layer) */}
            {accountSlot}

            {/* Mobile menu toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="grid min-h-12 min-w-12 place-items-center lg:hidden text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label={mobileMenuOpen ? t('Close bookstore menu') : t('Open bookstore menu')}
              aria-expanded={mobileMenuOpen}
              aria-controls="bookstore-mobile-menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Search input */}
        <div className="mt-2.5 sm:hidden">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              aria-label={t('Search the book catalog')}
              placeholder={t('Search books, authors, genres...')}
              className="min-h-12 w-full pl-9 pr-8 py-1.5 bg-slate-100 text-sm rounded-lg border border-slate-200 focus:outline-hidden focus:bg-white"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          </div>
        </div>
      </div>
      </div>

      {/* Sub Navigation Bar (eBooks, Audiobooks, BooksAtlas Plus, Deals, Manager) */}
      <nav className="bg-white border-t border-slate-100 hidden lg:block">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between text-sm">
          <div className="flex min-w-0 items-center space-x-1 overflow-x-auto scrollbar-none py-0.5">
            <button
              onClick={() => { setActiveTab('store'); setSelectedGenre('All Genres'); }}
              className={`px-3 py-2.5 font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'store' && selectedGenre === 'All Genres'
                  ? 'rounded-t-lg border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                  : 'rounded-t-lg border-transparent text-slate-700 hover:bg-emerald-50/70 hover:text-emerald-800 hover:border-emerald-300'
              }`}
            >
              {t('All eBooks')}
            </button>
            <button
              onClick={() => { setActiveTab('audiobooks'); }}
              className={`flex items-center gap-1.5 px-3 py-2.5 font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'audiobooks'
                  ? 'rounded-t-lg border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                  : 'rounded-t-lg border-transparent text-slate-700 hover:bg-emerald-50/70 hover:text-emerald-800 hover:border-emerald-300'
              }`}
            >
              <Headphones className="w-3.5 h-3.5 text-indigo-600" />
              <span>{t('Audiobooks')}</span>
            </button>
            <button
              onClick={() => { setActiveTab('bookatlasplus'); }}
              className={`flex items-center gap-1.5 px-3 py-2.5 font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'bookatlasplus'
                  ? 'rounded-t-lg border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                  : 'rounded-t-lg border-transparent text-slate-700 hover:bg-emerald-50/70 hover:text-emerald-800 hover:border-emerald-300'
              }`}
            >
              <span className="font-serif italic font-bold text-indigo-800">BooksAtlas</span>
              <span className="font-bold text-slate-900">Plus</span>
              <span className="text-[10px] bg-indigo-100 text-indigo-800 font-bold px-1.5 py-0.5 rounded-sm uppercase tracking-wide">{t('Unlimited')}</span>
            </button>
            <button
              onClick={() => { setActiveTab('deals'); }}
              className={`flex items-center gap-1.5 px-3 py-2.5 font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'deals'
                  ? 'rounded-t-lg border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                  : 'rounded-t-lg border-transparent text-slate-700 hover:bg-emerald-50/70 hover:text-emerald-800 hover:border-emerald-300'
              }`}
            >
              <Tag className="w-3.5 h-3.5 text-amber-600" />
              <span>{t('Deals Under €4.99')}</span>
            </button>

            {/* Reading Companion in Subnav */}
            <button
              onClick={onOpenAIHub}
              className="flex items-center gap-1.5 rounded-t-lg px-3 py-2.5 font-bold text-indigo-700 hover:bg-indigo-50 hover:text-indigo-900 border-b-2 border-transparent hover:border-indigo-500 whitespace-nowrap transition-colors cursor-pointer"
            >
              <MessagesSquare className="w-3.5 h-3.5 text-indigo-600" />
              <span>{t('Reading Companion')}</span>
              <span className="text-[9px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded-full font-bold">{t('Talk & listen')}</span>
            </button>

            {/* Live Search Radar in Subnav */}
            <button
              onClick={onOpenSearch}
              className="flex items-center gap-1.5 rounded-t-lg px-3 py-2.5 font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-800 border-b-2 border-transparent hover:border-sky-500 whitespace-nowrap transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-sky-600" />
              <span>{t('Live Search Radar')}</span>
            </button>

            {/* Manager Studio Tab - Protected */}
            {isAdminAuthenticated && <button
              onClick={handleManagerTabClick}
              className={`flex items-center gap-1.5 px-3 py-2.5 font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'manager'
                  ? 'rounded-t-lg border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                  : 'rounded-t-lg border-transparent text-slate-700 hover:bg-emerald-50/70 hover:text-emerald-800 hover:border-emerald-300'
              }`}
            >
              {isAdminAuthenticated ? (
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-600" />
              )}
              <span>{t('Manager Portal')}</span>
              {isAdminAuthenticated ? (
                <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded-sm uppercase tracking-wide">{t('Unlocked')}</span>
              ) : (
                <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded-sm uppercase tracking-wide">{t('Admin Lock')}</span>
              )}
            </button>}
          </div>


          <div className="hidden 2xl:flex shrink-0 items-center pl-4 text-xs text-slate-500 font-medium">
            <span className="flex items-center gap-1 whitespace-nowrap text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              <Award className="w-3.5 h-3.5 text-emerald-600" />
              {t('Earn Super Points on every order')}
            </span>
          </div>
        </div>
      </nav>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div id="bookstore-mobile-menu" className="lg:hidden max-h-[calc(100dvh-8rem)] overflow-y-auto bg-white border-t border-slate-200 px-4 py-3 space-y-2">
          {!registeredUser && <div className="grid grid-cols-2 gap-2 sm:hidden">
            <Link href="/sign-in" onClick={() => setMobileMenuOpen(false)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-slate-50 px-3 font-semibold text-slate-900 ring-1 ring-slate-200"><LogIn className="h-4 w-4" aria-hidden />{t('Sign in')}</Link>
            <Link href="/sign-up" onClick={() => setMobileMenuOpen(false)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 font-semibold text-white"><UserPlus className="h-4 w-4" aria-hidden />{t('Create account')}</Link>
          </div>}
          <button onClick={() => { setActiveTab('library'); setMobileMenuOpen(false); }} className="min-h-12 w-full rounded-lg bg-slate-50 px-3 text-left font-semibold text-slate-900">{t('My Bookshelf')}</button>
          <button onClick={() => { onOpenWishlist(); setMobileMenuOpen(false); }} className="min-h-12 w-full rounded-lg bg-slate-50 px-3 text-left font-semibold text-slate-900">{t('Wishlist')}{wishlistCount ? ` (${wishlistCount})` : ''}</button>
          <LanguagePicker variant="row" />
          <p className="flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium text-slate-800">
            <span>{t('Currency')}</span><span className="text-slate-600">{t('Prices in € (EUR), VAT included')}</span>
          </p>
          {/* Admin Session Mobile Bar */}
          {isAdminAuthenticated ? (
            <div className="flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span className="font-bold text-emerald-950">{t('Admin: {email}', { email: adminEmail })}</span>
              </div>
              <button
                onClick={() => { onAdminLogout(); setMobileMenuOpen(false); }}
                className="px-2 py-1 bg-red-100 hover:bg-red-200 text-red-700 font-bold rounded text-[10px]"
              >
                {t('Lock')}
              </button>
            </div>
          ) : null}

          {isAdminAuthenticated && <button
            onClick={() => { handleManagerTabClick(); setMobileMenuOpen(false); }}
            className="w-full text-left py-2 font-bold text-indigo-700 flex items-center gap-2 bg-indigo-50 px-3 rounded-lg"
          >
            {isAdminAuthenticated ? <ShieldCheck className="w-4 h-4 text-indigo-600" /> : <Lock className="w-4 h-4 text-amber-600" />}
            <span>{isAdminAuthenticated ? t('Manager Portal (Active)') : t('Manager Portal (Admin Locked)')}</span>
          </button>}
          <nav aria-label={t('Site menu')} className="divide-y divide-slate-100 border-y border-slate-100">
            <MobileNavSections menus={siteMenus} onDone={() => setMobileMenuOpen(false)} />
          </nav>
          <a href={enquiryHref('start')} className="flex min-h-12 w-full items-center gap-2 rounded-lg bg-amber-400 px-3 font-bold text-slate-950">
            <Mail className="w-4 h-4" /> {t('Start my book')}
          </a>
          {isAdminAuthenticated && <button
            onClick={() => { handleDocsClick(); setMobileMenuOpen(false); }}
            className="w-full text-left py-2 font-bold text-blue-700 flex items-center gap-2 bg-blue-50 px-3 rounded-lg"
          >
            {isAdminAuthenticated ? <ShieldCheck className="w-4 h-4 text-blue-600" /> : <Lock className="w-4 h-4 text-amber-600" />}
            <span>{t('Download Documentation (Admin Only)')}</span>
          </button>}
          {isAdminAuthenticated && <button
            onClick={() => { onOpenArchitectureGuide(); setMobileMenuOpen(false); }}
            className="w-full text-left py-2 font-medium text-slate-700 flex items-center gap-2 border-t border-slate-100 pt-2"
          >
            <HelpCircle className="w-4 h-4" /> {t('Platform Blueprint')}
          </button>}
        </div>
      )}
    </header>
  );
};

