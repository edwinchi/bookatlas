import React, { useEffect, useRef, useState } from 'react';
import * as RadioGroup from '@radix-ui/react-radio-group';
import { AlertCircle, CheckCircle2, Clock, Headphones, Loader2, Pause, Play } from 'lucide-react';
import { ProgressBar } from './ManuscriptPicker';
import { AudiobookSale } from './AudiobookSale';
import type { NarrationQuote, NarrationVoice, useEbookApi } from './ebookApi';
import { useT, LOCALES } from '../../i18n';
import { VoiceGallery } from '../audiobook/VoiceGallery';
import { NARRATION } from '../pricing/narration';
import { openEnquiry } from '../StartBookDialog';
import type { NarratorVoiceId } from '@workspace/bookatlas-catalog/voices';
import { tk } from '../../i18n/core';

const VOICES: Record<NarrationVoice, { label: string; style: string }> = {
  Sulafat: { label: 'Sulafat', style: tk('Warm, female') },
  Charon: { label: 'Charon', style: tk('Informative, male') },
};

/**
 * "Add a natural audiobook" on a published book (TASK-0008): what it is, the price and length, voice samples,
 * ordering through Stripe, then the order's progress until readers can listen.
 */
export function NarrationPanel({ api, bookId, title, askPrice = false, onPriceAsked }: {
  api: ReturnType<typeof useEbookApi>; bookId: string; title?: string;
  /** Opened from the audiobook-ready email: the price box is offered as an add-on and brought into view. */
  askPrice?: boolean; onPriceAsked?: () => boolean;
}) {
  const [narrator, setNarrator] = useState<NarratorVoiceId>('af_heart');
  const [quote, setQuote] = useState<NarrationQuote | null>(null);
  const [error, setError] = useState('');
  const [voice, setVoice] = useState<NarrationVoice>('Sulafat');
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState<NarrationVoice | null>(null);
  const [loadingSample, setLoadingSample] = useState<NarrationVoice | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const urls = useRef(new Map<NarrationVoice, string>());
  const { t, lang, formatNumber } = useT();
  // The browser's own format in English (as the site always showed), the language's format otherwise.
  const euro = (cents: number) => new Intl.NumberFormat(lang === 'en' ? undefined : LOCALES[lang], { style: 'currency', currency: 'EUR' }).format(cents / 100);
  const num = (n: number) => (lang === 'en' ? String(n) : formatNumber(n));
  // Under an hour in minutes ("0 hours" read wrong for short books), otherwise hours with one decimal.
  const length = (seconds: number) => (seconds < 3600 ? t('{minutes} min', { minutes: Math.max(1, Math.round(seconds / 60)) }) : t('{n} hours', { n: num(Math.round(seconds / 360) / 10) }));

  const load = () => api.narrationQuote(bookId).then(setQuote).catch((e) => setError(e instanceof Error ? e.message : t('Narration details could not be loaded.')));
  useEffect(() => { void load(); return () => { audio.current?.pause(); for (const u of urls.current.values()) URL.revokeObjectURL(u); }; }, [bookId]);
  // While narrating, follow the progress.
  const status = quote?.current?.status;
  useEffect(() => {
    if (status !== 'approved' && status !== 'running') return;
    const timer = setInterval(() => void load(), 15_000);
    return () => clearInterval(timer);
  }, [status]);

  const sample = async (v: NarrationVoice) => {
    if (playing === v) { audio.current?.pause(); setPlaying(null); return; }
    audio.current?.pause();
    setError('');
    try {
      let url = urls.current.get(v);
      if (!url) { setLoadingSample(v); url = await api.narrationSample(v); urls.current.set(v, url); }
      const a = new Audio(url);
      audio.current = a;
      a.onended = () => setPlaying(null);
      await a.play();
      setPlaying(v);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('The sample could not be played.'));
    } finally { setLoadingSample(null); }
  };
  const orderIt = async () => {
    setBusy(true); setError('');
    try {
      const r = await api.orderNarration(bookId, voice);
      // Administrators narrate at no charge: no payment page, narration starts at once.
      if (r.free || !r.url) { await load(); setBusy(false); return; }
      window.location.assign(r.url);
    }
    catch (e) { setError(e instanceof Error ? e.message : t('The order could not be started.')); setBusy(false); }
  };

  const current = quote?.current;
  return (
    <section aria-labelledby={`narration-${bookId}`} className="mt-4 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4">
      <h3 id={`narration-${bookId}`} className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <Headphones className="h-4 w-4 text-amber-600" aria-hidden />{t('Natural audiobook')}
        <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-950">{t('New')}</span>
      </h3>
      {!quote && !error && <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />{t('Loading…')}</p>}
      {error && <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-rose-700"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{error}</p>}

      {/* Authors (owner decision 2026-12-24): choose a voice from the real samples and ask; BooksAtlas sends an invoice,
          then narrates on its own computer. Administrators keep the direct start below. */}
      {quote && !current && !quote.free && (
        <div className="mt-2 space-y-3" data-testid="narration-request">
          <p className="text-xs leading-relaxed text-slate-700">{t('We narrate your book with a natural digital voice, check it and publish it next to your eBook. Readers listen chapter by chapter with the paragraph being read highlighted; readers without the book hear the free preview part.')}</p>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[[t('Words'), quote.words.toLocaleString(lang === 'en' ? undefined : LOCALES[lang])], [t('About'), length(quote.hours * 3600)], [t('Price'), euro(quote.priceCents)]].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-white px-2 py-1.5 ring-1 ring-amber-100"><dt className="text-[10px] uppercase tracking-wide text-slate-500">{k}</dt><dd className="text-sm font-bold text-slate-900">{v}</dd></div>
            ))}
          </dl>
          <p className="text-[11px] text-slate-600">{t('That is the Standard price. Complete, with a voice for each main character and your MP3 chapter files: {price}.', { price: euro(quote.priceCents + NARRATION.completeExtraCents) })}</p>
          <VoiceGallery value={narrator} onChange={setNarrator} compact />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => openEnquiry('audiobook', { voice: narrator, title: title ?? '' })} data-testid="narration-ask"
              className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer">
              <Headphones className="h-3.5 w-3.5" aria-hidden />{t('Ask for this audiobook')}
            </button>
            <p className="text-[11px] text-slate-500">{t('Incl. 21% VAT. We email you an invoice; narration starts once it is paid. You can follow the progress here.')}</p>
          </div>
        </div>
      )}

      {quote && !current && quote.free && (
        <div className="mt-2 space-y-3">
          <p className="text-xs leading-relaxed text-slate-700">
            {t('Your book read aloud by a natural Google Gemini studio voice instead of the robotic device voice. It is recorded once, then every reader can listen, chapter by chapter, with the paragraph being read highlighted. Readers without the book hear the free preview part. Code examples and tables are not read aloud (a short spoken note points to them), and diagrams and screenshots are not narrated; only the words read aloud are counted in the price.')}
          </p>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[[t('Words'), quote.words.toLocaleString(lang === 'en' ? undefined : LOCALES[lang])], [t('About'), length(quote.hours * 3600)], [t('Price'), quote.free ? t('Free (admin)') : euro(quote.priceCents)]].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-white px-2 py-1.5 ring-1 ring-amber-100"><dt className="text-[10px] uppercase tracking-wide text-slate-500">{k}</dt><dd className="text-sm font-bold text-slate-900">{v}</dd></div>
            ))}
          </dl>
          <RadioGroup.Root value={voice} onValueChange={(v) => setVoice(v as NarrationVoice)} aria-label={t('Narrator voice')} className="grid gap-2 sm:grid-cols-2">
            {quote.voices.map((v) => (
              <div key={v} className={`flex items-center gap-3 rounded-xl border bg-white px-3 py-2 ${voice === v ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-slate-200'}`}>
                <RadioGroup.Item value={v} id={`voice-${bookId}-${v}`} className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-slate-400 data-[state=checked]:border-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                  <RadioGroup.Indicator className="h-2 w-2 rounded-full bg-indigo-600" />
                </RadioGroup.Item>
                <label htmlFor={`voice-${bookId}-${v}`} className="min-w-0 flex-1 cursor-pointer text-xs"><span className="block font-semibold text-slate-900">{VOICES[v].label}</span><span className="text-slate-500">{t(VOICES[v].style)}</span></label>
                <button type="button" onClick={() => void sample(v)} aria-label={playing === v ? t('Stop a sample of {voice}', { voice: v }) : t('Play a sample of {voice}', { voice: v })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 cursor-pointer">
                  {loadingSample === v ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : playing === v ? <Pause className="h-3 w-3" aria-hidden /> : <Play className="h-3 w-3" aria-hidden />}{t('Sample')}
                </button>
              </div>
            ))}
          </RadioGroup.Root>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void orderIt()} disabled={busy}
              className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60 cursor-pointer">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Headphones className="h-3.5 w-3.5" aria-hidden />}{quote.free ? t('Narrate free (admin)') : t('Order for {price}', { price: euro(quote.priceCents) })}
            </button>
            <p className="text-[11px] text-slate-500">{quote.free
              ? t('As an administrator you narrate at no charge; it starts straight away. Authors pay {price} for this book.', { price: euro(quote.priceCents) })
              : t('Incl. 21% VAT. Paid securely with Stripe; an administrator approves before narration starts. You receive an invoice.')}</p>
          </div>
        </div>
      )}

      {current && (
        <div className="mt-2 space-y-2 text-xs text-slate-700">
          <p className="text-slate-500">{t('Voice: {voice} ({style}) · {price}', { voice: VOICES[current.voice].label, style: t(VOICES[current.voice].style), price: current.priceCents === 0 ? t('Free (admin)') : euro(current.priceCents) })}</p>
          {current.status === 'awaiting_payment' && <p className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden />{t('Waiting for payment. If you closed the payment page, order again.')}</p>}
          {current.status === 'paid' && <p className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden />{t('Paid, thank you. An administrator approves the narration, usually within 2 working days.')}</p>}
          {(current.status === 'approved' || current.status === 'running') && (
            <ProgressBar value={current.total ? (current.done / current.total) * 100 : 0} label={t('Narrating: part {n} of {total}…', { n: Math.min(current.done + 1, current.total), total: current.total })} />
          )}
          {/* Waiting for Google's free-tier limit: it continues by itself (owner request 2026-11-16). */}
          {current.status === 'running' && current.error && <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-amber-900"><Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{current.error}</p>}
          {current.status === 'done' && <p className="flex items-center gap-1.5 font-semibold text-emerald-800"><CheckCircle2 className="h-4 w-4" aria-hidden />{t('Your natural audiobook is live ({length}). Readers choose “Listen to the book”.', { length: length(current.seconds) })}</p>}
          {current.status === 'done' && quote?.sale && <AudiobookSale api={api} bookId={bookId} sale={quote.sale} onSaved={() => void load()} ask={askPrice} onAsked={onPriceAsked} />}
          {current.status === 'failed' && (quote?.free ? (
            // Administrators see the reason and can resume here.
            <div className="space-y-2 rounded-lg bg-rose-50 p-2.5 text-rose-800">
              <p className="flex items-start gap-1.5"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{current.error ?? t('Narration paused after an error.')}</p>
              <p className="text-[11px] text-rose-700">{t('{n} of {total} parts recorded so far.', { n: current.done, total: current.total })}</p>
              <button type="button" disabled={busy} onClick={() => { setBusy(true); setError(''); api.decideNarration(current.id, 'resume').then(() => load()).catch((e) => setError(e instanceof Error ? e.message : t('Could not resume.'))).finally(() => setBusy(false)); }}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-600 disabled:opacity-60 cursor-pointer">
                {busy ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : <Play className="h-3 w-3" aria-hidden />}{t('Resume narration')}
              </button>
            </div>
          ) : <p className="flex items-start gap-1.5 text-rose-700"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{t('Narration paused after an error. An administrator will resume it; you do not need to do anything.')}</p>)}
        </div>
      )}
    </section>
  );
}
