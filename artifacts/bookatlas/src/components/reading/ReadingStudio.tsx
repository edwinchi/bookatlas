import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import * as Switch from '@radix-ui/react-switch';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import {
  Accessibility, BookOpen, BookOpenCheck, Brain, ClipboardPaste, FileText, FileUp, Gauge, GraduationCap, Headphones, Languages,
  Layers, Library, Loader2, Lock, Pause, Play, Search, Square, Trash2, Type, Users, X, Zap, ListChecks, Sparkles, School,
} from 'lucide-react';
import { useCatalogSearch, fetchFullBook } from '../../hooks/useCatalog';
import { useAccount, useAccountList } from '../../auth/AuthContext';
import { coverProps } from '../../utils/coverImage';
import type { Book, UserLibraryItem } from '../../types';
import { FastReadPlayer, SpeedCheck, passageFrom, useSpeedTests } from '../reader/FastReadPanel';
import { BoldStarts, loadReaderFont } from '../reader/readingAids';
import { capWords, paragraphsFromText, readOwnFile } from './ownText';
import { BOOK_TOOLS, addText, deleteText, listTexts, putText, studioBookHref, type MyText, type StudioToolId } from './studio';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const FREE_CLASSICS = 'Free Classics';

const TOOL_ICON: Record<StudioToolId, React.ComponentType<{ className?: string }>> = {
  read: BookOpen, listen: Headphones, 'fast-read': Zap, speed: Gauge, ask: Brain, summary: FileText, quiz: ListChecks, flashcards: Layers,
  aids: Accessibility, text: Type, 'read-translated': Languages, concepts: Sparkles, map: Sparkles, checkpoint: BookOpenCheck, explain: Brain, define: Type, translate: Languages,
};
const GROUPS = [
  { id: 'read', label: tk('Read') },
  { id: 'understand', label: tk('Understand') },
  { id: 'support', label: tk('Support') },
] as const;

type Picked = { kind: 'book'; book: Book; progress?: number } | { kind: 'text'; text: MyText };

const tabCls = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-bold text-slate-600 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer';
const chipCls = 'min-h-9 rounded-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 data-[state=on]:border-indigo-600 data-[state=on]:bg-indigo-600 data-[state=on]:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer';

// ---------------------------------------------------------------- choosing a text

function BookTile({ book, progress, active, onPick }: { book: Book; progress?: number; active: boolean; onPick: () => void }) {
  const { t } = useT();
  return (
    <li>
      <button type="button" onClick={onPick} aria-pressed={active} data-testid="studio-book"
        className={`group flex w-full items-center gap-3 rounded-2xl p-2 text-left ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer ${active ? 'bg-indigo-50 ring-indigo-500' : 'bg-white ring-slate-200 hover:ring-indigo-300'}`}>
        {book.coverImage
          ? <img {...coverProps(book.coverImage, 120)} alt="" loading="lazy" className="aspect-[2/3] w-11 shrink-0 rounded-md object-cover shadow" />
          : <span className="grid aspect-[2/3] w-11 shrink-0 place-items-center rounded-md bg-slate-200"><BookOpen className="h-4 w-4 text-slate-500" aria-hidden /></span>}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-slate-900">{book.title}</span>
          <span className="block truncate text-xs text-slate-500">{book.author}</span>
          {progress !== undefined && (
            <span className="mt-1.5 flex items-center gap-2">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full bg-indigo-600" style={{ width: `${Math.min(100, Math.max(2, progress))}%` }} /></span>
              <span className="text-[10px] font-semibold tabular-nums text-slate-500">{t('{n}%', { n: Math.round(progress) })}</span>
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

function CatalogList({ classics, picked, onPick }: { classics?: boolean; picked: string | null; onPick: (b: Book) => void }) {
  const { t } = useT();
  const [q, setQ] = useState('');
  const query = useMemo(() => ({ q: q.trim() || undefined, limit: 12, ...(classics ? { genre: FREE_CLASSICS } : {}) }), [q, classics]);
  const res = useCatalogSearch(query);
  const books = res.books.filter((b) => b.hasReaderContent !== false && !b.id.startsWith('rec-'));
  return (
    <div className="space-y-3">
      <label className="relative block">
        <span className="sr-only">{classics ? t('Search the free classics') : t('Search every book')}</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={classics ? t('Search the free classics') : t('Title, author or subject')} data-testid="studio-search"
          className="block min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
      </label>
      {res.error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{res.error}</p>}
      {res.loading && !books.length ? <p className="flex items-center gap-2 p-3 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t('Loading books…')}</p>
        : !books.length ? <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{t('No books found.')}</p>
        : <ul className="grid gap-2 sm:grid-cols-2">{books.map((b) => <BookTile key={b.id} book={b} active={picked === b.id} onPick={() => onPick(b)} />)}</ul>}
      {!classics && <p className="text-xs text-slate-500">{t('Every book has a free preview. Books you bought open in full.')}</p>}
    </div>
  );
}

function MyBooks({ picked, onPick }: { picked: string | null; onPick: (b: Book, progress: number) => void }) {
  const { t } = useT();
  const { account } = useAccount();
  const [library] = useAccountList<UserLibraryItem>('library');
  const items = useMemo(() => [...library].sort((a, b) => b.lastReadTimestamp - a.lastReadTimestamp).slice(0, 12), [library]);
  if (!account) {
    return (
      <div className="rounded-2xl bg-slate-50 p-5 text-sm text-slate-600 ring-1 ring-slate-200">
        <p>{t('Sign in to see the books you are reading, with your progress in each.')}</p>
        <a href={`${BASE}/sign-in?redirect_url=${encodeURIComponent(`${BASE}/reading-intelligence#studio`)}`} className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white hover:bg-indigo-500">{t('Sign in')}</a>
      </div>
    );
  }
  if (!items.length) return <p className="rounded-2xl bg-slate-50 p-5 text-sm text-slate-600 ring-1 ring-slate-200">{t('Books you open in the reader appear here with your progress. Choose one from All books or Free classics to start.')}</p>;
  return <ul className="grid gap-2 sm:grid-cols-2">{items.map((i) => <BookTile key={i.book.id} book={i.book} progress={i.progressPercent} active={picked === i.book.id} onPick={() => onPick(i.book, i.progressPercent)} />)}</ul>;
}

function MyTexts({ texts, picked, onPick, onAdded, onDelete }: { texts: MyText[]; picked: string | null; onPick: (t: MyText) => void; onAdded: (t: MyText) => void; onDelete: (id: string) => void }) {
  const { t, formatNumber } = useT();
  const [paste, setPaste] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const save = async (doc: { title: string; paragraphs: string[]; cut: boolean }) => {
    const now = new Date().toISOString();
    const text: MyText = { id: `t-${now.replace(/\D/g, '')}-${Math.random().toString(36).slice(2, 7)}`, title: doc.title, paragraphs: doc.paragraphs, cut: doc.cut, words: doc.paragraphs.reduce((n, p) => n + (p.match(/\S+/g)?.length ?? 0), 0), addedAt: now, openedAt: now };
    try { await addText(text); onAdded(text); setPaste(''); setTitle(''); } catch { setError(t('This browser could not save the text. Private windows sometimes block saving.')); }
  };
  const open = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setError('');
    try { await save(await readOwnFile(file)); } catch (e) { setError(e instanceof Error ? e.message : t('This file could not be read.')); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };
  const usePaste = () => {
    const paras = paragraphsFromText(paste);
    if (!paras.length) { setError(t('Paste some text first.')); return; }
    setError('');
    void save({ title: title.trim() || t('Pasted text'), ...capWords(paras) });
  };
  return (
    <div className="space-y-4">
      {texts.length > 0 && (
        <ul className="space-y-2" aria-label={t('My texts')}>
          {texts.map((x) => (
            <li key={x.id} className={`flex items-center gap-2 rounded-2xl p-2 pr-1 ring-1 ${picked === x.id ? 'bg-indigo-50 ring-indigo-500' : 'bg-white ring-slate-200'}`}>
              <button type="button" onClick={() => onPick(x)} aria-pressed={picked === x.id} data-testid="studio-text" className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-xl">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800"><FileText className="h-5 w-5" aria-hidden /></span>
                <span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-900">{x.title}</span><span className="block text-xs text-slate-500">{t('{n} words', { n: formatNumber(x.words) })}</span></span>
              </button>
              <button type="button" onClick={() => onDelete(x.id)} aria-label={t('Remove {title}', { title: x.title })} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"><Trash2 className="h-4 w-4" aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
        <p className="flex items-center gap-2 text-sm font-bold text-slate-900"><ClipboardPaste className="h-4 w-4 text-indigo-600" aria-hidden />{t('Add a text')}</p>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Title (optional)')} className="block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
        <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={4} placeholder={t('An article, a report, your notes, a chapter you are writing…')} data-testid="studio-paste"
          className="block w-full resize-y rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={usePaste} data-testid="studio-paste-save" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white hover:bg-indigo-500 cursor-pointer">{t('Save and open')}</button>
          <input ref={fileRef} type="file" accept=".epub,.docx,.pdf,.html,.htm,.xhtml,.txt,.md,text/plain" className="sr-only" id="studio-file" onChange={(e) => void open(e.target.files?.[0])} />
          <label htmlFor="studio-file" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer focus-within:ring-2 focus-within:ring-indigo-500">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileUp className="h-4 w-4" aria-hidden />}{busy ? t('Reading the file…') : t('Open a file')}
          </label>
        </div>
        <p className="text-xs text-slate-500">{t('EPUB, Word (.docx), PDF, a saved web page (.html), or a text or Markdown file, up to 40 MB.')}</p>
        <p className="flex items-center gap-1.5 text-xs text-slate-500"><Lock className="h-3.5 w-3.5" aria-hidden />{t('Your texts are kept on this device only, never uploaded.')}</p>
        {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- working on a book

function BookWorkspace({ book, progress }: { book: Book; progress?: number }) {
  const { t, lang } = useT();
  const [speed, setSpeed] = useState(false);
  const [sample, setSample] = useState<string[] | null>(null);
  const tests = useSpeedTests();
  useEffect(() => { setSpeed(false); setSample(null); }, [book.id]);
  useEffect(() => {
    if (!speed || sample) return;
    void fetchFullBook(book.id).then((full) => setSample((full?.sampleChapters ?? []).flatMap((c) => c.content).filter((p) => p.trim().length > 40))).catch(() => setSample([]));
  }, [speed, sample, book.id]);

  return (
    <div className="space-y-5" data-testid="studio-book-tools">
      <div className="flex items-start gap-4">
        {book.coverImage && <img {...coverProps(book.coverImage, 200)} alt="" className="aspect-[2/3] w-20 shrink-0 rounded-lg object-cover shadow-lg" />}
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-600">{t('Now reading')}</p>
          <h3 className="mt-1 font-serif text-2xl font-bold leading-tight text-slate-900">{book.title}</h3>
          <p className="text-sm text-slate-600">{book.author}</p>
          {progress !== undefined && <p className="mt-1 text-xs font-semibold text-slate-500">{t('{n}% read', { n: Math.round(progress) })}</p>}
        </div>
      </div>

      {GROUPS.map((g) => (
        <section key={g.id} aria-label={t(g.label)}>
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{t(g.label)}</h4>
          <ul className="grid gap-2 sm:grid-cols-2">
            {BOOK_TOOLS.filter((x) => x.group === g.id).map((tool) => {
              const Icon = TOOL_ICON[tool.id];
              const inner = (
                <>
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tool.id === 'read' ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-700'}`}><Icon className="h-5 w-5" aria-hidden /></span>
                  <span className="min-w-0"><span className="block text-sm font-bold text-slate-900">{t(tool.label)}</span><span className="block text-xs leading-snug text-slate-500">{t(tool.body)}</span></span>
                </>
              );
              const cls = 'flex h-full items-center gap-3 rounded-2xl bg-white p-3 text-left ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:ring-indigo-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
              return (
                <li key={tool.id}>
                  {tool.where === 'page'
                    ? <button type="button" onClick={() => setSpeed((v) => !v)} aria-expanded={speed} data-testid={`studio-tool-${tool.id}`} className={`${cls} w-full cursor-pointer ${speed ? 'ring-2 ring-indigo-500' : ''}`}>{inner}</button>
                    : <a href={studioBookHref(book.id, tool.id, lang, BASE)} data-testid={`studio-tool-${tool.id}`} className={cls}>{inner}</a>}
                </li>
              );
            })}
          </ul>
          {g.id === 'read' && speed && (
            <div className="mt-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200" data-testid="studio-speed">
              {sample === null ? <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t('Loading the opening pages…')}</p>
                : sample.length ? <SpeedCheck text={passageFrom(sample, 0)} source="book" onResult={tests.add} />
                : <p className="text-sm text-slate-600">{t('This book has no preview text to test on. Try another book or one of your own texts.')}</p>}
            </div>
          )}
        </section>
      ))}

      <section aria-label={t('Read together')} className="rounded-2xl bg-slate-950 p-4 text-slate-200">
        <h4 className="text-xs font-bold uppercase tracking-wide text-amber-300">{t('Read together')}</h4>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <a href="#family" className="flex items-center gap-2 rounded-xl bg-white/5 p-3 text-sm font-semibold ring-1 ring-white/10 hover:bg-white/10"><Users className="h-4 w-4 text-amber-400" aria-hidden />{t('Family reading: who is reading?')}</a>
          <a href="#schools" className="flex items-center gap-2 rounded-xl bg-white/5 p-3 text-sm font-semibold ring-1 ring-white/10 hover:bg-white/10"><School className="h-4 w-4 text-amber-400" aria-hidden />{t('Add it to a class or team reading list')}</a>
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- working on your own text

type Size = 'm' | 'l' | 'xl';
type Font = 'book' | 'clear' | 'dyslexia';
const SIZE: Record<Size, string> = { m: 'text-[17px]', l: 'text-[20px]', xl: 'text-[24px]' };
const FONT: Record<Font, string> = { book: 'font-serif-book', clear: 'font-reader-clear', dyslexia: 'font-reader-dyslexia' };

/** Reads the text aloud with the device voice, one paragraph at a time, the current one highlighted. */
function useReadAloud(paragraphs: string[], lang: string) {
  const [at, setAt] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [rate, setRate] = useState(1);
  const run = useRef(0);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const stop = () => { run.current++; if (supported) window.speechSynthesis.cancel(); setAt(null); setPaused(false); };
  const speakFrom = (i: number) => {
    if (!supported || i >= paragraphs.length) { stop(); return; }
    const id = ++run.current;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(paragraphs[i]!);
    u.rate = rate;
    u.lang = lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-GB';
    u.onend = () => { if (run.current === id) speakFrom(i + 1); };
    setAt(i); setPaused(false);
    window.speechSynthesis.speak(u);
  };
  useEffect(() => () => { run.current++; if (supported) window.speechSynthesis.cancel(); }, [paragraphs]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    supported, at, paused, rate, setRate,
    play: () => { if (paused) { window.speechSynthesis.resume(); setPaused(false); } else speakFrom(at ?? 0); },
    pause: () => { window.speechSynthesis.pause(); setPaused(true); },
    stop, speakFrom,
  };
}

function TextWorkspace({ text }: { text: MyText }) {
  const { t, lang, formatNumber } = useT();
  const [bold, setBold] = useState(false);
  const [size, setSize] = useState<Size>('m');
  const [font, setFont] = useState<Font>('book');
  const [spacing, setSpacing] = useState(false);
  const speed = useSpeedTests();
  const shown = text.paragraphs.slice(0, 400);
  const voice = useReadAloud(shown, lang);
  useEffect(() => { if (font !== 'book') loadReaderFont(font); }, [font]);
  useEffect(() => { void putText({ ...text, openedAt: new Date().toISOString() }).catch(() => undefined); }, [text.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = `max-h-[60dvh] space-y-4 overflow-y-auto rounded-2xl bg-white p-6 text-slate-900 ring-1 ring-slate-200 ${SIZE[size]} ${FONT[font]} ${spacing ? 'leading-[2.1]' : 'leading-relaxed'}`;

  return (
    <div className="space-y-4" data-testid="studio-text-tools">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-600">{t('Your text')}</p>
        <h3 className="mt-1 font-serif text-2xl font-bold text-slate-900">{text.title}</h3>
        <p className="text-sm text-slate-500">{text.cut ? t('{n} words (the first {max})', { n: formatNumber(text.words), max: formatNumber(120_000) }) : t('{n} words', { n: formatNumber(text.words) })}</p>
      </div>
      <Tabs.Root defaultValue="read" className="space-y-4" onValueChange={() => voice.stop()}>
        <Tabs.List aria-label={t('Tools for your text')} className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-200/70 p-1">
          <Tabs.Trigger value="read" className={tabCls}><BookOpen className="h-3.5 w-3.5" aria-hidden />{t('tab::Read')}</Tabs.Trigger>
          <Tabs.Trigger value="listen" className={tabCls}><Headphones className="h-3.5 w-3.5" aria-hidden />{t('Read and listen')}</Tabs.Trigger>
          <Tabs.Trigger value="fast" className={tabCls}><Zap className="h-3.5 w-3.5" aria-hidden />{t('Fast Read')}</Tabs.Trigger>
          <Tabs.Trigger value="check" className={tabCls}><Gauge className="h-3.5 w-3.5" aria-hidden />{t('Speed check')}</Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="read" className="space-y-3 focus-visible:outline-none">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">{t('Bold word starts')}
              <Switch.Root checked={bold} onCheckedChange={setBold} className="relative h-6 w-11 rounded-full bg-slate-300 transition-colors data-[state=checked]:bg-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
              </Switch.Root>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">{t('Wide spacing')}
              <Switch.Root checked={spacing} onCheckedChange={setSpacing} className="relative h-6 w-11 rounded-full bg-slate-300 transition-colors data-[state=checked]:bg-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
              </Switch.Root>
            </label>
            <ToggleGroup.Root type="single" value={size} onValueChange={(v) => v && setSize(v as Size)} aria-label={t('Text size')} className="flex gap-1">
              <ToggleGroup.Item value="m" className={chipCls}>A</ToggleGroup.Item>
              <ToggleGroup.Item value="l" className={`${chipCls} text-sm`}>A</ToggleGroup.Item>
              <ToggleGroup.Item value="xl" className={`${chipCls} text-base`}>A</ToggleGroup.Item>
            </ToggleGroup.Root>
            <ToggleGroup.Root type="single" value={font} onValueChange={(v) => v && setFont(v as Font)} aria-label={t('Font')} className="flex flex-wrap gap-1">
              <ToggleGroup.Item value="book" className={chipCls}>{t('Book')}</ToggleGroup.Item>
              <ToggleGroup.Item value="clear" className={chipCls}>{t('Clear')}</ToggleGroup.Item>
              <ToggleGroup.Item value="dyslexia" className={chipCls}>{t('Dyslexia-friendly')}</ToggleGroup.Item>
            </ToggleGroup.Root>
          </div>
          <div className={page}>
            {shown.map((p, i) => <p key={i}>{bold ? <BoldStarts text={p} /> : p}</p>)}
            {text.paragraphs.length > 400 && <p className="text-sm text-slate-500">{t('The first 400 paragraphs are shown here; Fast Read has the whole text.')}</p>}
          </div>
        </Tabs.Content>

        <Tabs.Content value="listen" className="space-y-3 focus-visible:outline-none">
          {!voice.supported ? <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t('This browser cannot read aloud. Try Chrome, Edge or Safari.')}</p> : (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-950 p-3 text-white">
              {voice.at !== null && !voice.paused
                ? <button type="button" onClick={voice.pause} className="grid h-11 w-11 place-items-center rounded-full bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer" aria-label={t('Pause')}><Pause className="h-5 w-5" aria-hidden /></button>
                : <button type="button" onClick={voice.play} data-testid="studio-listen-play" className="grid h-11 w-11 place-items-center rounded-full bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer" aria-label={t('Play')}><Play className="h-5 w-5" aria-hidden /></button>}
              <button type="button" onClick={voice.stop} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer" aria-label={t('Stop')}><Square className="h-4 w-4" aria-hidden /></button>
              <ToggleGroup.Root type="single" value={String(voice.rate)} onValueChange={(v) => v && voice.setRate(Number(v))} aria-label={t('Speed')} className="flex gap-1">
                {[0.8, 1, 1.25, 1.5].map((r) => <ToggleGroup.Item key={r} value={String(r)} className="min-h-9 rounded-full px-3 text-xs font-bold text-slate-300 data-[state=on]:bg-white data-[state=on]:text-slate-950 cursor-pointer">{`${r}×`}</ToggleGroup.Item>)}
              </ToggleGroup.Root>
              <p className="text-xs text-slate-400">{t('Tap a paragraph to start there.')}</p>
            </div>
          )}
          <div className={page.replace(SIZE[size], 'text-[18px]')}>
            {shown.map((p, i) => (
              <p key={i} onClick={() => voice.supported && voice.speakFrom(i)} className={`cursor-pointer rounded-lg px-2 py-1 transition-colors ${voice.at === i ? 'bg-amber-100 ring-1 ring-amber-300' : 'hover:bg-slate-50'}`}>{p}</p>
            ))}
          </div>
        </Tabs.Content>

        <Tabs.Content value="fast" className="focus-visible:outline-none"><div className="max-w-2xl"><FastReadPlayer paragraphs={text.paragraphs} /></div></Tabs.Content>
        <Tabs.Content value="check" className="focus-visible:outline-none"><div className="max-w-2xl"><SpeedCheck text={passageFrom(text.paragraphs, 0)} source="sample" onResult={speed.add} /></div></Tabs.Content>
      </Tabs.Root>
      <p className="flex items-start gap-2 rounded-xl bg-indigo-50 p-3 text-xs text-indigo-900 ring-1 ring-indigo-100"><GraduationCap className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t('The reading coach works on books in the BooksAtlas reader, where it can point to the exact passages it used.')}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the Studio

/** Choose a text, then a tool: the first section of the Reading Intelligence page. */
export function ReadingStudio() {
  const { t } = useT();
  const { account } = useAccount();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [texts, setTexts] = useState<MyText[]>([]);
  const [tab, setTab] = useState<string>(account ? 'mine' : 'all');
  const work = useRef<HTMLDivElement>(null);
  useEffect(() => { void listTexts().then(setTexts).catch(() => undefined); }, []);
  const pick = (p: Picked) => {
    setPicked(p);
    // On a phone the workspace is below the list: bring it into view.
    if (window.matchMedia('(max-width: 1023px)').matches) requestAnimationFrame(() => work.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const pickedId = picked ? (picked.kind === 'book' ? picked.book.id : picked.text.id) : null;

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-indigo-900/5 ring-1 ring-slate-200" data-testid="reading-studio">
      <div className="grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="border-b border-slate-200 bg-slate-50/70 p-5 sm:p-7 lg:border-b-0 lg:border-r">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><span className="grid h-6 w-6 place-items-center rounded-full bg-indigo-600 text-[11px] text-white">1</span>{t('Choose what to read')}</p>
          <Tabs.Root value={tab} onValueChange={setTab} className="mt-4 space-y-4">
            <Tabs.List aria-label={t('Choose what to read')} className="flex flex-wrap gap-1 rounded-xl bg-slate-200/70 p-1">
              <Tabs.Trigger value="mine" className={tabCls}><Library className="h-3.5 w-3.5" aria-hidden />{t('My books')}</Tabs.Trigger>
              <Tabs.Trigger value="all" className={tabCls}><Search className="h-3.5 w-3.5" aria-hidden />{t('All books')}</Tabs.Trigger>
              <Tabs.Trigger value="classics" className={tabCls}><BookOpenCheck className="h-3.5 w-3.5" aria-hidden />{t('Free classics')}</Tabs.Trigger>
              <Tabs.Trigger value="texts" className={tabCls} data-testid="studio-tab-texts"><FileText className="h-3.5 w-3.5" aria-hidden />{t('My texts')}{texts.length > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] text-slate-950">{texts.length}</span>}</Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="mine" className="focus-visible:outline-none"><MyBooks picked={pickedId} onPick={(book, progress) => pick({ kind: 'book', book, progress })} /></Tabs.Content>
            <Tabs.Content value="all" className="focus-visible:outline-none"><CatalogList picked={pickedId} onPick={(book) => pick({ kind: 'book', book })} /></Tabs.Content>
            <Tabs.Content value="classics" className="focus-visible:outline-none"><CatalogList classics picked={pickedId} onPick={(book) => pick({ kind: 'book', book })} /></Tabs.Content>
            <Tabs.Content value="texts" className="focus-visible:outline-none">
              <MyTexts texts={texts} picked={pickedId}
                onPick={(text) => pick({ kind: 'text', text })}
                onAdded={(text) => { setTexts((l) => [text, ...l.filter((x) => x.id !== text.id)]); pick({ kind: 'text', text }); }}
                onDelete={(id) => { void deleteText(id).catch(() => undefined); setTexts((l) => l.filter((x) => x.id !== id)); if (pickedId === id) setPicked(null); }} />
            </Tabs.Content>
          </Tabs.Root>
        </div>

        <div ref={work} className="scroll-mt-20 p-5 sm:p-7">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><span className="grid h-6 w-6 place-items-center rounded-full bg-indigo-600 text-[11px] text-white">2</span>{t('Choose a tool')}</p>
          <div className="mt-4">
            {picked?.kind === 'book' && <BookWorkspace book={picked.book} progress={picked.progress} />}
            {picked?.kind === 'text' && <TextWorkspace text={picked.text} />}
            {!picked && (
              <div className="grid min-h-[22rem] place-items-center rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center" data-testid="studio-empty">
                <div className="max-w-sm">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-600"><BookOpen className="h-7 w-7" aria-hidden /></span>
                  <p className="mt-4 font-serif text-xl font-bold text-slate-900">{t('Pick a book or a text')}</p>
                  <p className="mt-2 text-sm text-slate-600">{t('Then read it, listen to it, Fast Read it, check your speed, or ask the reading coach about it, all in one place.')}</p>
                  <ul className="mt-5 flex flex-wrap justify-center gap-2 text-[11px] font-semibold text-slate-600">
                    {[t('Read and listen'), t('Fast Read'), t('Speed check'), t('Reading coach'), t('Reading aids'), t('Read in your language')].map((x) => <li key={x} className="rounded-full bg-slate-100 px-2.5 py-1">{x}</li>)}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {picked && <button type="button" onClick={() => setPicked(null)} className="sr-only focus:not-sr-only focus:m-3 focus:inline-flex focus:items-center focus:gap-1 focus:rounded-lg focus:bg-slate-100 focus:px-3 focus:py-2 focus:text-xs focus:font-bold"><X className="h-3.5 w-3.5" aria-hidden />{t('Clear the choice')}</button>}
    </div>
  );
}
