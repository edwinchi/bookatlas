import { useEffect, useState } from 'react';
import React from 'react';
import * as Accordion from '@radix-ui/react-accordion';
import { BarChart3, BookCheck, ChevronDown, FileType2, Globe2, Headphones, Sparkles, type LucideIcon } from 'lucide-react';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';

interface Service {
  id: string;
  icon: LucideIcon;
  name: string;
  price: string;
  priceTone: 'included' | 'addon';
  summary: string;
  details: string[];
  badge?: string;
}

/** What BooksAtlas does for an author. Only services that exist today are listed, with their real price. */
export const SERVICES: Service[] = [
  {
    id: 'convert', icon: FileType2, name: tk('Word and PDF to EPUB'), price: tk('Included'), priceTone: 'included',
    summary: tk('Upload a Word or PDF manuscript and it becomes an EPUB 3 eBook, right in your browser.'),
    details: [
      tk('Chapters from your headings, with a clickable table of contents.'),
      tk('The cover taken from your book: the first picture in Word, or the first page of a PDF with its white margins trimmed.'),
      tk('Title page and copyright page kept; added from your details only when missing.'),
      tk('Your manuscript stays on your device until you press Upload.'),
    ],
  },
  {
    id: 'details', icon: Sparkles, name: tk('Book details filled in for you'), price: tk('Included'), priceTone: 'included',
    summary: tk('Title, author, description, categories and keywords are filled in from your book as soon as you choose the file.'),
    details: [
      tk('Read from your book itself in about a second, without any AI.'),
      tk('Improved by a free AI model when available (OpenRouter or Google Gemini); the opening pages are sent only for this.'),
      tk('Nothing you type is ever replaced, and Undo restores the form.'),
    ],
  },
  {
    id: 'prepare', icon: BookCheck, name: tk('Store-ready preparation and EPUBCheck'), price: tk('Included'), priceTone: 'included',
    summary: tk('We fix what stores reject and validate the book with the official EPUBCheck before it goes on sale.'),
    details: [
      tk('Covers with a back panel cropped to the front; small covers enlarged on request.'),
      tk('Copyright year checked against your details; old EPUB versions upgraded; restricted fonts and heavy images handled.'),
      tk('A readiness report for Amazon KDP and Lulu print, with a correction checklist.'),
      tk('An administrator reviews every book before it is published.'),
    ],
  },
  {
    id: 'sell', icon: Globe2, name: tk('Sell worldwide, keep 81%'), price: tk('81% to you'), priceTone: 'included',
    summary: tk('Readers buy with iDEAL, cards, Apple Pay, Google Pay and more; you receive 81% of the price excluding VAT (BooksAtlas commission 19%).'),
    details: [
      tk('Everyone can read the free preview; buyers open the whole book at once.'),
      tk('BooksAtlas handles VAT and sends every buyer an invoice.'),
      tk('Refunds follow EU consumer law; buyers ask within 14 days and an administrator decides.'),
    ],
  },
  {
    id: 'sales', icon: BarChart3, name: tk('Sales dashboard'), price: tk('Included'), priceTone: 'included',
    summary: tk('See units, revenue, refunds and your share per book and per month.'),
    details: [
      tk('Last 30 days, 12 months or all time.'),
      tk('Recent sales with date and country; buyers are never identified to authors.'),
    ],
  },
  {
    id: 'narration', icon: Headphones, name: tk('Natural audiobook narration'), price: tk('from €49'), priceTone: 'addon', badge: tk('New'),
    summary: tk('Done for you: we narrate your eBook with a natural digital voice of your choice, check it and publish it next to your eBook.'),
    details: [
      tk('15 voices in English, Dutch, French, Spanish and Portuguese, each with a sample. On request, main characters get their own voices.'),
      tk('Standard, incl. 21% VAT: €49 up to 60,000 words (about 220 pages), €99 up to 150,000 words, then €5 per extra 10,000 words. Complete, with character voices and your MP3 chapter files: €40 more.'),
      tk('Examples: a 200-page novel (about 55,000 words) €49, or €89 Complete; a 350-page book (about 96,000 words) €99, or €139 Complete. You see the exact price on your invoice before anything starts.'),
      tk('Technical books: code examples and tables are not read aloud; the narrator says “A code example follows in the book” or “A table follows in the book”, and their words are not charged. Diagrams and screenshots are pictures and are not narrated, so a 400-page PDF full of figures costs less than its page count suggests.'),
      tk('Readers hear it with the paragraph being read highlighted, chapter by chapter.'),
      tk('We email you an invoice; narration starts once it is paid, and you follow its progress under your book.'),
      tk('How to ask: open “Natural audiobook” under your book in “Your eBooks”, play the samples, choose a voice and ask for it. Not published yet? Ask from the Audiobook service on the home page and send us your manuscript.'),
    ],
  },
];

/** Opens one service and scrolls to it, e.g. the header's "Audiobook publishing" (event or #service-<id>). */
export const OPEN_SERVICE_EVENT = 'bookatlas:open-service';

export function ServicesOverview() {
  const { t } = useT();
  const [open, setOpen] = useState<string[]>(() => {
    const id = typeof window !== 'undefined' ? window.location.hash.match(/^#service-([a-z-]+)$/)?.[1] : undefined;
    return id ? [id] : [];
  });
  useEffect(() => {
    const show = (id: string) => {
      setOpen((o) => (o.includes(id) ? o : [...o, id]));
      requestAnimationFrame(() => document.getElementById(`service-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    };
    const onEvent = (e: Event) => show(String((e as CustomEvent<string>).detail));
    window.addEventListener(OPEN_SERVICE_EVENT, onEvent);
    if (open[0]) show(open[0]);
    return () => window.removeEventListener(OPEN_SERVICE_EVENT, onEvent);
  }, []);
  return (
    <section aria-labelledby="services-title" className="space-y-4">
      <div>
        <h2 id="services-title" className="font-serif text-xl font-bold text-slate-900">{t('What BooksAtlas does for you')}</h2>
        <p className="mt-1 text-sm text-slate-600">{t('Everything you need to publish and sell your eBook. Open a service to see what is included.')}</p>
      </div>
      <Accordion.Root type="multiple" value={open} onValueChange={setOpen} className="grid gap-3 md:grid-cols-2">
        {SERVICES.map((s) => (
          <Accordion.Item key={s.id} id={`service-${s.id}`} value={s.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow data-[state=open]:shadow-md">
            <Accordion.Header>
              <Accordion.Trigger className="group flex w-full items-start gap-3 p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 cursor-pointer">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${s.priceTone === 'addon' ? 'bg-amber-100 text-amber-700' : 'bg-indigo-50 text-indigo-600'}`}>
                  <s.icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{t(s.name)}</span>
                    {s.badge && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-950">{t(s.badge)}</span>}
                    {/* On a phone the price sits in the title row, so the summary gets the full width (step 14, 360 px). */}
                    <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold sm:hidden ${s.priceTone === 'addon' ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'}`}>{t(s.price)}</span>
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-600">{t(s.summary)}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-2">
                  <span className={`hidden whitespace-nowrap rounded-full sm:inline px-2.5 py-1 text-[11px] font-semibold ${s.priceTone === 'addon' ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'}`}>{t(s.price)}</span>
                  <ChevronDown className="h-4 w-4 text-slate-400 transition-transform duration-200 group-data-[state=open]:rotate-180" aria-hidden />
                </span>
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Content className="overflow-hidden data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0">
              <ul className="space-y-1.5 border-t border-slate-100 px-4 py-3 pl-[4.25rem] text-xs leading-relaxed text-slate-700">
                {s.details.map((d) => <li key={d} className="list-disc">{t(d)}</li>)}
              </ul>
            </Accordion.Content>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </section>
  );
}
