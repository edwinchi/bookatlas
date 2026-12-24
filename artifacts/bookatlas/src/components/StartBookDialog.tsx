import React, { useEffect, useId, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import { BookOpenCheck, Check, Copy, Loader2, Mail, X } from 'lucide-react';
import { OPERATOR } from './LegalDocument';
import { rich, useT } from '../i18n';
import { tk } from '../i18n/core';
import { NARRATOR_VOICES } from '@workspace/bookatlas-catalog/voices';
import { NARRATION, launchBundleCents } from './pricing/narration';
import { CheckBox, SelectBox } from './ui/select-box';

/**
 * "Start my book" and the other contact buttons (owner request 2026-11-18). They were mailto links, which do
 * nothing without an email app, so they open this form instead. Any link to `#start-book` or
 * `#enquiry-<topic>` opens it, which also makes it shareable (booksatlas.app/#start-book).
 */
export const TOPICS = [
  { id: 'start', label: tk('Start a book') },
  { id: 'print', label: tk('Print-ready files (€99)') },
  { id: 'premium', label: tk('Premium with cover (€249)') },
  { id: 'ebook', label: tk('Sell my eBook') },
  { id: 'audiobook', label: tk('Audiobook') },
  { id: 'translation', label: tk('Translate my book') },
  { id: 'question', label: tk('A question') },
  { id: 'copyright', label: tk('Copyright problem') },
] as const;
/** 'review' (owner request 2026-12-25): an author's review after a delivered order, opened from the link in our email; not a chip. */
export type Topic = typeof TOPICS[number]['id'] | 'help' | 'review';

/** The link that opens the form on a topic. */
export const enquiryHref = (topic: Topic = 'start') => (topic === 'start' ? '#start-book' : `#enquiry-${topic}`);
/** What a page already knows about the book, filled into the form (e.g. from the dropped manuscript). */
export interface EnquiryPrefill { title?: string; pages?: number; formats?: string[]; trimSize?: string; paper?: string; message?: string; voice?: string; tier?: 'standard' | 'complete'; bundle?: 'nl-launch' }
const PREFILL_EVENT = 'bookatlas:enquiry';
/** The ad campaign a visitor came from (utm_campaign), kept for this visit so an enquiry says which campaign brought it. */
const CAMPAIGN_KEY = 'bookatlas:campaign';
if (typeof window !== 'undefined') {
  const c = new URLSearchParams(window.location.search).get('utm_campaign');
  if (c && /^[\w-]{1,60}$/.test(c)) try { sessionStorage.setItem(CAMPAIGN_KEY, c); } catch { /* storage blocked */ }
}
const campaign = () => { try { return sessionStorage.getItem(CAMPAIGN_KEY) ?? undefined; } catch { return undefined; } };
/** Opens the form on a topic with some answers already filled in. */
export const openEnquiry = (topic: Topic, prefill: EnquiryPrefill = {}) =>
  window.dispatchEvent(new CustomEvent(PREFILL_EVENT, { detail: { topic, prefill } }));

const topicFromHash = (hash: string): Topic | null => {
  if (hash === '#start-book') return 'start';
  const m = /^#enquiry-([a-z]+)$/.exec(hash);
  return m && ([...TOPICS.map((t) => t.id), 'help', 'review'] as string[]).includes(m[1]!) ? m[1] as Topic : null;
};

const FORMATS = [{ id: 'ebook', label: tk('eBook') }, { id: 'paperback', label: tk('Paperback') }, { id: 'hardcover', label: tk('Hardcover') }, { id: 'audiobook', label: tk('Audiobook') }];
// The values are sent as they are (in English); only the labels on the chips are translated.
const NOT_SURE = tk('Not sure yet');
/** Languages for a translation enquiry; the server accepts the same codes (enquiries/service.ts). */
const LANGUAGES = [{ id: 'en', label: tk('English') }, { id: 'nl', label: tk('Dutch') }, { id: 'fr', label: tk('French') }, { id: 'de', label: tk('German') }, { id: 'es', label: tk('Spanish') }, { id: 'pt', label: tk('Portuguese') }, { id: 'other', label: tk('Another language') }];
const TRIMS = ['5 × 8 in', '5.5 × 8.5 in', '6 × 9 in', '8.5 × 11 in', NOT_SURE];
const PAPERS = [tk('White'), tk('Cream'), NOT_SURE];

const field = 'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30';
const label = 'block text-xs font-semibold text-slate-700';
const chip = 'rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 data-[state=on]:border-indigo-600 data-[state=on]:bg-indigo-600 data-[state=on]:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer';

export function StartBookDialog() {
  const { t, formatPrice, formatNumber } = useT();
  const [topic, setTopic] = useState<Topic | null>(() => (typeof window === 'undefined' ? null : topicFromHash(window.location.hash)));
  const [form, setForm] = useState({ name: '', email: '', title: '', trimSize: '', paper: '', pages: '', message: '', website: '' });
  const [formats, setFormats] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [voice, setVoice] = useState<string>('af_heart');
  const [tier, setTier] = useState<'standard' | 'complete'>('standard');
  const [bundle, setBundle] = useState<'nl-launch' | null>(null);
  const [publishConsent, setPublishConsent] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const id = useId();

  useEffect(() => {
    const onHash = () => { const t = topicFromHash(window.location.hash); if (t) { setTopic(t); setState('idle'); setError(''); } };
    const onPrefill = (e: Event) => {
      const { topic: t, prefill } = (e as CustomEvent<{ topic: Topic; prefill: EnquiryPrefill }>).detail;
      setForm((f) => ({
        ...f, title: prefill.title ?? f.title, trimSize: prefill.trimSize ?? f.trimSize, paper: prefill.paper ?? f.paper,
        pages: prefill.pages ? String(prefill.pages) : f.pages, message: prefill.message ?? f.message,
      }));
      if (prefill.voice) setVoice(prefill.voice);
      if (prefill.tier) setTier(prefill.tier);
      setBundle(prefill.bundle ?? null);
      if (prefill.formats) setFormats(prefill.formats);
      setTopic(t); setState('idle'); setError('');
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener(PREFILL_EVENT, onPrefill);
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener(PREFILL_EVENT, onPrefill); };
  }, []);

  const close = () => {
    setTopic(null);
    if (topicFromHash(window.location.hash)) window.history.replaceState(null, '', window.location.pathname + window.location.search);
  };
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const print = formats.includes('paperback') || formats.includes('hardcover') || topic === 'print' || topic === 'premium';
  const copyright = topic === 'copyright';
  const translation = topic === 'translation';
  const audiobook = topic === 'audiobook';
  const review = topic === 'review';
  const bookTopic = topic !== 'question' && topic !== 'help' && !copyright && !review;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setState('sending');
    try {
      const res = await fetch('/api/book-enquiries', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...form, topic, formats: translation ? [] : formats, languages: translation ? languages : [], ...(audiobook ? { voice, tier, characterVoices: tier === 'complete', ...(bundle ? { bundle } : {}) } : {}), ...(review ? { consent: publishConsent } : {}), pages: form.pages ? Number(form.pages) : null, campaign: campaign() }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || (res.status === 429 ? t('Too many messages in a minute. Please wait a moment and try again.') : t('Your message could not be sent. Please try again.')));
      setState('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Your message could not be sent. Please try again.'));
      setState('idle');
    }
  }

  const copy = async () => { try { await navigator.clipboard.writeText(OPERATOR.email); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the address is shown */ } };

  return (
    <Dialog.Root open={!!topic} onOpenChange={(o) => { if (!o) close(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-sm data-[state=open]:animate-fade-in" />
        <Dialog.Content aria-describedby={`${id}-desc`}
          className="fixed inset-x-0 bottom-0 z-[91] flex max-h-[94dvh] flex-col rounded-t-3xl bg-slate-50 shadow-2xl outline-none data-[state=open]:animate-fade-in sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[min(40rem,94vw)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 pb-4 pt-5 sm:px-6">
            <div>
              <Dialog.Title className="flex items-center gap-2 font-serif text-xl font-bold text-slate-900">
                <BookOpenCheck className="h-5 w-5 text-indigo-600" aria-hidden />{review ? t('Share your experience') : copyright ? t('Report a copyright problem') : bookTopic ? t('Tell us about your book') : t('Ask us a question')}
              </Dialog.Title>
              <Dialog.Description id={`${id}-desc`} className="mt-1 text-sm text-slate-600">
                {review ? t('A sentence or two about how BooksAtlas did for you helps other authors decide. Thank you.') : copyright ? t('Tell us which book, what it copies and why you hold the rights. We review every report, may take the book down while we check, and reply by email.') : bookTopic ? t('We reply by email with what your book needs and what it costs, before any work starts.') : t('We reply by email.')}
              </Dialog.Description>
            </div>
            <Dialog.Close aria-label={t('Close')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer"><X className="h-5 w-5" /></Dialog.Close>
          </div>

          {state === 'sent' ? (
            <div role="status" className="space-y-4 px-5 py-8 text-center sm:px-6">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-7 w-7" /></span>
              <h3 className="font-serif text-lg font-bold text-slate-900">{review ? t('Thank you for your review') : t('Thank you, we have your message')}</h3>
              <p className="text-sm text-slate-600">{rich(t('We will reply to <0>{email}</0>.', { email: form.email }), [(c) => <strong className="text-slate-900">{c}</strong>])} {review ? (publishConsent ? t('We may use it in our ads and on our website with your first name and book title. Ask us any time to remove it.') : t('We will not publish it.')) : copyright ? t('We review the report and tell you what we decide.') : t('Nothing is charged until you agree to a quote.')}</p>
              <button type="button" onClick={close} className="h-11 rounded-xl bg-slate-900 px-6 text-sm font-bold text-white hover:bg-slate-700 cursor-pointer">{t('Done')}</button>
            </div>
          ) : (
            <form onSubmit={send} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6" noValidate={false}>
              {!review && <fieldset>
                <legend className={label}>{t('What can we help with?')}</legend>
                <ToggleGroup.Root type="single" value={topic === 'help' ? 'question' : topic ?? 'start'} onValueChange={(v) => v && setTopic(v as Topic)} className="mt-2 flex flex-wrap gap-2" aria-label={t('Topic')}>
                  {TOPICS.map((x) => <ToggleGroup.Item key={x.id} value={x.id} className={chip}>{t(x.label)}</ToggleGroup.Item>)}
                </ToggleGroup.Root>
              </fieldset>}
              {review && <label className={label}>{t('Your book')}<input required value={form.title} onChange={set('title')} className={field} /></label>}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={label}>{t('Your name')}<input required autoComplete="name" value={form.name} onChange={set('name')} className={field} /></label>
                <label className={label}>{t('Email for our reply')}<input required type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set('email')} className={field} /></label>
              </div>
              {copyright && (
                <label className={label}>{t('The book on BooksAtlas')} <span className="font-normal text-slate-500">{t('(title or link)')}</span><input required value={form.title} onChange={set('title')} className={field} /></label>
              )}
              {bookTopic && (
                <>
                  <label className={label}>{t('Book title')} <span className="font-normal text-slate-500">{t('(working title is fine)')}</span><input value={form.title} onChange={set('title')} className={field} /></label>
                  {audiobook ? (
                    <>
                      <label className={label}>{t('Narrator voice')}
                        <SelectBox className={`${field} flex items-center justify-between gap-2`} value={voice} onChange={(e) => setVoice(String(e.target.value))} aria-label={t('Narrator voice')}>
                          {NARRATOR_VOICES.map((v) => <option key={v.id} value={v.id}>{`${v.name} · ${t(v.accent)}, ${t(v.gender === 'Female' ? 'female' : 'male')}`}</option>)}
                        </SelectBox>
                      </label>
                      <a href="/#audiobook-publishing" className="-mt-2 block text-xs font-semibold text-indigo-700 underline underline-offset-2">{t('Hear the voices first')}</a>
                      {bundle && (
                        <p className="flex items-start justify-between gap-3 rounded-xl bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-950 ring-1 ring-inset ring-amber-300" data-testid="enquiry-bundle">
                          {t('Dutch launch bundle: a Standard audiobook in Dutch and the print-ready package, {price} up to {words} words.', { price: formatPrice(launchBundleCents(NARRATION.baseWords) / 100), words: formatNumber(NARRATION.baseWords) })}
                          <button type="button" onClick={() => setBundle(null)} className="shrink-0 underline underline-offset-2 cursor-pointer">{t('Remove')}</button>
                        </p>
                      )}
                      {!bundle && <fieldset>
                        <legend className={label}>{t('Package')}</legend>
                        <ToggleGroup.Root type="single" value={tier} onValueChange={(v) => v && setTier(v as 'standard' | 'complete')} className="mt-2 flex flex-wrap gap-2" aria-label={t('Package')}>
                          <ToggleGroup.Item value="standard" className={chip}>{t('Standard')}</ToggleGroup.Item>
                          <ToggleGroup.Item value="complete" className={chip}>{t('Complete: character voices and MP3 files')}</ToggleGroup.Item>
                        </ToggleGroup.Root>
                      </fieldset>}
                      <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200">{t('We email you an invoice with the exact price and delivery date. Then reply with your manuscript as PDF, EPUB or Word (or tell us the book on BooksAtlas), and we prepare, narrate and publish it for you.')}</p>
                    </>
                  ) : translation ? (
                    <>
                      <fieldset>
                        <legend className={label}>{t('Translate into')}</legend>
                        <ToggleGroup.Root type="multiple" value={languages} onValueChange={setLanguages} className="mt-2 flex flex-wrap gap-2" aria-label={t('Translate into')} data-testid="enquiry-languages">
                          {LANGUAGES.map((l) => <ToggleGroup.Item key={l.id} value={l.id} className={chip}>{t(l.label)}</ToggleGroup.Item>)}
                        </ToggleGroup.Root>
                      </fieldset>
                      <label className={label}>{t('Pages, about')}<input type="number" inputMode="numeric" min={1} max={4999} value={form.pages} onChange={set('pages')} className={field} /></label>
                      <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200">{t('You need the translation rights to your book: as its author you usually have them, unless you gave them to a publisher. We reply with a quote and a timeline before any work starts.')}</p>
                    </>
                  ) : (<>
                  <fieldset>
                    <legend className={label}>{t('Formats you want')}</legend>
                    <ToggleGroup.Root type="multiple" value={formats} onValueChange={setFormats} className="mt-2 flex flex-wrap gap-2" aria-label={t('Formats')}>
                      {FORMATS.map((f) => <ToggleGroup.Item key={f.id} value={f.id} className={chip}>{t(f.label)}</ToggleGroup.Item>)}
                    </ToggleGroup.Root>
                  </fieldset>
                  {print && (
                    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
                      <fieldset>
                        <legend className={label}>{t('Trim size')}</legend>
                        <ToggleGroup.Root type="single" value={form.trimSize} onValueChange={(v) => setForm((f) => ({ ...f, trimSize: v }))} className="mt-2 flex flex-wrap gap-2" aria-label={t('Trim size')}>
                          {TRIMS.map((x) => <ToggleGroup.Item key={x} value={x} className={chip}>{x === NOT_SURE ? t(NOT_SURE) : x}</ToggleGroup.Item>)}
                        </ToggleGroup.Root>
                      </fieldset>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <fieldset>
                          <legend className={label}>{t('Paper')}</legend>
                          <ToggleGroup.Root type="single" value={form.paper} onValueChange={(v) => setForm((f) => ({ ...f, paper: v }))} className="mt-2 flex flex-wrap gap-2" aria-label={t('Paper')}>
                            {PAPERS.map((p) => <ToggleGroup.Item key={p} value={p} className={chip}>{t(p)}</ToggleGroup.Item>)}
                          </ToggleGroup.Root>
                        </fieldset>
                        <label className={label}>{t('Pages, about')}<input type="number" inputMode="numeric" min={1} max={4999} value={form.pages} onChange={set('pages')} className={field} /></label>
                      </div>
                    </div>
                  )}
                  </>)}
                </>
              )}
              <label className={label}>{review ? t('Your review (one or two sentences)') : copyright ? t('What is copied, and the original work it comes from') : bookTopic ? t('About your book') : t('Your question')}
                <textarea required minLength={10} rows={4} value={form.message} onChange={set('message')} className={field}
                  placeholder={review ? t('What did you like, and what would you tell another author?') : copyright ? t('Which pages or passages, the original title and author, and that you are the rights holder or act for them…') : bookTopic ? t('Genre, where the manuscript is now (Word, PDF, EPUB), any deadline…') : ''} />
              </label>
              {review && (
                <label className="flex items-start gap-3 rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-700 ring-1 ring-slate-200">
                  <CheckBox checked={publishConsent} onChange={(e) => setPublishConsent(e.target.checked)} className="mt-0.5" data-testid="review-consent" />
                  {t('BooksAtlas may use my review, my first name and my book title in its ads and on its website. I can ask for it to be removed at any time.')}
                </label>
              )}
              {/* Bots fill in fields people never see. */}
              <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={set('website')} name="website" className="absolute -left-[9999px] h-0 w-0 opacity-0" />
              {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-inset ring-rose-200">{error}</p>}
              <p className="text-[11px] leading-relaxed text-slate-500">{rich(review ? t('Without your permission your review is never published. With it, it stays in our ads until you ask us to remove it; this message itself is deleted after 12 months. See the <0>privacy notice</0>.') : t('We use your details only to reply to you about this enquiry and delete them after 12 months. See the <0>privacy notice</0>.'), [(c) => <a href="/privacy" className="underline underline-offset-2">{c}</a>])}</p>
              <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                  <Mail className="h-3.5 w-3.5" aria-hidden />{t('Prefer email?')} <a href={`mailto:${OPERATOR.email}`} className="font-semibold text-indigo-700 underline underline-offset-2">{OPERATOR.email}</a>
                  <button type="button" onClick={copy} aria-label={t('Copy the email address')} className="grid h-7 w-7 place-items-center rounded-full text-slate-500 hover:bg-slate-200 cursor-pointer">{copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}</button>
                </p>
                <button type="submit" disabled={state === 'sending'} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-300 disabled:opacity-60 cursor-pointer">
                  {state === 'sending' ? <><Loader2 className="h-4 w-4 animate-spin" />{t('Sending…')}</> : t('Send')}
                </button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
