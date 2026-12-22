import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import * as Tabs from '@radix-ui/react-tabs';
import { BarChart3, Check, Copy, Download, ExternalLink, Loader2, Megaphone, Share2 } from 'lucide-react';
import { SelectBox } from '../ui/select-box';
import type { useEbookApi } from './ebookApi';
import { QUOTE_THEMES, type QuoteTheme } from '../share/shareLinks';
import { drawPost, loadImage } from '../share/postPicture';
import {
  HEADLINES, PLATFORMS, POST_FORMATS, X_LIMIT, caption, headlineText, kitLink, postFileName, postUrl, xLength,
  VISIT_CHANNEL_LABEL, type BookVisits, type HeadlineId, type Platform, type PostFormatId, type SocialKitBook, type SocialKitData,
} from '../share/socialKit';
import { useT } from '../../i18n';

const btn = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer';
const toggle = 'flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold text-slate-800 ring-1 ring-slate-200 data-[state=on]:bg-indigo-50 data-[state=on]:ring-2 data-[state=on]:ring-indigo-500 cursor-pointer';

function useCopied() {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ } };
  return { copied, copy };
}

/**
 * Social media kit (TASK-0021): for the author's published books, a post picture in the size each app uses, a
 * caption for each app that can be changed, and a link per app. Shown only when the server switches it on.
 */
export function SocialKit({ api }: { api: ReturnType<typeof useEbookApi> }) {
  const { t, lang } = useT();
  const [data, setData] = useState<SocialKitData | null>(null);
  const [bookId, setBookId] = useState('');
  const [format, setFormat] = useState<PostFormatId>('square');
  const [headline, setHeadline] = useState<HeadlineId>('new');
  const [theme, setTheme] = useState<QuoteTheme>(QUOTE_THEMES[0]);
  const [platform, setPlatform] = useState<Platform>('facebook');
  const [texts, setTexts] = useState<Partial<Record<Platform, string>>>({});
  const [cover, setCover] = useState<HTMLImageElement | null>(null);
  const [preview, setPreview] = useState('');
  const [canShareImage, setCanShareImage] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const { copied, copy } = useCopied();

  useEffect(() => { api.socialKit().then((d) => { setData(d); setBookId(d.books[0]?.id ?? ''); }).catch(() => setData(null)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const book = data?.books.find((b) => b.id === bookId) ?? data?.books[0];
  useEffect(() => { let live = true; setCover(null); void loadImage(book?.coverImage ?? '').then((img) => { if (live) setCover(img); }); return () => { live = false; }; }, [book?.coverImage]);
  // New captions when the book, the headline or the language change; the author's own changes go with them.
  useEffect(() => { setTexts({}); }, [book?.id, headline, lang]);
  const cta = headline === 'audio' ? t('Listen to a free sample') : t('Read the free preview');
  useEffect(() => {
    if (!book) return;
    const c = canvas.current ?? document.createElement('canvas');
    canvas.current = c;
    drawPost(c, format, book, cover, theme, headlineText(headline), cta);
    try { setPreview(c.toDataURL('image/png')); } catch { setPreview(''); }
  }, [book, cover, format, theme, headline, cta]);
  useEffect(() => {
    try { setCanShareImage(typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' })] })); } catch { setCanShareImage(false); }
  }, []);
  const text = useMemo(() => (book ? texts[platform] ?? caption(book, platform, headline) : ''), [book, texts, platform, headline]);

  if (!data?.enabled || !book) return null;
  const p = PLATFORMS.find((x) => x.id === platform)!;
  const link = kitLink(book.id, platform);
  const open = postUrl(platform, text, link);
  const blob = () => new Promise<Blob | null>((res) => (canvas.current ? canvas.current.toBlob(res, 'image/png') : res(null)));
  const fileName = postFileName(book, format);
  const download = async () => { const b = await blob(); if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fileName; a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const shareImage = async () => { const b = await blob(); if (!b) return; try { await navigator.share({ files: [new File([b], fileName, { type: 'image/png' })], text }); } catch { /* cancelled */ } };
  const fmt = POST_FORMATS.find((f) => f.id === format)!;
  const tooLong = platform === 'x' && xLength(text) > X_LIMIT;

  return (
    <section aria-labelledby="social-kit-title" className="space-y-4 rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-indigo-50/60 p-5 shadow-sm sm:p-6" data-testid="social-kit">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="social-kit-title" className="flex items-center gap-2 font-serif text-xl font-bold text-slate-900"><Megaphone className="h-5 w-5 text-indigo-600" aria-hidden />{t('Social media kit')}</h2>
        {data.reason === 'admin' && data.mode !== 'on' && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900" data-testid="social-kit-test">{t('Test: only administrators see this')}</span>}
      </div>
      <p className="text-sm text-slate-600">{t('A picture and a caption for each app, ready to post. Every link opens your book’s page with its free preview.')}</p>
      {data.books.length > 1 && (
        <SelectBox value={book.id} onChange={(e) => setBookId(e.target.value)} aria-label={t('Book')} className="w-full max-w-sm rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
          {data.books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
        </SelectBox>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <div className="space-y-3">
          {preview ? <img src={preview} alt={t('Post picture for “{title}”', { title: book.title })} className="w-full rounded-2xl ring-1 ring-slate-200" data-testid="social-kit-preview" />
            : <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />{t('Loading…')}</p>}
          <p className="text-[11px] text-slate-500">{t('{w} × {h} pixels, for {where}.', { w: fmt.w, h: fmt.h, where: t(fmt.hint) })}</p>
          <div className="grid grid-cols-2 gap-2">
            {canShareImage && <button type="button" onClick={() => void shareImage()} data-testid="social-kit-share" className={`${btn} col-span-2 bg-indigo-600 text-white hover:bg-indigo-500`}><Share2 className="h-4 w-4" aria-hidden />{t('Share the picture')}</button>}
            <button type="button" onClick={() => void download()} data-testid="social-kit-download" className={`${btn} col-span-2 bg-slate-900 text-white hover:bg-slate-800`}><Download className="h-4 w-4" aria-hidden />{t('Download the picture')}</button>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <fieldset className="space-y-1.5"><legend className="text-xs font-bold text-slate-700">{t('Size')}</legend>
            <ToggleGroup.Root type="single" value={format} onValueChange={(v) => v && setFormat(v as PostFormatId)} aria-label={t('Size')} className="flex gap-2">
              {POST_FORMATS.map((f) => <ToggleGroup.Item key={f.id} value={f.id} className={toggle}>{t(f.label)}</ToggleGroup.Item>)}
            </ToggleGroup.Root>
          </fieldset>
          <fieldset className="space-y-1.5"><legend className="text-xs font-bold text-slate-700">{t('Headline')}</legend>
            <ToggleGroup.Root type="single" value={headline} onValueChange={(v) => v && setHeadline(v as HeadlineId)} aria-label={t('Headline')} className="flex flex-wrap gap-2">
              {HEADLINES.map((h) => <ToggleGroup.Item key={h.id} value={h.id} className={toggle}>{t(h.label)}</ToggleGroup.Item>)}
            </ToggleGroup.Root>
          </fieldset>
          <fieldset className="space-y-1.5"><legend className="text-xs font-bold text-slate-700">{t('Card colours')}</legend>
            <ToggleGroup.Root type="single" value={theme.id} onValueChange={(v) => { const found = QUOTE_THEMES.find((x) => x.id === v); if (found) setTheme(found); }} aria-label={t('Card colours')} className="flex gap-2">
              {QUOTE_THEMES.map((q) => (
                <ToggleGroup.Item key={q.id} value={q.id} className={toggle}><span className="h-4 w-4 rounded-full ring-1 ring-slate-300" style={{ background: q.bg }} aria-hidden />{t(q.label)}</ToggleGroup.Item>
              ))}
            </ToggleGroup.Root>
          </fieldset>
          <Tabs.Root value={platform} onValueChange={(v) => { setPlatform(v as Platform); setFormat(PLATFORMS.find((x) => x.id === v)!.format); }}>
            <Tabs.List aria-label={t('App')} className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
              {PLATFORMS.map((x) => <Tabs.Trigger key={x.id} value={x.id} className="min-h-9 rounded-lg px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 data-[state=active]:bg-indigo-600 data-[state=active]:text-white cursor-pointer">{x.label}</Tabs.Trigger>)}
            </Tabs.List>
            {PLATFORMS.map((x) => (
              <Tabs.Content key={x.id} value={x.id} className="mt-3 space-y-2 outline-none">
                <label className="block text-xs font-bold text-slate-700">{t('Caption for {app}', { app: x.label })}
                  <textarea value={text} onChange={(e) => setTexts((m) => ({ ...m, [platform]: e.target.value.slice(0, 2200) }))} rows={7} data-testid="social-kit-caption"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm font-normal text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500" />
                </label>
                {platform === 'x' && <p className={`text-[11px] tabular-nums ${tooLong ? 'font-bold text-rose-700' : 'text-slate-500'}`}>{t('{n} of {max} characters (X counts a link as 23).', { n: xLength(text), max: X_LIMIT })}</p>}
                {!p.links && <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-950">{t('{app} does not open links in posts. Download the picture, post it in the app and paste the caption. Put your book’s link in your bio:', { app: p.label })} <span className="break-all font-semibold">{link}</span></p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void copy(text)} data-testid="social-kit-copy" className={`${btn} bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50`}>{copied ? <><Check className="h-4 w-4 text-emerald-600" aria-hidden />{t('Copied')}</> : <><Copy className="h-4 w-4" aria-hidden />{t('Copy the caption')}</>}</button>
                  {!p.links && <button type="button" onClick={() => void copy(link)} className={`${btn} bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50`}><Copy className="h-4 w-4" aria-hidden />{t('Copy the link')}</button>}
                  {open && <a href={open} target="_blank" rel="noopener noreferrer" data-testid="social-kit-open" className={`${btn} bg-indigo-600 text-white hover:bg-indigo-500`}><ExternalLink className="h-4 w-4" aria-hidden />{t('Open {app}', { app: p.label })}</a>}
                </div>
                {(platform === 'facebook' || platform === 'linkedin') && <p className="text-[11px] text-slate-500">{t('{app} shows your book’s cover and title with the link. Paste the caption above it, or post the picture instead.', { app: p.label })}</p>}
              </Tabs.Content>
            ))}
          </Tabs.Root>
        </div>
      </div>
      <Visits visits={data.visits === undefined || data.visits === null ? null : data.visits[book.id] ?? null} counting={!!data.visits} />
    </section>
  );
}

/**
 * Visits from shared links to one book over the last 30 days: the total, then one thin bar per app with its number
 * (one colour; the app's name says which bar is which). Counts only, never who.
 */
function Visits({ visits, counting }: { visits: BookVisits | null; counting: boolean }) {
  const { t, tn } = useT();
  const max = Math.max(1, ...(visits?.channels.map((c) => c.visits) ?? [0]));
  return (
    <figure className="rounded-2xl bg-white p-4 ring-1 ring-slate-200" data-testid="social-kit-visits">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-900"><BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden />{t('Visits from shared links, last 30 days')}</span>
        {counting && visits && <span className="text-2xl font-extrabold tabular-nums text-slate-900" data-testid="social-kit-visits-total">{visits.total}</span>}
      </figcaption>
      {!counting ? <p className="mt-2 text-xs text-slate-600">{t('Visit counts are not switched on yet.')}</p>
        : !visits || !visits.total ? <p className="mt-2 text-xs text-slate-600">{t('No visits yet. Post a picture with its caption, and each visit from it shows here by app.')}</p>
          : (
            <ul className="mt-3 space-y-1.5">
              {visits.channels.map((c) => (
                <li key={c.channel} className="grid grid-cols-[minmax(0,8.5rem)_1fr_3rem] items-center gap-2 text-xs" title={tn(c.visits, '{n} visit', '{n} visits')}>
                  <span className="truncate text-slate-700">{t(VISIT_CHANNEL_LABEL[c.channel])}</span>
                  <span className="h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden><span className="block h-full rounded-r-[4px] bg-indigo-600" style={{ width: `${Math.max(2, (c.visits / max) * 100)}%` }} /></span>
                  <span className="text-right font-bold tabular-nums text-slate-900">{c.visits}</span>
                </li>
              ))}
            </ul>
          )}
      <p className="mt-3 text-[11px] text-slate-500">{t('Counted when someone opens your book from a shared link. Only numbers are kept, never who visited.')}</p>
    </figure>
  );
}
