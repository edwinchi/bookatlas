import React, { useState } from 'react';
import { BookMarked, ExternalLink, Loader2, Search, Sparkles } from 'lucide-react';
import { useEbookApi, type RecommendationEdition, type RecommendationLookup } from './ebookApi';
import { SelectBox } from '../ui/select-box';
import { useT } from '../../i18n';

const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500';
const label = 'block text-xs font-semibold text-slate-700';

/** ISBN-13 (978…) to the ISBN-10 Amazon book pages use. */
function isbn10(isbn13: string | undefined) {
  const d = (isbn13 ?? '').replace(/\D/g, '');
  if (d.length !== 13 || !d.startsWith('978')) return null;
  const core = d.slice(3, 12);
  const check = (11 - ([...core].reduce((s, c, i) => s + Number(c) * (10 - i), 0) % 11)) % 11;
  return core + (check === 10 ? 'X' : String(check));
}

type Form = {
  title: string; subtitle: string; author: string; description: string; category: string; coverImage: string; language: string;
  pageCount: string; year: string; publisher: string; isbn: string; edition: string; amazon: string; lulu: string; ebook: string; ebookSource: string;
};
const EMPTY: Form = { title: '', subtitle: '', author: '', description: '', category: '', coverImage: '', language: 'English', pageCount: '', year: '', publisher: '', isbn: '', edition: '', amazon: '', lulu: '', ebook: '', ebookSource: '' };

/**
 * Recommended books (owner request 2026-12-04): the administrator gives a title; BooksAtlas finds the book, its
 * editions and covers and a free online copy, proposes Amazon and Lulu links and a category, and the administrator
 * checks everything before the book is added to the store. Its page then shows where to get it.
 */
export function RecommendBooks({ api, categories }: { api: ReturnType<typeof useEbookApi>; categories: string[] }) {
  const { t } = useT();
  const [query, setQuery] = useState({ title: '', author: '' });
  const [found, setFound] = useState<RecommendationLookup | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState<'find' | 'add' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string; id?: string } | null>(null);
  const set = (k: keyof Form, v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.title.trim()) return;
    setBusy('find'); setMessage(null); setFound(null); setForm(null);
    try {
      const result = await api.lookupRecommendation(query.title.trim(), query.author.trim());
      setFound(result);
      const c = result.candidates[0];
      // Start from the title as the administrator typed it and the best match; everything can be changed.
      setForm({
        ...EMPTY, title: query.title.trim(), author: query.author.trim() || c?.author || '', description: c?.description ?? '',
        category: c?.category && categories.includes(c.category) ? c.category : '', lulu: '',
        ebook: result.ebooks[0]?.url ?? '', ebookSource: result.ebooks[0]?.source ?? '',
      });
      if (c?.editions[0]) chooseEdition(c.editions[0], result);
      if (!result.candidates.length) setMessage({ ok: false, text: t('No book was found. Check the title, or fill in the details yourself.') });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : t('The search failed. Please retry.') });
    } finally { setBusy(null); }
  };

  const chooseEdition = (ed: RecommendationEdition, result = found) => {
    const ten = ed.isbn10 ?? isbn10(ed.isbn13);
    setForm((f) => f && ({
      ...f, coverImage: ed.cover ?? f.coverImage, pageCount: ed.pages ? String(ed.pages) : f.pageCount, year: ed.year ?? f.year,
      publisher: ed.publisher ?? f.publisher, isbn: ed.isbn13 ?? ed.isbn10 ?? f.isbn,
      edition: [ed.publisher, ed.year].filter(Boolean).join(', '),
      amazon: ten ? `https://www.amazon.com/dp/${ten}` : result?.links.amazonSearch ?? f.amazon,
    }));
  };

  const add = async () => {
    if (!form) return;
    setBusy('add'); setMessage(null);
    try {
      const { book } = await api.addRecommendation({ ...form, pageCount: Number(form.pageCount) || undefined });
      setMessage({ ok: true, text: t('{title} is now in the store.', { title: book.title }), id: book.id });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : t('The book could not be added. Please retry.') });
    } finally { setBusy(null); }
  };

  return (
    <section aria-labelledby="recommend-books" className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
      <div>
        <h2 id="recommend-books" className="flex items-center gap-2 font-serif text-lg font-bold text-slate-900"><BookMarked className="h-5 w-5 text-emerald-700" aria-hidden />{t('Recommend a book')}</h2>
        <p className="mt-1 text-xs text-slate-600">{t('Give a title. BooksAtlas finds the book, its editions and covers and a free online copy, and suggests Amazon and Lulu links. Check everything, then add it: its page shows where to get it.')}</p>
      </div>

      <form onSubmit={find} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <label className={label}>{t('Title')}<input className={field} value={query.title} onChange={(e) => setQuery((q) => ({ ...q, title: e.target.value }))} placeholder="The Book of Coming Forth by Day" /></label>
        <label className={label}>{t('Author (optional)')}<input className={field} value={query.author} onChange={(e) => setQuery((q) => ({ ...q, author: e.target.value }))} /></label>
        <button type="submit" disabled={!!busy || !query.title.trim()} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-60 cursor-pointer">
          {busy === 'find' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Search className="h-4 w-4" aria-hidden />}{t('Find the book')}
        </button>
      </form>

      {found && found.candidates.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('Editions found: choose one')}</p>
          {found.candidates.slice(0, 3).map((c) => (
            <div key={c.work} className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-sm font-semibold text-slate-900">{c.title}{c.subtitle ? `: ${c.subtitle}` : ''} <span className="font-normal text-slate-500">· {c.author}{c.firstYear ? ` · ${c.firstYear}` : ''}</span></p>
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {c.editions.map((ed) => (
                  <button key={`${ed.isbn13 ?? ed.isbn10}-${ed.cover}`} type="button" onClick={() => { chooseEdition(ed); if (!form?.description && c.description) set('description', c.description); }}
                    aria-pressed={form?.coverImage === ed.cover}
                    className="w-24 shrink-0 rounded-lg border border-slate-200 p-1 text-left text-[10px] text-slate-600 hover:border-emerald-500 aria-pressed:border-emerald-600 aria-pressed:ring-2 aria-pressed:ring-emerald-200 cursor-pointer">
                    {ed.cover && <img src={ed.cover.replace('-L.jpg', '-M.jpg')} alt="" className="h-32 w-full rounded object-cover" loading="lazy" />}
                    <span className="mt-1 block truncate font-semibold text-slate-800">{ed.publisher ?? t('Unknown publisher')}</span>
                    <span className="block">{[ed.year, ed.pages && t('{n} pages', { n: ed.pages })].filter(Boolean).join(' · ')}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {form && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500"><Sparkles className="h-3.5 w-3.5 text-emerald-600" aria-hidden />{t('Check the details')}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={label}>{t('Title')}<input className={field} value={form.title} onChange={(e) => set('title', e.target.value)} /></label>
            <label className={label}>{t('Subtitle (optional)')}<input className={field} value={form.subtitle} onChange={(e) => set('subtitle', e.target.value)} /></label>
            <label className={label}>{t('Author')}<input className={field} value={form.author} onChange={(e) => set('author', e.target.value)} /></label>
            <label className={label}>{t('Category')}
              <SelectBox className={field} value={form.category} onChange={(e) => set('category', e.target.value)}>
                <option value="">{t('Choose a category')}</option>
                {categories.map((c) => <option key={c} value={c}>{t(c)}</option>)}
              </SelectBox>
            </label>
          </div>
          <label className={label}>{t('Short description')} <span className="font-normal text-slate-500">{t('(in your own words: what the book is and why readers will value it)')}</span>
            <textarea className={`${field} min-h-28`} value={form.description} onChange={(e) => set('description', e.target.value)} />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[6rem_1fr]">
            {form.coverImage ? <img src={form.coverImage} alt={t('Cover')} className="h-36 w-24 rounded-md border border-slate-200 object-cover" /> : <div className="grid h-36 w-24 place-items-center rounded-md border border-dashed border-slate-300 text-[10px] text-slate-500">{t('No cover')}</div>}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className={`${label} sm:col-span-2`}>{t('Cover image address')}<input className={field} value={form.coverImage} onChange={(e) => set('coverImage', e.target.value)} /></label>
              <label className={label}>{t('Edition')}<input className={field} value={form.edition} onChange={(e) => set('edition', e.target.value)} /></label>
              <label className={label}>ISBN<input className={field} value={form.isbn} onChange={(e) => set('isbn', e.target.value)} /></label>
              <label className={label}>{t('Pages')}<input className={field} inputMode="numeric" value={form.pageCount} onChange={(e) => set('pageCount', e.target.value)} /></label>
              <label className={label}>{t('Language')}<input className={field} value={form.language} onChange={(e) => set('language', e.target.value)} /></label>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={label}>{t('Amazon link')}<input className={field} value={form.amazon} onChange={(e) => set('amazon', e.target.value)} /></label>
            <label className={label}>{t('Lulu link (optional)')}<input className={field} value={form.lulu} onChange={(e) => set('lulu', e.target.value)} />
              {found && <a href={found.links.luluSearch} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline">{t('Search on Lulu')}<ExternalLink className="h-3 w-3" aria-hidden /></a>}
            </label>
            <label className={label}>{t('Online eBook link (optional)')}<input className={field} value={form.ebook} onChange={(e) => set('ebook', e.target.value)} />
              {found && found.ebooks.length > 1 && (
                <SelectBox className={field} value={form.ebook} onChange={(e) => { const eb = found.ebooks.find((x) => x.url === e.target.value); set('ebook', e.target.value); set('ebookSource', eb?.source ?? ''); }}>
                  {found.ebooks.map((eb) => <option key={eb.url} value={eb.url}>{`${eb.title} · ${eb.author}`}</option>)}
                </SelectBox>
              )}
            </label>
            <label className={label}>{t('Online eBook source')}<input className={field} value={form.ebookSource} onChange={(e) => set('ebookSource', e.target.value)} placeholder="Project Gutenberg" /></label>
          </div>
          <p className="text-[11px] text-slate-500">{t('Open each link once to check it shows this edition. Covers come from Open Library; links open in a new tab for readers.')}</p>
          <button type="button" onClick={() => void add()} disabled={!!busy} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer">
            {busy === 'add' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{t('Add to the store')}
          </button>
        </div>
      )}

      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-sm ${message.ok ? 'text-emerald-800' : 'text-rose-700'}`}>
          {message.text}{' '}
          {message.id && <a href={`${import.meta.env.BASE_URL}books/${encodeURIComponent(message.id)}`} className="font-semibold text-indigo-700 underline">{t('Open the book page')}</a>}
        </p>
      )}
    </section>
  );
}
