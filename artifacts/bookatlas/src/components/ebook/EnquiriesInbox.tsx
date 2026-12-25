import React, { useCallback, useEffect, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { Check, Inbox, Mail, RefreshCw, RotateCcw, Star } from 'lucide-react';
import { useEbookApi, type BookEnquiry } from './ebookApi';
import { useT, LOCALES } from '../../i18n';
import { tk } from '../../i18n/core';
import { useVoiceLabel } from '../audiobook/VoiceGallery';
import { reviewRequestMailto } from './reviewRequest';

/** Translation enquiry languages (enquiries/service.ts ENQUIRY_LANGUAGES). */
const LANGUAGE_NAMES: Record<string, string> = { en: tk('English'), nl: tk('Dutch'), fr: tk('French'), de: tk('German'), es: tk('Spanish'), pt: tk('Portuguese'), other: tk('Another language') };

const TOPIC: Record<string, string> = {
  start: tk('Start a book'), print: tk('Print-ready files (€99)'), premium: tk('Premium with cover (€249)'), ebook: tk('Sell my eBook'),
  audiobook: tk('Audiobook'), question: tk('Question'), help: tk('Help'), copyright: tk('Copyright report'), translation: tk('Translate my book'), review: tk('Author review'), launch: tk('Early access'),
};

/**
 * Messages from the "Start my book" form (owner request 2026-11-18), for administrators on the Publish page.
 * Answer by email (the reply link fills in the subject), then mark the enquiry answered.
 */
export function EnquiriesInbox() {
  const api = useEbookApi();
  const [items, setItems] = useState<BookEnquiry[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'new' | 'answered'>('new');
  const { t, lang } = useT();
  const voiceLabel = useVoiceLabel();

  const load = useCallback(async () => {
    setError('');
    try { setItems(await api.enquiries()); } catch (e) { setError(e instanceof Error ? e.message : t('The enquiries could not be loaded.')); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void load(); }, [load]);

  const mark = async (e: BookEnquiry, answered: boolean) => {
    try {
      const next = await api.setEnquiryAnswered(e.id, answered);
      setItems((list) => list?.map((x) => (x.id === e.id ? next : x)) ?? null);
    } catch (err) { setError(err instanceof Error ? err.message : t('Could not update the enquiry.')); }
  };

  const feature = async (e: BookEnquiry, featured: boolean) => {
    try {
      const next = await api.setReviewFeatured(e.id, featured);
      setItems((list) => list?.map((x) => (x.id === e.id ? next : x)) ?? null);
    } catch (err) { setError(err instanceof Error ? err.message : t('Could not update the enquiry.')); }
  };

  const shown = (items ?? []).filter((e) => e.status === tab);
  const newCount = (items ?? []).filter((e) => e.status === 'new').length;
  const reply = (e: BookEnquiry) => `mailto:${e.email}?subject=${encodeURIComponent(`Re: ${e.title || TOPIC[e.topic] || 'Your BooksAtlas enquiry'}`)}`;

  return (
    <section aria-labelledby="enquiries-inbox" className="rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50/70 to-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="enquiries-inbox" className="flex items-center gap-2 font-serif text-lg font-bold text-slate-900">
          <Inbox className="h-5 w-5 text-amber-600" aria-hidden />{t('Book enquiries')}
          {newCount > 0 && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">{t('{n} new', { n: newCount })}</span>}
        </h2>
        <button type="button" onClick={() => void load()} aria-label={t('Refresh enquiries')} className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-amber-100 hover:text-slate-900 cursor-pointer"><RefreshCw className="h-4 w-4" /></button>
      </div>
      <p className="mt-1 text-xs text-slate-600">{t('Messages from “Start my book” and the contact buttons. Reply by email, then mark them answered. They are deleted after 12 months.')}</p>
      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-800 ring-1 ring-inset ring-rose-200">{error}</p>}
      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as 'new' | 'answered')} className="mt-3">
        <Tabs.List aria-label={t('Enquiries')} className="inline-flex flex-wrap rounded-full bg-slate-100 p-1">
          {(['new', 'answered'] as const).map((k) => (
            <Tabs.Trigger key={k} value={k} className="rounded-full px-3 py-1 text-xs font-semibold text-slate-600 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm cursor-pointer">
              {k === 'new' ? t('To answer') : t('Answered')}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value={tab} className="mt-3 space-y-3 focus-visible:outline-none">
          {items === null && !error && <p className="text-xs text-slate-500">{t('Loading…')}</p>}
          {items !== null && shown.length === 0 && <p className="text-xs text-slate-500">{tab === 'new' ? t('Nothing to answer.') : t('No answered enquiries yet.')}</p>}
          {shown.map((e) => (
            <article key={e.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-[13px] text-slate-700">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-slate-900">{e.name} <span className="font-normal text-slate-500">· {e.email}</span></p>
                <time dateTime={e.createdAt} className="text-[11px] text-slate-500">{new Date(e.createdAt).toLocaleString(lang === 'en' ? 'en-GB' : LOCALES[lang], { dateStyle: 'medium', timeStyle: 'short' })}</time>
              </div>
              <p className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">{TOPIC[e.topic] ? t(TOPIC[e.topic]) : e.topic}</span>
                {e.title && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{t('“{excerpt}”', { excerpt: e.title })}</span>}
                {e.formats.map((f) => <span key={f} className="rounded-full bg-slate-100 px-2 py-0.5 capitalize text-slate-700">{f}</span>)}
                {e.languages?.length ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">{t('Into: {languages}', { languages: e.languages.map((l) => (LANGUAGE_NAMES[l] ? t(LANGUAGE_NAMES[l]) : l)).join(', ') })}</span> : null}
                {e.voice && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-800">{t('Voice: {voice}', { voice: voiceLabel(e.voice) })}</span>}
                {e.characterVoices && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-800">{t('Character voices')}</span>}
                {e.tier && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">{t(e.tier === 'complete' ? 'Complete' : 'Standard')}</span>}
                {e.bundle === 'nl-launch' && <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">{t('Dutch launch bundle')}</span>}
                {e.topic === 'review' && <span className={e.consent ? 'rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900' : 'rounded-full bg-slate-100 px-2 py-0.5 text-slate-700'}>{e.consent ? t('May be published') : t('Not for publication')}</span>}
                {e.launchTier && <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-900">{e.launchTier === 'gold' ? t('Gold · launch for you') : t('Silver · launch kit')}</span>}
                {e.campaign && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">{t('Campaign: {name}', { name: e.campaign })}</span>}
                {e.trimSize && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{e.trimSize}</span>}
                {e.paper && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{t('{paper} paper', { paper: e.paper })}</span>}
                {e.pages && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{t('{n} pages', { n: e.pages })}</span>}
              </p>
              <p className="mt-2 whitespace-pre-wrap">{e.message}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={reply(e)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-700"><Mail className="h-3.5 w-3.5" />{t('Reply by email')}</a>
                {e.topic === 'review' && e.consent && <button type="button" onClick={() => void feature(e, !e.featured)} data-testid="feature-review" className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold cursor-pointer ${e.featured ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50' : 'bg-indigo-600 text-white hover:bg-indigo-500'}`}><Star className="h-3.5 w-3.5" aria-hidden />{e.featured ? t('Hide from the site') : t('Show on the site')}</button>}
                {e.topic === 'audiobook' && <a href={reviewRequestMailto(e)} data-testid="ask-review" title={t('Send this after the audiobook is live')} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-400 px-3 text-xs font-bold text-slate-950 hover:bg-amber-300"><Star className="h-3.5 w-3.5" aria-hidden />{t('Ask for a review')}</a>}
                {e.status === 'new'
                  ? <button type="button" onClick={() => void mark(e, true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"><Check className="h-3.5 w-3.5" />{t('Mark answered')}</button>
                  : <button type="button" onClick={() => void mark(e, false)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"><RotateCcw className="h-3.5 w-3.5" />{t('Move back to answer')}</button>}
              </div>
            </article>
          ))}
        </Tabs.Content>
      </Tabs.Root>
    </section>
  );
}
