import { coverProps } from '../../utils/coverImage';
import React, { useRef } from 'react';
import {
  Accessibility, ArrowRight, ArrowUpRight, BadgeEuro, BookOpenCheck, Building2, Calculator, Crown, Globe2, GraduationCap,
  AudioLines, Headphones, KeyRound, Library, Link2, Palette, PenTool, Ruler, ShieldCheck, Sparkles,
} from 'lucide-react';
import { Book } from '../../types';
import { OPERATOR } from '../LegalDocument';
import { AtlasStar } from './AtlasStar';
import { CoverMarquee } from './CoverMarquee';
import { EarningsEstimator } from './EarningsEstimator';
import { HowItWorks } from './HowItWorks';
import { Reveal } from './Reveal';
import { enquiryHref } from '../StartBookDialog';
import { rich, useT } from '../../i18n';
import { tk } from '../../i18n/core';

interface PublishingLandingProps {
  books: Book[];
  onOpenBook: (book: Book) => void;
  onBrowseStore: () => void;
  onNavigateSection: (id: string) => void;
}

// Publishing services are in early access: every call to action opens an email to the team.
const base = import.meta.env.BASE_URL;

const AUDIENCES = [
  {
    icon: PenTool,
    title: tk('Authors and storytellers'),
    body: tk('Novels, memoirs, poetry and picture books, formatted for print and published as an eBook readers can buy from anywhere.'),
  },
  {
    icon: GraduationCap,
    title: tk('Coaches, educators and experts'),
    body: tk('Turn a course, method or workshop into a workbook or guide you can hand to every client and sell to everyone else.'),
  },
  {
    icon: Library,
    title: tk('Independent publishers'),
    body: tk('Take a backlist to new markets with print-ready files for each title and one storefront for all your eBooks.'),
  },
];

/** A service price, written in the reader's language when shown (€99 / € 99 / 99 €; 81% / 81 %). */
type Price = { eur: number } | { share: number };

const SERVICES = [
  {
    icon: Ruler,
    name: tk('Print-ready package'),
    price: { eur: 99 } as Price,
    unit: tk('per book'),
    body: tk('Interior PDF and a full wrap-around cover with spine, sized and checked for Amazon KDP and Lulu, plus an upload checklist.'),
    cta: tk('Order a package'),
    href: enquiryHref('print'),
  },
  {
    icon: Palette,
    name: tk('Premium package'),
    price: { eur: 249 } as Price,
    unit: tk('per book'),
    body: tk('Everything in the print-ready package, with an original cover designed for your title, genre and readers.'),
    cta: tk('Get a designed cover'),
    href: enquiryHref('premium'),
    featured: true,
  },
  {
    icon: Globe2,
    name: tk('eBook store'),
    price: { share: 0.81 } as Price,
    unit: tk('of every sale is yours'),
    body: tk('Sell your eBook on BooksAtlas to readers worldwide, including every country in Africa. No upfront cost.'),
    cta: tk('Sell your eBook'),
    href: enquiryHref('ebook'),
  },
  {
    icon: Crown,
    name: tk('Author Pro'),
    price: { eur: 9.99 } as Price,
    unit: tk('a month'),
    body: tk('Keep 91% of every eBook sale instead of 81%. Worth it from a handful of sales a month.'),
    cta: tk('Estimate my earnings'),
    target: 'earnings',
  },
];

const COMMITMENTS = [
  { icon: KeyRound, title: tk('Your accounts stay yours'), body: tk('You publish from your own KDP or Lulu account. We never ask for your password or touch your print royalties.') },
  { icon: Ruler, title: tk('Built to printer specs'), body: tk('Trim size, bleed, margins, spine width and fonts are checked before you upload, so files pass first time.') },
  { icon: BadgeEuro, title: tk('Clear, fixed prices'), body: tk('One price per package and one commission rate per plan. You see the total before you commit.') },
  { icon: Globe2, title: tk('Readers everywhere'), body: tk('eBooks sell worldwide from day one, from Europe to every country in Africa and beyond.') },
];

const HERO_STARS = [
  { pos: 'left-[8%] top-16 h-3 w-3', delay: '0s' },
  { pos: 'right-[12%] top-24 h-4 w-4', delay: '1.2s' },
  { pos: 'left-[22%] top-[46%] h-2 w-2', delay: '2.1s' },
  { pos: 'right-[26%] top-[40%] h-2.5 w-2.5', delay: '0.6s' },
  { pos: 'left-[48%] top-10 h-2 w-2', delay: '1.8s' },
];

const Eyebrow: React.FC<{ children: React.ReactNode; light?: boolean }> = ({ children, light }) => (
  <p className={`inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] ${light ? 'text-amber-300' : 'text-indigo-600'}`}>
    <AtlasStar className="h-3 w-3" /> {children}
  </p>
);

const SectionHeading: React.FC<{ eyebrow: string; title: string; intro?: string; id?: string }> = ({ eyebrow, title, intro, id }) => (
  <Reveal className="mx-auto max-w-2xl space-y-3 text-center">
    <Eyebrow>{eyebrow}</Eyebrow>
    <h2 id={id} className="font-serif text-3xl font-bold text-slate-900 sm:text-4xl">{title}</h2>
    {intro && <p className="text-sm leading-relaxed text-slate-600 sm:text-base">{intro}</p>}
  </Reveal>
);

const primaryButton = 'inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-bold transition-[background-color,box-shadow,translate] duration-200 hover:-translate-y-0.5 cursor-pointer';

export const PublishingLanding: React.FC<PublishingLandingProps> = ({ books, onOpenBook, onBrowseStore, onNavigateSection }) => {
  const hero = useRef<HTMLElement>(null);
  const frame = useRef(0);
  const sample = books.find((b) => b.coverImage);
  const { t, formatPrice, formatNumber } = useT();
  const euros = (n: number) => formatNumber(n, { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
  const showPrice = (p: Price) => ('share' in p ? formatNumber(p.share, { style: 'percent' }) : euros(p.eur));

  // Soft spotlight that follows the pointer, written straight to CSS variables to avoid re-renders.
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || frame.current) return;
    const { clientX, clientY } = e;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const el = hero.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--spot-x', `${clientX - r.left}px`);
      el.style.setProperty('--spot-y', `${clientY - r.top}px`);
    });
  };

  return (
    <div className="text-slate-900">
      {/* Hero */}
      <section
        ref={hero}
        onPointerMove={onPointerMove}
        aria-labelledby="landing-title"
        className="relative isolate overflow-hidden bg-slate-950 text-white"
      >
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(79,70,229,0.55),transparent),radial-gradient(circle_at_12%_85%,rgba(245,158,11,0.16),transparent_40%),radial-gradient(circle_at_90%_70%,rgba(99,102,241,0.25),transparent_45%)]" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(520px_circle_at_var(--spot-x,50%)_var(--spot-y,30%),rgba(165,180,252,0.12),transparent_60%)] motion-reduce:hidden" />
        {HERO_STARS.map(({ pos, delay }) => (
          <span key={pos} aria-hidden className={`absolute ${pos} -z-10 text-amber-200/70 motion-safe:animate-pulse`} style={{ animationDelay: delay }}>
            <AtlasStar className="h-full w-full" />
          </span>
        ))}

        <div className="mx-auto max-w-5xl px-4 pb-10 pt-16 text-center sm:px-6 sm:pt-24">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-200">
              <Sparkles className="h-3.5 w-3.5" /> {t('Self-publishing studio · Early access')}
            </span>
          </Reveal>
          <Reveal delay={80}>
            <h1 id="landing-title" className="mt-6 font-serif text-4xl font-bold leading-[1.1] sm:text-6xl">
              {rich(t('Your book, ready for <0>every shelf</0>'), [(c) => <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-amber-500 bg-clip-text text-transparent">{c}</span>])}
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              {t('BooksAtlas turns your manuscript into print-ready files for Amazon KDP and Lulu, then sells your eBook to readers around the world, from Amsterdam to Accra to Auckland.')}
            </p>
          </Reveal>
          <Reveal delay={240} className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a href={enquiryHref('start')} className={`${primaryButton} bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-300`}>
              {t('Prepare my book')} <ArrowRight className="h-4 w-4" />
            </a>
            <button type="button" onClick={onBrowseStore} className={`${primaryButton} border border-white/20 bg-white/5 text-white backdrop-blur hover:bg-white/10`}>
              {t('Browse the bookstore')}
            </button>
          </Reveal>
          <Reveal delay={320}>
            <p className="mt-5 text-xs text-slate-400">{t('Print-ready packages from {price} · Keep 81% of every eBook sale', { price: euros(99) })}</p>
          </Reveal>
        </div>

        <CoverMarquee books={books} onOpenBook={onOpenBook} />
      </section>

      {/* Audiences */}
      <section id="solutions" aria-labelledby="landing-audiences" className="scroll-mt-36 lg:scroll-mt-44 bg-[#f8f9fa] px-4 py-14 sm:py-20 sm:px-6">
        <SectionHeading id="landing-audiences" eyebrow={t("Who it's for")} title={t('Made for people with something to say')} />
        <div className="mx-auto mt-8 sm:mt-12 grid max-w-6xl gap-6 md:grid-cols-3">
          {AUDIENCES.map(({ icon: Icon, title, body }, i) => (
            <Reveal key={title} delay={i * 100}>
              <article className="group relative h-full overflow-hidden rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200 transition-[box-shadow,translate] duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-indigo-900/5">
                <div aria-hidden className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br from-indigo-100 to-amber-100 opacity-60 transition-transform duration-500 group-hover:scale-125" />
                <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-800 text-amber-200 shadow-lg shadow-indigo-600/20">
                  <Icon className="h-6 w-6" />
                </span>
                <h3 className="relative mt-6 font-serif text-xl font-bold">{t(title)}</h3>
                <p className="relative mt-3 text-sm leading-relaxed text-slate-600">{t(body)}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Services and prices */}
      <section id="pricing" aria-labelledby="landing-services" className="scroll-mt-36 lg:scroll-mt-44 bg-white px-4 py-14 sm:py-20 sm:px-6">
        <SectionHeading
          id="landing-services"
          eyebrow={t('Services')}
          title={t('Everything between the last page and the first sale')}
          intro={t('Fixed prices, no setup fees. Paperbacks print through Amazon KDP or Lulu; your eBook sells here.')}
        />
        <div className="mx-auto mt-8 sm:mt-12 grid max-w-6xl gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map(({ icon: Icon, name, price, unit, body, cta, href, target, featured }, i) => {
            const cls = `${primaryButton} w-full ${featured ? 'bg-amber-400 text-slate-950 hover:bg-amber-300' : 'bg-indigo-600 text-white hover:bg-indigo-500'}`;
            return (
              <Reveal key={name} delay={i * 80}>
                <article className={`relative flex h-full flex-col rounded-3xl p-6 ring-1 transition-shadow duration-300 hover:shadow-xl ${featured ? 'bg-slate-950 text-white ring-slate-900' : 'bg-slate-50 ring-slate-200'}`}>
                  {featured && <span className="absolute -top-3 left-6 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950">{t('Most complete')}</span>}
                  <span className={`flex h-12 w-12 items-center justify-center rounded-full ${featured ? 'bg-white/10 text-amber-300' : 'bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200'}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 text-base font-bold">{t(name)}</h3>
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5">
                    <span className="font-serif text-3xl font-bold">{showPrice(price)}</span>
                    <span className={`text-xs ${featured ? 'text-slate-400' : 'text-slate-500'}`}>{t(unit)}</span>
                  </p>
                  <p className={`mt-3 flex-1 text-sm leading-relaxed ${featured ? 'text-slate-300' : 'text-slate-600'}`}>{t(body)}</p>
                  <div className="mt-6">
                    {target
                      ? <button type="button" onClick={() => onNavigateSection(target)} className={cls}><Calculator className="h-4 w-4" /> {t(cta)}</button>
                      : <a href={href} className={cls}>{t(cta)}</a>}
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* Audiobook publishing: natural narration of a published eBook */}
      <section id="audiobook-publishing" aria-labelledby="landing-audiobook" className="scroll-mt-36 lg:scroll-mt-44 bg-white px-4 pt-6 pb-14 sm:pb-20 sm:px-6">
        <Reveal className="mx-auto max-w-6xl">
          <div className="grid grid-cols-1 gap-8 rounded-3xl bg-amber-50 p-5 ring-1 ring-amber-200 sm:gap-10 sm:rounded-[2rem] sm:p-12 lg:grid-cols-[1.1fr_1fr] [&>*]:min-w-0">
            <div className="space-y-4">
              <span className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-950"><Headphones className="h-3.5 w-3.5" aria-hidden />{t('New · Audiobook publishing')}</span>
              <h2 id="landing-audiobook" className="font-serif text-3xl font-bold text-slate-950 sm:text-4xl">{t('Turn your book into a professional audiobook')}</h2>
              <p className="max-w-lg text-sm leading-relaxed text-slate-700 sm:text-base">
                {t('Your written work becomes an audiobook readers enjoy at home, in the car or on the go. Our AI studio narrator reads clearly and naturally, and lets the emotion of each passage colour the voice (tender, tense, joyful or solemn) so it sounds like a storyteller, not a robot. No studio, no microphone.')}
              </p>
              <button type="button" onClick={() => onNavigateSection('publish')} className={`${primaryButton} bg-slate-950 text-white hover:bg-slate-800`}>
                {t('Publish and add narration')} <ArrowRight className="h-4 w-4" />
              </button>
              <p className="text-xs text-slate-500">{t('Publish your eBook first, then open “Natural audiobook” under it to hear the voices and order.')}</p>
            </div>
            <ul className="grid gap-3 text-sm text-slate-800">
              {[
                [t('Two voices to choose from'), t('Sulafat (warm, female) or Charon (informative, male): play a sample before you order.')],
                [t('From {price}, incl. 21% VAT', { price: formatPrice(24.99) }), t('Up to 60,000 words (about 220 pages), then {price} per extra 10,000 words. You see the exact price first.', { price: formatPrice(3.99) })],
                [t('Fair for technical books'), t('Code examples and tables are announced, not read out, and their words are not charged.')],
                [t('Checked before it starts'), t('An administrator approves each order; you follow its progress and get an invoice.')],
                [t('A real player for listeners'), t('Play, pause, back and forward, chapter by chapter, at any speed from 0.5x to 3x, with the paragraph being read highlighted.')],
                [t('Other languages too'), t('Readers can hear any book in another language with their own device’s voice: each paragraph is translated as they listen.')],
              ].map(([title, text]) => (
                <li key={title} className="flex gap-3 rounded-2xl bg-white p-4 ring-1 ring-amber-100">
                  <AudioLines className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
                  <span><span className="block font-bold text-slate-950">{title}</span><span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{text}</span></span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </section>

      {/* One page for every edition */}
      <section id="book-pages" aria-labelledby="landing-book-page" className="scroll-mt-36 lg:scroll-mt-44 bg-white px-4 pb-14 sm:pb-20 sm:px-6">
        <Reveal className="mx-auto max-w-6xl">
          <div className="relative grid grid-cols-1 items-center gap-8 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-indigo-800 to-slate-950 p-6 text-white sm:gap-10 sm:rounded-[2rem] sm:p-12 lg:grid-cols-2 [&>*]:min-w-0">
            <AtlasStar className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 text-white/5" />
            <div className="relative space-y-4">
              <Eyebrow light>{t('Book pages')}</Eyebrow>
              <h2 id="landing-book-page" className="font-serif text-3xl font-bold sm:text-4xl">{t('One link for every edition')}</h2>
              <p className="max-w-md text-sm leading-relaxed text-indigo-100 sm:text-base">
                {t('Every title gets its own BooksAtlas page. Readers buy the eBook right there, or follow the link to your paperback on Amazon or Lulu. Share it in your newsletter, your bio or your email signature.')}
              </p>
              <p className="max-w-md text-xs text-indigo-200/80">{t('Paperback links may earn us a referral fee. We always say so on the page.')}</p>
              <button type="button" onClick={onBrowseStore} className={`${primaryButton} mt-2 bg-white text-indigo-900 hover:bg-indigo-50`}>
                {t('See book pages in the store')} <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {/* Decorative mock of a book page */}
            <div aria-hidden className="relative mx-auto w-full max-w-sm">
              <div className="absolute -inset-4 rounded-3xl bg-amber-300/20 blur-2xl" />
              <div className="relative rotate-1 rounded-2xl bg-white p-5 text-slate-900 shadow-2xl transition-transform duration-500 hover:rotate-0">
                <div className="mb-4 flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <span className="ml-2 flex flex-1 items-center gap-1.5 truncate rounded-full bg-slate-100 px-3 py-1 text-[10px] text-slate-500"><Link2 className="h-3 w-3" /> booksatlas.app/books/your-book</span>
                </div>
                <div className="flex gap-4">
                  {sample
                    ? <img {...coverProps(sample.coverImage, 200)} alt="" loading="lazy" className="aspect-[2/3] w-24 shrink-0 rounded-md object-cover shadow-lg" />
                    : <div className="aspect-[2/3] w-24 shrink-0 rounded-md bg-gradient-to-br from-indigo-900 to-slate-950" />}
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="truncate font-serif text-base font-bold">{sample?.title ?? t('Your title')}</p>
                    <p className="truncate text-xs text-slate-500">{sample?.author ?? t('Your name')}</p>
                    <div className="rounded-lg bg-indigo-600 px-3 py-2 text-center text-xs font-bold text-white">{t('Buy eBook')}</div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-semibold text-slate-700">
                      <span className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5">Amazon <ArrowUpRight className="h-3 w-3" /></span>
                      <span className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5">Lulu <ArrowUpRight className="h-3 w-3" /></span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* How it works */}
      <section id="how-it-works" aria-labelledby="landing-how" className="scroll-mt-36 lg:scroll-mt-44 bg-[#f8f9fa] px-4 py-14 sm:py-20 sm:px-6">
        <SectionHeading id="landing-how" eyebrow={t('How it works')} title={t('From finished draft to finished book')} intro={t('Four steps from your final manuscript to a book readers can hold or download.')} />
        <div className="mx-auto mt-10 sm:mt-14 max-w-6xl"><HowItWorks onNavigateSection={onNavigateSection} /></div>
      </section>

      {/* Earnings */}
      <section id="earnings" aria-labelledby="landing-earnings" className="scroll-mt-36 lg:scroll-mt-44 bg-white px-4 py-14 sm:py-20 sm:px-6">
        <SectionHeading id="landing-earnings" eyebrow={t('Earnings')} title={t('What could your eBook earn?')} intro={t('Move the sliders to compare Standard and Author Pro for your price and sales.')} />
        <Reveal className="mx-auto mt-8 sm:mt-12 max-w-5xl"><EarningsEstimator /></Reveal>
      </section>

      {/* Commitments */}
      <section id="promise" aria-labelledby="landing-commitments" className="scroll-mt-36 lg:scroll-mt-44 bg-white px-4 pb-14 sm:pb-20 sm:px-6">
        <SectionHeading id="landing-commitments" eyebrow={t('Our promise')} title={t('What you can count on')} />
        <div className="mx-auto mt-8 sm:mt-12 grid max-w-6xl gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {COMMITMENTS.map(({ icon: Icon, title, body }, i) => (
            <Reveal key={title} delay={i * 80} className="text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 ring-8 ring-indigo-50/50">
                <Icon className="h-7 w-7" />
              </span>
              <h3 className="mt-5 font-serif text-lg font-bold">{t(title)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{t(body)}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Trust */}
      <section id="about" aria-labelledby="landing-trust" className="scroll-mt-36 lg:scroll-mt-44 bg-[#f8f9fa] px-4 py-14 sm:py-20 sm:px-6">
        <SectionHeading id="landing-trust" eyebrow={t('Trust')} title={t('Privacy and accessibility, built in')} />
        <div className="mx-auto mt-8 sm:mt-12 grid max-w-5xl gap-6 md:grid-cols-2">
          <Reveal>
            <article className="flex h-full flex-col gap-4 rounded-3xl bg-white p-8 ring-1 ring-slate-200 sm:flex-row">
              <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-slate-950 text-amber-300"><ShieldCheck className="h-9 w-9" /></span>
              <div className="space-y-3">
                <h3 className="font-serif text-lg font-bold">{t('Registered in the Netherlands')}</h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  {t('BooksAtlas is run by {name} in {city} (KvK {kvk}). We follow the EU General Data Protection Regulation: you can see, export or delete your account data at any time.', { name: OPERATOR.name, city: OPERATOR.locality.replace(/^\d{4} [A-Z]{2} /, ''), kvk: OPERATOR.kvk })}
                </p>
                <a href={`${base}privacy`} className="inline-flex items-center gap-1 text-sm font-bold text-indigo-700 hover:text-indigo-900">{t('Read our privacy notice')} <ArrowRight className="h-4 w-4" /></a>
              </div>
            </article>
          </Reveal>
          <Reveal delay={100}>
            <article className="flex h-full flex-col gap-4 rounded-3xl bg-white p-8 ring-1 ring-slate-200 sm:flex-row">
              <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white"><Accessibility className="h-9 w-9" /></span>
              <div className="space-y-3">
                <h3 className="font-serif text-lg font-bold">{t('Books everyone can read')}</h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  {t('We prepare eBooks with the EPUB Accessibility standard in mind, as the European Accessibility Act expects, so readers using screen readers or larger text are not left out.')}
                </p>
                <a href={`${base}legal`} className="inline-flex items-center gap-1 text-sm font-bold text-indigo-700 hover:text-indigo-900">{t('Read our legal notice')} <ArrowRight className="h-4 w-4" /></a>
              </div>
            </article>
          </Reveal>
        </div>
      </section>

      {/* Closing call to action */}
      <section aria-labelledby="landing-start" className="relative isolate overflow-hidden bg-slate-950 px-4 py-20 text-center text-white sm:px-6">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_80%_at_50%_120%,rgba(79,70,229,0.6),transparent),radial-gradient(circle_at_50%_0%,rgba(245,158,11,0.12),transparent_50%)]" />
        <AtlasStar className="mx-auto h-8 w-8 text-amber-300" />
        <Reveal>
          <h2 id="landing-start" className="mt-4 font-serif text-3xl font-bold sm:text-5xl">{t('Your readers are waiting')}</h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
            {t("Tell us about your book. We'll reply by email with what it needs and what it costs, before any work starts.")}
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a href={enquiryHref('start')} className={`${primaryButton} bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-300`}>
              <BookOpenCheck className="h-4 w-4" /> {t('Start my book')}
            </a>
            <a href={enquiryHref('question')} className={`${primaryButton} border border-white/20 text-white hover:bg-white/10`}>
              <Building2 className="h-4 w-4" /> {t('Ask a question')}
            </a>
          </div>
        </Reveal>
      </section>
    </div>
  );
};
