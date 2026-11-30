import { activeReader, defaultsFor } from '../reading/family';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import React, { useEffect, useRef, useState } from 'react';
import { recordQuizPercent } from './adaptiveCoach';
import { FlashcardReview } from './FlashcardReview';
import { KnowledgeMapView } from './KnowledgeMapView';
import type { MapEdge, MapNode } from './knowledgeMap';
import * as Collapsible from '@radix-ui/react-collapsible';
import * as Tabs from '@radix-ui/react-tabs';
import { BookOpenCheck, Brain, Check, ChevronDown, GraduationCap, Languages, Loader2, MessageCircleQuestion, RotateCcw, Send, Sparkles, Volume2, X } from 'lucide-react';
import type { Chapter } from '../../types';
import type { AskResult, Definition, ExplainLevel, StudyKind, StudyResult, useEbookApi } from '../ebook/ebookApi';

import { SelectBox } from '../ui/select-box';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';
type Api = ReturnType<typeof useEbookApi>;
export type AssistantTab = 'ask' | 'study' | 'words';
/** What the selection toolbar asked for; the Words tab runs it. */
export type WordsRequest = { id: number; action: 'explain' | 'simplify' | 'translate' | 'define' | 'flashcards'; text: string; context: string };

const LAST_LANG = 'bookatlas:reader-translate-to';
const storedLang = () => { try { return localStorage.getItem(LAST_LANG) || 'nl'; } catch { return 'nl'; } };

/**
 * BooksAtlas Reader Phase 2 (cycle 8): ask the book (answers cite the passages they use), study the chapter
 * (summary, key concepts, flashcards, quiz), and explain, simplify, translate or define a selection.
 * Signed-in readers; a daily limit applies. Answers come only from the text the reader may read.
 */
export function ReaderAssistant(props: {
  api: Api; signedIn: boolean; onSignIn: () => void; bookId: string; chapters: Chapter[]; chapterIndex: number;
  inPreview: boolean; tab: AssistantTab; onTab: (t: AssistantTab) => void; request: WordsRequest | null;
  onJump: (chapterIndex: number, paragraphIndex: number) => void; onClose: () => void;
  /** Start a comprehension checkpoint on the chapter so far (master build plan M4). */
  onCheckpoint?: () => void;
  /** The study tool to show first ("Try it now" links). */
  studyTool?: 'summary' | 'key_concepts' | 'flashcards' | 'quiz' | 'map';
}) {
  const { api, signedIn, bookId, chapters, chapterIndex } = props;
  const { t } = useT();
  const [remaining, setRemaining] = useState<number | null>(null);
  const [languages, setLanguages] = useState<Record<string, string>>({});
  useEffect(() => { api.readerAiConfig().then((c) => setLanguages(c.languages)).catch(() => undefined); }, []);
  const tabCls = 'flex flex-1 items-center justify-center gap-1 min-w-0 text-center rounded-full px-2 py-1.5 text-[11px] font-bold text-slate-600 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm cursor-pointer';

  return (
    <aside aria-label={t('Reading assistant')} className="absolute top-16 right-2 z-50 flex max-h-[85vh] w-[440px] max-w-[94vw] flex-col overflow-hidden rounded-3xl border border-indigo-200 bg-white text-slate-900 shadow-2xl sm:right-6">
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 p-4">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-indigo-600 text-white"><Sparkles className="h-4 w-4 text-amber-300" aria-hidden /></span>
          <div>
            <h3 className="text-sm font-bold leading-tight">{t('Reading assistant')}</h3>
            <p className="text-[11px] text-slate-500">{props.inPreview ? t('Answers from the free preview only') : t('Answers from this book only')}{remaining !== null ? ` · ${t('{count} AI requests left today', { count: remaining })}` : ''}</p>
          </div>
        </div>
        <button type="button" onClick={props.onClose} aria-label={t('Close reading assistant')} className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/50 hover:text-slate-700 cursor-pointer"><X className="h-4 w-4" /></button>
      </div>
      {!signedIn ? (
        <div className="space-y-3 p-6 text-center text-sm text-slate-600">
          <p>{t('Sign in to ask questions about this book, study its chapters and translate or look up any word.')}</p>
          <button type="button" onClick={props.onSignIn} className="rounded-full bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer">{t('Sign in')}</button>
        </div>
      ) : (
        <Tabs.Root value={props.tab} onValueChange={(v) => props.onTab(v as AssistantTab)} className="flex min-h-0 flex-1 flex-col">
          <Tabs.List aria-label={t('Assistant tools')} className="mx-4 mt-3 flex gap-1 rounded-full bg-slate-100 p-1">
            <Tabs.Trigger value="ask" className={tabCls}><MessageCircleQuestion className="h-3.5 w-3.5" aria-hidden />{t('Ask the book')}</Tabs.Trigger>
            <Tabs.Trigger value="study" className={tabCls}><GraduationCap className="h-3.5 w-3.5" aria-hidden />{t('Study')}</Tabs.Trigger>
            <Tabs.Trigger value="words" className={tabCls}><Languages className="h-3.5 w-3.5" aria-hidden />{t('Words')}</Tabs.Trigger>
          </Tabs.List>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <Tabs.Content value="ask" forceMount hidden={props.tab !== 'ask'}><AskTab {...{ api, bookId, chapterIndex, onRemaining: setRemaining, onJump: props.onJump }} /></Tabs.Content>
            <Tabs.Content value="study" hidden={props.tab !== 'study'}>
              {props.onCheckpoint && props.signedIn && !props.inPreview && (
                <button type="button" onClick={props.onCheckpoint} data-testid="checkpoint-manual"
                  className="mb-3 flex min-h-11 w-full items-center gap-2 rounded-xl bg-indigo-50 px-3 text-left text-xs font-bold text-indigo-900 ring-1 ring-indigo-100 hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                  <Brain className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden /><span className="flex-1">{t('Check my understanding')}<span className="block font-normal text-indigo-800/80">{t('Four quick questions on what you have read in this chapter.')}</span></span>
                </button>
              )}
              {props.signedIn && !props.inPreview && (
                <Collapsible.Root className="mb-3 rounded-xl ring-1 ring-slate-200">
                  <Collapsible.Trigger data-testid="flashcards-review-toggle" className="group flex min-h-11 w-full items-center justify-between px-3 gap-2 text-left text-xs font-bold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-xl cursor-pointer">
                    {t('Review my flashcards for this book')}<ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none" aria-hidden />
                  </Collapsible.Trigger>
                  <Collapsible.Content className="px-3 pb-3"><FlashcardReview api={api} bookId={bookId} compact /></Collapsible.Content>
                </Collapsible.Root>
              )}
              <StudyTab {...{ api, bookId, chapters, chapterIndex, onRemaining: setRemaining, signedIn: props.signedIn, onJump: props.onJump, initialTool: props.studyTool }} />
            </Tabs.Content>
            <Tabs.Content value="words" forceMount hidden={props.tab !== 'words'}><WordsTab {...{ api, bookId, languages, request: props.request, onRemaining: setRemaining }} /></Tabs.Content>
          </div>
        </Tabs.Root>
      )}
    </aside>
  );
}

function useRun(onRemaining: (n: number) => void) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async <T extends { remaining?: number }>(fn: () => Promise<T>) => {
    setBusy(true); setError('');
    try { const r = await fn(); if (typeof r.remaining === 'number') onRemaining(r.remaining); return r; }
    catch (e) { setError(e instanceof Error ? e.message : t('Please try again.')); return null; }
    finally { setBusy(false); }
  };
  return { busy, error, run, setError };
}
const Spinner = ({ label }: { label: string }) => <p className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />{label}</p>;
const Err = ({ text }: { text: string }) => (text ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{text}</p> : null);

/** Renders "[2]" in an answer as a link to that source. */
function withCitations(text: string, sources: AskResult['sources'], onJump: (c: number, p: number) => void, t: ReturnType<typeof useT>['t']) {
  return text.split(/(\[\d{1,2}\])/g).map((part, i) => {
    const m = /^\[(\d{1,2})\]$/.exec(part);
    const src = m && sources.find((s) => s.n === Number(m[1]));
    return src
      ? <button key={i} type="button" onClick={() => onJump(src.chapterIndex, src.paragraphIndex)} title={t('{chapter}: {excerpt}', { chapter: src.chapterTitle, excerpt: src.excerpt })} className="mx-0.5 rounded bg-indigo-100 px-1 text-[10px] font-bold text-indigo-700 hover:bg-indigo-200 cursor-pointer">{part}</button>
      : <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function AskTab({ api, bookId, chapterIndex, onRemaining, onJump }: { api: Api; bookId: string; chapterIndex: number; onRemaining: (n: number) => void; onJump: (c: number, p: number) => void }) {
  const [question, setQuestion] = useState('');
  const [thread, setThread] = useState<{ q: string; a?: AskResult }[]>([]);
  const { t } = useT();
  const { busy, error, run } = useRun(onRemaining);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [thread.length, busy]);
  const send = async (q: string) => {
    const text = q.trim();
    if (text.length < 3 || busy) return;
    setQuestion('');
    const history = thread.flatMap((t) => [{ role: 'user' as const, text: t.q }, ...(t.a ? [{ role: 'assistant' as const, text: t.a.answer }] : [])]).slice(-6);
    setThread((t) => [...t, { q: text }]);
    const r = await run(() => api.askBook({ bookId, question: text, chapterIndex, history }));
    setThread((t) => (r ? t.map((x, i) => (i === t.length - 1 ? { ...x, a: r } : x)) : t.slice(0, -1)));
    if (!r) setQuestion(text);
  };
  const suggestions = [t('What is this chapter about?'), t('Explain the main idea in simple words'), t('Who are the key people mentioned so far?')];
  return (
    <div className="space-y-3">
      {!thread.length && (
        <div className="space-y-2">
          <p className="text-xs text-slate-600">{t('Ask anything about the book. Answers quote the passages they use; tap a number to go there.')}</p>
          <div className="flex flex-wrap gap-1.5">{suggestions.map((s) => <button key={s} type="button" onClick={() => void send(s)} className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer">{s}</button>)}</div>
        </div>
      )}
      <ul className="space-y-3">
        {thread.map((turn, i) => (
          <li key={i} className="space-y-2">
            <p className="ml-8 rounded-2xl rounded-br-sm bg-indigo-600 px-3 py-2 text-xs text-white">{turn.q}</p>
            {turn.a ? (
              <div className="mr-4 space-y-2 rounded-2xl rounded-bl-sm bg-slate-100 px-3 py-2 text-xs leading-relaxed text-slate-800">
                <p className="whitespace-pre-line">{withCitations(turn.a.answer, turn.a.sources, onJump, t)}</p>
                {turn.a.sources.some((s) => s.cited) && (
                  <details className="text-[11px] text-slate-600">
                    <summary className="cursor-pointer font-semibold">{t('Sources')}</summary>
                    <ul className="mt-1 space-y-1">{turn.a.sources.filter((s) => s.cited).map((s) => (
                      <li key={s.n}><button type="button" onClick={() => onJump(s.chapterIndex, s.paragraphIndex)} className="text-left hover:underline cursor-pointer"><b>[{s.n}]</b> {t('{chapter}: “{excerpt}…”', { chapter: s.chapterTitle, excerpt: s.excerpt })}</button></li>
                    ))}</ul>
                  </details>
                )}
              </div>
            ) : busy && i === thread.length - 1 ? <Spinner label={t('Reading the book…')} /> : null}
          </li>
        ))}
      </ul>
      <Err text={error} />
      <div ref={end} />
      <form onSubmit={(e) => { e.preventDefault(); void send(question); }} className="sticky bottom-0 flex items-end gap-2 bg-white pt-1">
        <label htmlFor="ask-book" className="sr-only">{t('Your question about the book')}</label>
        <textarea id="ask-book" value={question} onChange={(e) => setQuestion(e.target.value)} rows={2} maxLength={600} placeholder={t('Ask about this book…')}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(question); } }}
          className="flex-1 resize-none rounded-xl border border-slate-200 p-2 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500" />
        <button type="submit" disabled={busy || question.trim().length < 3} aria-label={t('Ask')} className="grid h-9 w-9 place-items-center rounded-full bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"><Send className="h-4 w-4" /></button>
      </form>
    </div>
  );
}

function StudyTab({ api, bookId, chapters, chapterIndex, onRemaining, signedIn, onJump, initialTool = 'summary' }: { api: Api; bookId: string; chapters: Chapter[]; chapterIndex: number; onRemaining: (n: number) => void; signedIn: boolean; onJump?: (chapterIndex: number, paragraphIndex: number) => void; initialTool?: 'summary' | 'key_concepts' | 'flashcards' | 'quiz' | 'map' }) {
  const { t } = useT();
  const [tool, setTool] = useState<'summary' | 'key_concepts' | 'flashcards' | 'quiz' | 'map'>(initialTool);
  // Summary lengths (Reading Intelligence 2026-11-25): one minute, five minutes or complete.
  const [length, setLength] = useState<'summary_short' | 'summary' | 'summary_full'>('summary');
  const kind: StudyKind | 'map' = tool === 'summary' ? length : tool;
  const [map, setMap] = useState<{ title: string; nodes: MapNode[]; edges: MapEdge[] } | null>(null);
  const [ci, setCi] = useState(chapterIndex);
  const [result, setResult] = useState<StudyResult | null>(null);
  const { busy, error, run } = useRun(onRemaining);
  useEffect(() => { setCi(chapterIndex); }, [chapterIndex]);
  useEffect(() => { setResult(null); setMap(null); }, [ci, kind]);
  const make = async () => {
    // The knowledge map (master build plan M10): the chapter's ideas and how they connect.
    if (kind === 'map') { const m = await run(() => api.knowledgeMap({ bookId, chapterIndex: ci })); if (m) setMap(m); return; }
    const r = await run(() => api.studyChapter({ bookId, chapterIndex: ci, kind })); if (r) setResult(r);
  };
  const kinds: [typeof tool, string][] = [['summary', tk('Summary')], ['key_concepts', tk('Key concepts')], ['flashcards', tk('Flashcards')], ['quiz', tk('Quiz')], ['map', tk('Map')]];
  const lengths: [typeof length, string][] = [['summary_short', tk('1 minute')], ['summary', tk('5 minutes')], ['summary_full', tk('Complete')]];
  const makeLabel = tool === 'summary'
    ? (length === 'summary_short' ? t('Make 1 minute summary') : length === 'summary' ? t('Make 5 minutes summary') : t('Make complete summary'))
    : tool === 'map' ? t('Make knowledge map') : tool === 'key_concepts' ? t('Make key concepts') : tool === 'flashcards' ? t('Make flashcards') : t('Make quiz');
  return (
    <div className="space-y-3">
      <label className="block text-[11px] font-bold text-slate-700">
        {t('Chapter')}
        <SelectBox value={ci} onChange={(e) => setCi(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-normal">
          {chapters.map((c, i) => <option key={i} value={i}>{i + 1}. {c.title}</option>)}
        </SelectBox>
      </label>
      <div role="radiogroup" aria-label={t('Study tool')} className="grid grid-cols-5 gap-1">
        {kinds.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={tool === k} onClick={() => setTool(k)} data-testid={`study-tool-${k}`}
            className={`min-w-0 break-words hyphens-auto rounded-xl border px-1 py-2 text-[11px] font-bold cursor-pointer ${tool === k ? 'border-indigo-500 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{t(label)}</button>
        ))}
      </div>
      {tool === 'summary' && (
        <ToggleGroup.Root type="single" value={length} onValueChange={(v) => v && setLength(v as typeof length)} aria-label={t('Summary length')} className="flex gap-1 rounded-xl bg-slate-100 p-1">
          {lengths.map(([k, label]) => (
            <ToggleGroup.Item key={k} value={k} data-testid={`summary-length-${k}`}
              className="flex-1 rounded-lg px-1 py-1.5 text-[11px] font-bold text-slate-600 data-[state=on]:bg-white data-[state=on]:text-slate-900 data-[state=on]:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">{t(label)}</ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      )}
      {!result && !map && <button type="button" onClick={() => void make()} disabled={busy} className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer">
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <BookOpenCheck className="h-3.5 w-3.5" aria-hidden />}{makeLabel}
      </button>}
      <Err text={error} />
      {map && <KnowledgeMapView title={map.title} nodes={map.nodes} edges={map.edges} onJump={onJump ? (p) => onJump(ci, p) : undefined} />}
      {map && <p className="text-[10px] text-slate-400">{t('Made by AI from the chapter text; check anything important in the book.')}</p>}
      {result?.summary !== undefined && (
        <div className="space-y-2 text-xs leading-relaxed text-slate-800">
          <p className="whitespace-pre-line">{result.summary}</p>
          {!!result.points?.length && <ul className="list-disc space-y-1 pl-4">{result.points.map((p) => <li key={p}>{p}</li>)}</ul>}
        </div>
      )}
      {result?.concepts && <dl className="space-y-2 text-xs">{result.concepts.map((c) => <div key={c.term} className="rounded-xl bg-slate-50 p-2.5"><dt className="font-bold text-slate-900">{c.term}</dt><dd className="mt-0.5 text-slate-700">{c.explanation}</dd></div>)}</dl>}
      {result?.cards && <Flashcards cards={result.cards} onSave={signedIn ? () => api.saveFlashcards({ bookId, chapterIndex: ci, cards: result.cards!.map((c) => ({ question: c.front, answer: c.back })) }) : undefined} />}
      {result?.questions && <Quiz questions={result.questions} onComplete={(score, total) => { recordQuizPercent(score, total); if (signedIn) void api.familyActivity({ profileId: activeReader().id, quiz: { score, total }, bookId }).catch(() => undefined); }} />}
      {result && <p className="text-[10px] text-slate-400">{t('Made by AI from the chapter text; check anything important in the book.')}</p>}
    </div>
  );
}

function Flashcards({ cards, onSave }: { cards: { front: string; back: string }[]; onSave?: () => Promise<{ added: number; skipped: number }> }) {
  const { t, tn } = useT();
  const [i, setI] = useState(0);
  const [saved, setSaved] = useState<string | null>(null);
  const save = async () => {
    if (!onSave) return;
    try { const r = await onSave(); setSaved(r.added ? tn(r.added, '{n} card added to your review deck.', '{n} cards added to your review deck.') : t('These cards are already in your review deck.')); }
    catch (e) { setSaved(e instanceof Error ? e.message : t('The cards could not be saved.')); }
  };
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Set<number>>(new Set());
  const card = cards[i]!;
  const go = (d: number) => { setFlipped(false); setI((x) => (x + d + cards.length) % cards.length); };
  return (
    <div className="space-y-2">
      <button type="button" onClick={() => setFlipped((f) => !f)} aria-label={flipped ? t('Show the question') : t('Show the answer')}
        className={`flex min-h-36 w-full items-center justify-center rounded-2xl border p-4 text-center text-sm font-semibold transition-colors cursor-pointer ${flipped ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-indigo-200 bg-indigo-50 text-indigo-950'}`}>
        <span aria-live="polite">{flipped ? card.back : card.front}</span>
      </button>
      <div className="flex flex-wrap items-center justify-between gap-y-1 text-[11px] text-slate-600">
        <button type="button" onClick={() => go(-1)} className="rounded-full px-3 py-1 font-semibold hover:bg-slate-100 cursor-pointer">{t('Previous')}</button>
        <span>{t('{current} / {total} · {known} known', { current: i + 1, total: cards.length, known: known.size })}</span>
        <button type="button" onClick={() => { setKnown((k) => new Set(k).add(i)); go(1); }} className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 font-bold text-white hover:bg-emerald-500 cursor-pointer"><Check className="h-3 w-3" aria-hidden />{t('I know it')}</button>
        <button type="button" onClick={() => go(1)} className="rounded-full px-3 py-1 font-semibold hover:bg-slate-100 cursor-pointer">{t('Next')}</button>
      </div>
      {onSave && (saved
        ? <p className="text-[11px] font-semibold text-emerald-700" role="status">{saved}</p>
        : <button type="button" onClick={() => void save()} data-testid="flashcards-save" className="min-h-10 w-full rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer">{t('Save to my review deck')}</button>)}
    </div>
  );
}

function Quiz({ questions, onComplete }: { questions: { question: string; options: string[]; answer: number; explanation: string }[]; onComplete?: (score: number, total: number) => void }) {
  const { t } = useT();
  const [picked, setPicked] = useState<Record<number, number>>({});
  const done = Object.keys(picked).length;
  const score = questions.filter((q, i) => picked[i] === q.answer).length;
  // The first full attempt counts for the reader's progress (Reading Intelligence phase 2).
  const reported = useRef(false);
  useEffect(() => { if (done === questions.length && questions.length && !reported.current) { reported.current = true; onComplete?.(score, questions.length); } }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-3">
      {questions.map((q, qi) => (
        <fieldset key={qi} className="space-y-1.5 rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-xs font-bold text-slate-900">{qi + 1}. {q.question}</legend>
          {q.options.map((o, oi) => {
            const chosen = picked[qi] === oi, answered = picked[qi] !== undefined, right = oi === q.answer;
            return (
              <button key={oi} type="button" disabled={answered} onClick={() => setPicked((p) => ({ ...p, [qi]: oi }))}
                className={`block w-full rounded-lg border px-2.5 py-1.5 text-left text-xs cursor-pointer disabled:cursor-default ${answered && right ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : chosen ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-slate-200 hover:bg-slate-50'}`}>
                {o}{answered && right ? ' ✓' : chosen ? ' ✗' : ''}
              </button>
            );
          })}
          {picked[qi] !== undefined && q.explanation && <p className="text-[11px] text-slate-600">{q.explanation}</p>}
        </fieldset>
      ))}
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold" aria-live="polite">{done === questions.length ? t('Score: {score} of {total}', { score, total: questions.length }) : t('{done} of {total} answered', { done, total: questions.length })}</span>
        {done > 0 && <button type="button" onClick={() => setPicked({})} className="inline-flex items-center gap-1 font-semibold text-indigo-700 cursor-pointer"><RotateCcw className="h-3 w-3" aria-hidden />{t('Try again')}</button>}
      </div>
    </div>
  );
}

function WordsTab({ api, bookId, languages, request, onRemaining }: { api: Api; bookId: string; languages: Record<string, string>; request: WordsRequest | null; onRemaining: (n: number) => void }) {
  const { t, tn } = useT();
  const [target, setTarget] = useState(storedLang);
  // Explain levels (master build plan M7): for a child, a student, a professional or an expert.
  const [level, setLevel] = useState<ExplainLevel>(() => defaultsFor(activeReader().kind).explain);
  const [out, setOut] = useState<{ kind: 'text'; title: string; text: string } | { kind: 'def'; def: Definition } | { kind: 'cards'; cards: { question: string; answer: string }[]; added: number } | null>(null);
  const { busy, error, run } = useRun(onRemaining);
  const go = async (req: WordsRequest, lang = target, lvl: ExplainLevel = req.action === 'simplify' ? 'child' : level) => {
    setOut(null);
    // Flashcards from the selection (master build plan M8): made by AI and kept in the review deck.
    if (req.action === 'flashcards') {
      const made = await run(() => api.flashcardsFromPassage({ bookId, text: req.text }));
      if (!made) return;
      const saved = await api.saveFlashcards({ bookId, chapterIndex: made.chapterIndex, cards: made.cards }).catch(() => null);
      setOut({ kind: 'cards', cards: made.cards, added: saved ? saved.added : -1 });
      return;
    }
    if (req.action === 'define') { const d = await run(() => api.defineWord({ bookId, word: req.text, context: req.context })); if (d) setOut({ kind: 'def', def: d }); return; }
    if (req.action === 'translate') { const tr = await run(() => api.translatePassage({ bookId, text: req.text, target: lang })); if (tr) setOut({ kind: 'text', title: t('In {language}', { language: tr.language }), text: tr.translation }); return; }
    setLevel(lvl);
    const e = await run(() => api.explainPassage({ bookId, text: req.text, context: req.context, mode: lvl, ...(lvl === 'parent' ? { target: lang } : {}) }));
    if (e) setOut({ kind: 'text', title: lvl === 'child' ? t('In simple words') : lvl === 'professional' ? t('For a professional') : lvl === 'expert' ? t('For an expert') : lvl === 'parent' ? (languages[lang] !== undefined ? t('For a parent, in {language}', { language: languages[lang] }) : t('For a parent, in your language')) : t('Explained'), text: e.answer });
  };
  useEffect(() => { if (request) void go(request, target, request.action === 'simplify' ? 'child' : defaultsFor(activeReader().kind).explain); }, [request?.id]);
  const speak = (word: string) => { try { window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(word)); } catch { /* no voice */ } };
  return (
    <div className="space-y-3">
      {!request ? <p className="text-xs text-slate-600">{t('Select a word or passage in the book, then choose Define, Explain, Simplify or Translate.')}</p>
        : <blockquote className="rounded-xl border-l-4 border-indigo-300 bg-slate-50 px-3 py-2 text-xs italic text-slate-700 line-clamp-4">{t('“{text}”', { text: request.text })}</blockquote>}
      {request?.action === 'translate' && (
        <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700">
          {t('Translate into')}
          <SelectBox value={target} onChange={(e) => { setTarget(e.target.value); try { localStorage.setItem(LAST_LANG, e.target.value); } catch { /* ignore */ } void go(request, e.target.value); }}
            className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-normal">
            {Object.entries(languages).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </SelectBox>
        </label>
      )}
      {(request?.action === 'explain' || request?.action === 'simplify') && (
        <ToggleGroup.Root type="single" value={level} onValueChange={(v) => { if (v && v !== level) void go(request, target, v as ExplainLevel); }} disabled={busy} aria-label={t('Explain for')} className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {([['child', tk('A child')], ['student', tk('A student')], ['professional', tk('A professional')], ['expert', tk('An expert')], ['parent', tk('A parent')]] as const).map(([k, label]) => (
            <ToggleGroup.Item key={k} value={k} data-testid={`explain-level-${k}`}
              className="min-w-[5.5rem] flex-1 whitespace-nowrap rounded-lg px-1 py-1.5 text-[11px] font-bold text-slate-600 data-[state=on]:bg-white data-[state=on]:text-slate-900 data-[state=on]:shadow-sm disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">{t(label)}</ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      )}
      {(request?.action === 'explain' || request?.action === 'simplify') && level === 'parent' && (
        <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700">
          {t('Explain in')}
          <SelectBox value={target} aria-label={t("The parent's language")} onChange={(e) => { setTarget(e.target.value); try { localStorage.setItem(LAST_LANG, e.target.value); } catch { /* ignore */ } void go(request, e.target.value, 'parent'); }}
            className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-normal">
            {Object.entries(languages).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </SelectBox>
        </label>
      )}
      {busy && <Spinner label={t('Working…')} />}
      <Err text={error} />
      {out?.kind === 'text' && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">{out.title}</p>
          <p className="whitespace-pre-line text-xs leading-relaxed text-slate-800">{out.text}</p>
        </div>
      )}
      {out?.kind === 'def' && (
        <div className="space-y-2 text-xs text-slate-800">
          <p className="flex flex-wrap items-baseline gap-2">
            <span className="font-serif text-lg font-bold text-slate-950">{out.def.word}</span>
            {out.def.pronunciation && <span className="text-slate-500">{out.def.pronunciation}</span>}
            {out.def.partOfSpeech && <span className="italic text-slate-500">{out.def.partOfSpeech}</span>}
            <button type="button" onClick={() => speak(out.def.word)} aria-label={t('Pronounce {word}', { word: out.def.word })} className="rounded-full p-1 text-indigo-600 hover:bg-indigo-50 cursor-pointer"><Volume2 className="h-3.5 w-3.5" /></button>
          </p>
          <ol className="list-decimal space-y-1 pl-4">{out.def.definitions.map((d) => <li key={d}>{d}</li>)}</ol>
          {out.def.example && <p className="italic text-slate-600">{t('“{text}”', { text: out.def.example })}</p>}
          {!!out.def.synonyms.length && <p><span className="font-bold">{t('Synonyms:')}</span> {out.def.synonyms.join(', ')}</p>}
          {out.def.origin && <p className="text-[11px] text-slate-500">{t('Origin: {origin}', { origin: out.def.origin })}</p>}
        </div>
      )}
      {out?.kind === 'cards' && (
        <div className="space-y-2" data-testid="selection-flashcards">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">{t('Flashcards')}</p>
          <p className="text-xs text-slate-700">{out.added < 0 ? t('The cards could not be saved to your review deck (it may be full).') : out.added ? tn(out.added, '{n} card added to your review deck. Review them under Study.', '{n} cards added to your review deck. Review them under Study.') : t('These cards are already in your review deck.')}</p>
          <ul className="space-y-1.5">{out.cards.map((c) => <li key={c.question} className="rounded-xl bg-slate-50 p-2.5 text-xs"><span className="block font-bold text-slate-900">{c.question}</span><span className="mt-0.5 block text-slate-700">{c.answer}</span></li>)}</ul>
        </div>
      )}
      {out && <p className="text-[10px] text-slate-400">{t('Made by AI; it can make mistakes.')}</p>}
    </div>
  );
}
