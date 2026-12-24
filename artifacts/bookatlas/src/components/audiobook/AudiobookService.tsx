import React, { useState } from 'react';
import { ArrowRight, AudioLines, BadgeCheck, BookOpenCheck, FileUp, Headphones, Mail, Mic2, ShieldCheck, Sparkles, UsersRound } from 'lucide-react';
import type { NarratorVoiceId } from '@workspace/bookatlas-catalog/voices';
import { NARRATION } from '../pricing/narration';
import { openEnquiry } from '../StartBookDialog';
import { VoiceGallery } from './VoiceGallery';
import { useT } from '../../i18n';

/**
 * The audiobook service, done for you (owner request 2026-12-24). Authors and readers choose a voice from real
 * samples and ask for an audiobook; BooksAtlas emails an invoice, the author replies with the manuscript (PDF, EPUB
 * or Word), and BooksAtlas prepares the eBook, narrates it on its own computer, checks it and publishes both.
 * Packaged after the leading services: free choice of voice with samples (retail auto-narration), a flat price by
 * length (done-for-you AI narration), a check before release and a clear digital-narration label (Apple Books), and
 * the rights rule (Google Play). Prices are the narration table in pricing/narration.ts.
 */
export function AudiobookService({ onOpenPublish }: { onOpenPublish: () => void }) {
  const { t, formatPrice, formatNumber } = useT();
  const [voice, setVoice] = useState<NarratorVoiceId>('af_heart');
  const request = () => openEnquiry('audiobook', { voice });

  const steps = [
    { icon: Headphones, title: t('Choose a voice'), body: t('Listen to the samples below and pick the voice that suits your book.') },
    { icon: Mail, title: t('Ask for your audiobook'), body: t('Send the request. We email you an invoice with the exact price and the delivery date.') },
    { icon: FileUp, title: t('Send your manuscript'), body: t('Reply with your book as PDF, EPUB or Word. Already on BooksAtlas? We use that file.') },
    { icon: BookOpenCheck, title: t('We publish it for you'), body: t('We prepare your eBook, narrate it, check it and publish both. You get an email when it is live.') },
  ];
  const included = [
    [Mic2, t('Narration in the voice you choose'), t('{n} voices in English, Dutch, French, Spanish and Portuguese.', { n: 15 })],
    [UsersRound, t('A voice for every character'), t('On request, dialogue is read in a different voice for each main character.')],
    [BookOpenCheck, t('Your eBook prepared and published'), t('Formatted for every screen and listed in the BooksAtlas store, at no extra cost.')],
    [BadgeCheck, t('Checked before release'), t('We listen through the recording and fix names and pronunciation before readers hear it.')],
    [AudioLines, t('A real player for your listeners'), t('Chapter by chapter, 0.5x to 3x, with the paragraph being read highlighted.')],
    [Sparkles, t('You keep 81% of every sale'), t('Sell the audiobook on its own or together with the eBook.')],
  ] as const;

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-indigo-900/5 ring-1 ring-slate-200 sm:rounded-[2rem]" data-testid="audiobook-service">
      {/* Offer */}
      <div className="grid gap-8 bg-slate-950 p-6 text-white sm:p-10 lg:grid-cols-[1.25fr_1fr] lg:gap-12">
        <div className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-950"><Headphones className="h-3.5 w-3.5" aria-hidden />{t('Audiobook service · done for you')}</span>
          <h2 id="landing-audiobook" className="font-serif text-3xl font-bold leading-tight sm:text-4xl">{t('Your book as an audiobook. We do the work.')}</h2>
          <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">{t('Send us your manuscript and choose a voice. We prepare your eBook, narrate it with a natural digital voice, check every chapter and publish both on BooksAtlas, ready for readers to buy and listen.')}</p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button type="button" onClick={request} data-testid="audiobook-request" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-amber-400 px-6 text-sm font-bold text-slate-950 transition hover:-translate-y-0.5 hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200 cursor-pointer">
              {t('Ask for your audiobook')}<ArrowRight className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" onClick={onOpenPublish} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white/10 px-6 text-sm font-bold text-white ring-1 ring-white/20 transition hover:bg-white/15 cursor-pointer">{t('My book is already on BooksAtlas')}</button>
          </div>
        </div>
        <div className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10">
          <p className="text-xs font-bold uppercase tracking-wide text-amber-300">{t('One clear price')}</p>
          <p className="mt-2 font-serif text-4xl font-bold">{formatPrice(NARRATION.baseCents / 100)}</p>
          <p className="text-sm text-slate-300">{t('up to {words} words (about {pages} pages), VAT included', { words: formatNumber(NARRATION.baseWords), pages: formatNumber(220) })}</p>
          <p className="mt-3 border-t border-white/10 pt-3 text-sm text-slate-300">{t('Longer books: {price} for every further {words} words. You see the exact price on your invoice before anything starts.', { price: formatPrice(NARRATION.extraCents / 100), words: formatNumber(NARRATION.extraWords) })}</p>
          <p className="mt-3 flex items-start gap-2 text-xs text-slate-400"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden />{t('Nothing to pay on the site: you pay the invoice once you are happy with the quote.')}</p>
        </div>
      </div>

      {/* How it works */}
      <ol className="grid gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(({ icon: Icon, title, body }, i) => (
          <li key={title} className="bg-white p-5 sm:p-6">
            <span className="flex items-center gap-2 text-xs font-bold text-indigo-600"><span className="grid h-7 w-7 place-items-center rounded-full bg-indigo-600 text-[12px] text-white">{i + 1}</span><Icon className="h-4 w-4" aria-hidden /></span>
            <p className="mt-3 text-sm font-bold text-slate-900">{title}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{body}</p>
          </li>
        ))}
      </ol>

      {/* Voices */}
      <div className="border-t border-slate-200 bg-slate-50 p-6 sm:p-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-serif text-2xl font-bold text-slate-900">{t('Hear the voices')}</h3>
            <p className="mt-1 text-sm text-slate-600">{t('Every sample is recorded the way your book will be. The star marks our favourites.')}</p>
          </div>
          <button type="button" onClick={request} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-500 cursor-pointer">{t('Ask for this voice')}<ArrowRight className="h-4 w-4" aria-hidden /></button>
        </div>
        <div className="mt-5"><VoiceGallery value={voice} onChange={setVoice} /></div>
      </div>

      {/* Included */}
      <div className="border-t border-slate-200 p-6 sm:p-10">
        <h3 className="font-serif text-2xl font-bold text-slate-900">{t('What is included')}</h3>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {included.map(([Icon, title, body]) => (
            <li key={title} className="flex gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700"><Icon className="h-5 w-5" aria-hidden /></span>
              <span><span className="block text-sm font-bold text-slate-900">{title}</span><span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{body}</span></span>
            </li>
          ))}
        </ul>
        <p className="mt-6 rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-600 ring-1 ring-slate-200">{t('You need the audiobook rights to your book: as its author you usually have them, unless you gave them to a publisher. Our narration uses natural digital voices, not a human narrator.')}</p>
      </div>
    </div>
  );
}
