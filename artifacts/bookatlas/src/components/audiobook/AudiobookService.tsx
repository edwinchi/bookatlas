import React, { useState } from 'react';
import { Check, Languages, ArrowRight, AudioLines, BadgeCheck, BookOpenCheck, FileUp, Headphones, Mail, Mic2, ShieldCheck, Sparkles, UsersRound } from 'lucide-react';
import type { NarratorVoiceId } from '@workspace/bookatlas-catalog/voices';
import { NARRATION, NL_LAUNCH_BUNDLE, launchBundleCents, narrationPriceCents } from '../pricing/narration';
import { openEnquiry } from '../StartBookDialog';
import { VoiceGallery } from './VoiceGallery';
import { AuthorReviews } from './AuthorReviews';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';

/**
 * The audiobook service, done for you (owner request 2026-12-24). Authors and readers choose a voice from real
 * samples and ask for an audiobook; BooksAtlas emails an invoice, the author replies with the manuscript (PDF, EPUB
 * or Word), and BooksAtlas prepares the eBook, narrates it on its own computer, checks it and publishes both.
 * Packaged after the leading services: free choice of voice with samples (retail auto-narration), a flat price by
 * length (done-for-you AI narration), a check before release and a clear digital-narration label (Apple Books), and
 * the rights rule (Google Play). Prices are the narration table in pricing/narration.ts.
 */
/** When the comparison below was checked against Apple, Google and Amazon's own help pages. */
const CHECKED_ON = '2026-12-24';
const ROWS = [
  { label: tk('Who can use it'), us: tk('Every author, from today'), them: [tk('Through a partner; eBook on Apple Books'), tk('eBook on Google Play'), tk('By invitation (beta)')] },
  { label: tk('Languages'), us: tk('English, Dutch, French, Spanish, Portuguese'), them: [tk('English books only'), tk('Six, including Hindi'), tk('English, Spanish, Italian, French')] },
  { label: tk('Where it sells'), us: tk('Worldwide, including Africa with mobile money'), them: [tk('Apple Books'), tk('Google Play, and wherever you choose'), tk('US store only')] },
  { label: tk('Your share of each sale'), us: tk('81% of the price excluding VAT'), them: [tk('Not published'), tk('52%'), tk('40%')] },
  { label: tk('The audio files'), us: tk('Yours, as MP3 chapters (Complete)'), them: [tk('Not stated'), tk('Downloadable after publishing'), tk('Amazon keeps them')] },
  { label: tk('Price'), us: tk('From €49, one invoice'), them: [tk('Free'), tk('Free for a limited time'), tk('Free')] },
] as const;

const TIERS = [
  { id: 'standard', name: tk('Standard'), points: [tk('The voice you choose'), tk('Your eBook prepared and published'), tk('Checked before release')] },
  { id: 'complete', name: tk('Complete'), points: [tk('Everything in Standard'), tk('A voice for each main character'), tk('Your MP3 chapter files')] },
] as const;

export function AudiobookService({ onOpenPublish }: { onOpenPublish: () => void }) {
  const { t, formatPrice, formatNumber, formatDate } = useT();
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
    [UsersRound, t('A voice for every character'), t('With Complete, dialogue is read in a different voice for each main character.')],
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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" data-testid="audiobook-tiers">
          {TIERS.map((tier) => (
            <div key={tier.id} className={`flex flex-col rounded-2xl p-5 ring-1 ${tier.id === 'complete' ? 'bg-white text-slate-900 ring-amber-300' : 'bg-white/5 ring-white/10'}`}>
              <p className={`text-xs font-bold uppercase tracking-wide ${tier.id === 'complete' ? 'text-amber-700' : 'text-amber-300'}`}>{t(tier.name)}</p>
              <p className="mt-1 font-serif text-4xl font-bold">{formatPrice(narrationPriceCents(NARRATION.baseWords, tier.id) / 100)}</p>
              <p className={`text-xs ${tier.id === 'complete' ? 'text-slate-600' : 'text-slate-300'}`}>{t('up to {words} words · {long} up to {longWords} words', { words: formatNumber(NARRATION.baseWords), long: formatPrice(narrationPriceCents(NARRATION.longWords, tier.id) / 100), longWords: formatNumber(NARRATION.longWords) })}</p>
              <ul className={`mt-3 flex-1 space-y-1.5 text-xs ${tier.id === 'complete' ? 'text-slate-700' : 'text-slate-300'}`}>
                {tier.points.map((p) => <li key={p} className="flex gap-1.5"><Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${tier.id === 'complete' ? 'text-indigo-600' : 'text-amber-400'}`} aria-hidden />{t(p)}</li>)}
              </ul>
              <button type="button" onClick={() => openEnquiry('audiobook', { voice, tier: tier.id })} data-testid={`audiobook-choose-${tier.id}`}
                className={`mt-4 inline-flex min-h-10 items-center justify-center rounded-full px-4 text-xs font-bold transition cursor-pointer ${tier.id === 'complete' ? 'bg-indigo-600 text-white hover:bg-indigo-500' : 'bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20'}`}>{t('Choose {tier}', { tier: t(tier.name) })}</button>
            </div>
          ))}
          <p className="flex items-start gap-2 text-xs text-slate-400 sm:col-span-2 lg:col-span-1 xl:col-span-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden />{t('VAT included. Longer books: {price} for every further {words} words. Nothing to pay on the site: you pay the invoice once you are happy with the quote.', { price: formatPrice(NARRATION.extraCents / 100), words: formatNumber(NARRATION.extraWords) })}</p>
        </div>
      </div>

      {/* Dutch launch bundle (owner decision 2026-12-25) */}
      <div className="flex flex-col gap-4 bg-amber-400 px-6 py-5 text-slate-950 sm:flex-row sm:items-center sm:justify-between sm:px-10" data-testid="audiobook-bundle">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider">{t('Dutch launch bundle · for books in Dutch')}</p>
          <p className="mt-1 font-serif text-2xl font-bold">{t('Audiobook in Dutch + print-ready files: {price}', { price: formatPrice(launchBundleCents(NARRATION.baseWords) / 100) })}</p>
          <p className="mt-1 text-sm">{t('A Standard audiobook in the Dutch voice and our print-ready package for Amazon KDP and Lulu, together {saving} less. Up to {words} words; longer books save {saving} too.', { saving: formatPrice(NL_LAUNCH_BUNDLE.savingCents / 100), words: formatNumber(NARRATION.baseWords) })}</p>
        </div>
        <button type="button" onClick={() => openEnquiry('audiobook', { voice: NL_LAUNCH_BUNDLE.voice, tier: 'standard', bundle: 'nl-launch' })} data-testid="audiobook-choose-bundle"
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-slate-950 px-6 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer">{t('Choose the bundle')}<ArrowRight className="h-4 w-4" aria-hidden /></button>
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

      <AuthorReviews />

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

      {/* How we compare (owner request 2026-12-24). Facts from each company's own help pages, checked 2026-12-24;
          update CHECKED_ON and the rows if their terms change. */}
      <div className="border-t border-slate-200 bg-slate-950 p-6 text-white sm:p-10" data-testid="audiobook-compare">
        <p className="text-xs font-bold uppercase tracking-wide text-amber-300">{t('How we compare')}</p>
        <h3 className="mt-2 max-w-3xl font-serif text-2xl font-bold sm:text-3xl">{t('Apple, Google and Amazon narrate for free, but with strings attached. Ours has none of them.')}</h3>
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-amber-400 px-4 py-1.5 text-sm font-bold text-slate-950" data-testid="audiobook-dutch"><Languages className="h-4 w-4" aria-hidden />{t('BooksAtlas is the only one of the four that narrates in Dutch.')}</p>
        <ul className="mt-5 grid gap-3 md:grid-cols-3">
          {[
            ['Apple', t('English books only, through partners such as Draft2Digital, and only for eBooks already on Apple Books. It takes one to two months.')],
            ['Google', t('Free “for a limited time”. If the audiobook is sold anywhere else, it must also be sold on Google Play.')],
            ['Amazon', t('By invitation only, in the US store only. Amazon keeps the audio file, and with KDP Select the audiobook can be sold only through Amazon.')],
          ].map(([who, text]) => (
            <li key={who} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10"><p className="text-sm font-bold text-white">{who}</p><p className="mt-1 text-xs leading-relaxed text-slate-300">{text}</p></li>
          ))}
        </ul>
        <div className="mt-6 overflow-x-auto rounded-2xl ring-1 ring-white/10">
          <table className="w-full min-w-[44rem] text-left text-xs">
            <caption className="sr-only">{t('Audiobook narration compared')}</caption>
            <thead className="bg-white/5 text-slate-300">
              <tr><th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">{t('Feature')}</span></th><th scope="col" className="px-4 py-3 font-bold text-amber-300">BooksAtlas</th><th scope="col" className="px-4 py-3 font-semibold">Apple Books</th><th scope="col" className="px-4 py-3 font-semibold">Google Play</th><th scope="col" className="px-4 py-3 font-semibold">Amazon KDP</th></tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {ROWS.map((r) => (
                <tr key={r.label}>
                  <th scope="row" className="px-4 py-3 font-semibold text-slate-200">{t(r.label)}</th>
                  <td className="bg-amber-400/10 px-4 py-3 font-semibold text-white">{t(r.us)}</td>
                  {r.them.map((x, i) => <td key={i} className="px-4 py-3 text-slate-400">{t(x)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-slate-500">{t('Checked on {date} against each company’s own help pages; their terms can change. Apple Books, Google Play and Amazon KDP are trademarks of their owners.', { date: formatDate(CHECKED_ON, { dateStyle: 'long' }) })}</p>
        <button type="button" onClick={request} className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-amber-400 px-6 text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer">{t('Ask for your audiobook')}<ArrowRight className="h-4 w-4" aria-hidden /></button>
      </div>
    </div>
  );
}
