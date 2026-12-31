import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ExternalLink, FileText, GraduationCap, Loader2, Minus, Plus, X } from 'lucide-react';
import { COMPANION_PASSAGE, COMPANION_PICTURES, COMPANION_PICTURE_CHARS, type StudySubject } from '@workspace/bookatlas-catalog/study';
import { useT } from '../../i18n';
import { SelectBox } from '../ui/select-box';
import { linesOfPdf, openPdf, pagePicture } from './paperPdf';
import { pagesOfQuestion, questionNumbers, questionsByPage, questionWithContext, schemeFor, schemeNumbers, sourcesOf } from './paperText';
import { Problem, field, primary, type Place } from './parts';
import { StudyCompanion } from './StudyCompanion';
import { StudyApiError, type StudyApi } from './useStudyApi';
import { useStudyTime } from './useStudyTime';

export interface ReaderDoc { key: string; label: string; scheme: boolean; load: (signal: AbortSignal, onPart: (done: number, of: number) => void) => Promise<Uint8Array>; officialUrl?: string }
interface Loaded { pdf: PDFDocumentProxy; pages: string[][] | null }
/** The server does not open files this large; they are read on the official site. */
const isTooLarge = (err: unknown) => err instanceof StudyApiError && err.status === 413;
const ZOOMS = [1, 1.25, 1.5, 2, 3];

/** An exam paper that opens inside BooksAtlas: every page unchanged, its marking scheme next to it, and the Study Companion beside it. */
export function PaperReader({ api, place, subject, title, docs, first, source, onClose }: { api: StudyApi; place: Place; subject: StudySubject | ''; title: string; /** Questions first, then appendix and marking schemes. */ docs: ReaderDoc[]; /** The document that opens first. */ first?: string; source?: string; onClose: () => void }) {
  const { t } = useT();
  const [open, setOpen] = React.useState(first ?? docs[0]!.key);
  const [loaded, setLoaded] = React.useState<Record<string, Loaded>>({});
  const [progress, setProgress] = React.useState<[number, number] | null>(null);
  const [error, setError] = React.useState('');
  const [tooLarge, setTooLarge] = React.useState<Record<string, true>>({});
  const [attempt, setAttempt] = React.useState(0);
  const [zoom, setZoom] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [question, setQuestion] = React.useState<number | null>(null);
  const [side, setSide] = React.useState<'paper' | 'companion'>('paper');
  const scroller = React.useRef<HTMLDivElement>(null);
  // Where the student is in each document: the page at the top and how far into it, so the place survives switching
  // documents, zooming, turning the phone and showing the Study Companion.
  const places = React.useRef<Record<string, PlaceIn>>({});
  const restore = React.useCallback((key: string) => {
    const box = scroller.current, at = places.current[key] ?? TOP;
    const el = box?.clientHeight ? box.querySelector(`[data-page="${at.page}"]`)?.getBoundingClientRect() : null;
    if (box && el) box.scrollTop += el.top + at.into * el.height - box.getBoundingClientRect().top;
  }, []);
  const work = React.useRef(new Map<string, Promise<Loaded>>());
  const gone = React.useRef<AbortController>(null as unknown as AbortController);
  const doc = docs.find((d) => d.key === open)!;
  const now = loaded[open];
  useStudyTime(!!now);

  // One controller per opening; closing stops the downloads and frees the documents.
  React.useEffect(() => {
    const controller = new AbortController();
    gone.current = controller;
    const jobs = work.current;
    return () => { controller.abort(); jobs.forEach((p) => void p.then((l) => l.pdf.destroy()).catch(() => undefined)); jobs.clear(); };
  }, []);

  const load = React.useCallback((d: ReaderDoc, onPart: (done: number, of: number) => void = () => undefined): Promise<Loaded> => {
    const known = work.current.get(d.key);
    if (known) return known;
    const signal = gone.current.signal;
    const job = (async () => {
      const entry: Loaded = { pdf: await openPdf(await d.load(signal, onPart)), pages: null };
      if (!signal.aborted) setLoaded((all) => ({ ...all, [d.key]: entry }));
      entry.pages = await linesOfPdf(entry.pdf);
      if (!signal.aborted) setLoaded((all) => ({ ...all, [d.key]: { ...entry } }));
      return entry;
    })();
    work.current.set(d.key, job);
    // A failed download can be tried again; a file that is too large stays too large.
    job.catch((err) => {
      if (isTooLarge(err)) { if (!signal.aborted) setTooLarge((all) => ({ ...all, [d.key]: true })); } else if (work.current.get(d.key) === job) work.current.delete(d.key);
    });
    return job;
  }, []);

  React.useEffect(() => {
    let live = true;
    setError(''); setProgress(null);
    load(doc, (done, of) => { if (live) setProgress([done, of]); }).catch((err) => { if (live && !gone.current.signal.aborted) setError(err instanceof StudyApiError ? err.message : t('This PDF could not be opened.')); });
    return () => { live = false; };
  }, [open, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  // On a phone the paper is hidden while the Study Companion shows.
  React.useLayoutEffect(() => { if (side === 'paper') restore(open); }, [side]); // eslint-disable-line react-hooks/exhaustive-deps

  const main = docs.find((d) => !d.scheme) ?? docs[0]!, schemes = docs.filter((d) => d.scheme);
  const mainLines = React.useMemo(() => (loaded[main.key]?.pages ?? []).flat(), [loaded, main.key]);
  const inPaper = React.useMemo(() => (main.scheme ? [] : questionNumbers(mainLines)), [mainLines, main.scheme]);
  const noPaper = !!tooLarge[main.key];
  // A paper of pictures only, or one that is too large to open: the marking scheme tells which questions there are.
  const pictured = !main.scheme && (noPaper || (!!loaded[main.key]?.pages && !inPaper.length)) ? schemes[0] : undefined;
  React.useEffect(() => { if (pictured) void load(pictured).catch(() => undefined); }, [pictured?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const questions = React.useMemo(() => (pictured ? schemeNumbers((loaded[pictured.key]?.pages ?? []).flat()) : inPaper), [pictured, inPaper, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const goTo = (n: number | null) => {
    setQuestion(n);
    if (n === null) return;
    const at = questionsByPage(loaded[main.key]?.pages ?? []).findIndex((all) => all.includes(n));
    if (at < 0) return;
    places.current[main.key] = { page: at + 1, into: -0.01 };
    if (open === main.key) { setPage(at + 1); restore(main.key); }
  };
  // The separate text or source booklet and the worksheet, ready before the first question to the Study Companion.
  const booklets = docs.filter((d) => !d.scheme && d.key !== main.key);
  React.useEffect(() => { if (question && loaded[main.key]?.pages) for (const d of booklets) void load(d).catch(() => undefined); }, [question !== null, !!loaded[main.key]?.pages]); // eslint-disable-line react-hooks/exhaustive-deps
  const paper = {
    questions, question, setQuestion: goTo, page, choosePage: !!pictured && !noPaper, hasScheme: schemes.some((d) => !tooLarge[d.key]),
    unseen: docs.filter((d) => tooLarge[d.key]).map((d) => d.label),
    // Something to look at: the page that is open, or the question in the paper.
    nothingToSee: question === null ? !!tooLarge[open] : noPaper && (open === main.key || doc.scheme || !!tooLarge[open]),
    material: async (forCheck: boolean) => {
      // One file that does not open must not take the others along.
      const opened = async (list: ReaderDoc[]) => (await Promise.allSettled(list.map((d) => load(d)))).flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
      const paperFile = main.scheme ? undefined : await load(main).catch(() => undefined);
      const pages = paperFile?.pages ?? [], onPage = doc.key === main.key ? questionsByPage(pages)[page - 1] ?? [] : [];
      const [extra, marking] = await Promise.all([opened(booklets), forCheck ? opened(schemes) : []]);
      const found = question || onPage.length ? sourcesOf(pages, extra.map((l) => l.pages ?? []), question ? [question] : onPage) : { text: '', at: [] };
      const ownText = question ? questionWithContext(pages.flat(), question) : (now?.pages?.[page - 1] ?? []).join('\n');
      const passage = [found.text && `THE TEXT OR SOURCE IT IS ABOUT:\n${found.text}`, ownText].filter(Boolean).join('\n\n').slice(0, COMPANION_PASSAGE);

      // Graphs and drawings are only in the picture, and a scanned paper has no text at all.
      const wanted: [PDFDocumentProxy, number][] = [];
      const add = (from: Loaded | undefined, n: number) => { if (from && !wanted.some(([pdf, p]) => pdf === from.pdf && p === n)) wanted.push([from.pdf, n]); };
      const own = question ? pagesOfQuestion(pages, question) : [];
      if (question) for (const n of own.length ? own : [doc.key === main.key ? page : places.current[main.key]?.page ?? 1]) add(paperFile, n);
      // The page the student looks at, also when that is a source in the booklet.
      if (!question || (doc.key !== main.key && !doc.scheme)) add(now, page);
      for (const p of found.at) add(p.doc < 0 ? paperFile : extra[p.doc], p.page);
      const pictures: string[] = [];
      let size = 0;
      for (const [pdf, n] of wanted.slice(0, COMPANION_PICTURES)) {
        const picture = await pagePicture(pdf, n).catch(() => '');
        size += picture.length;
        if (picture && size < COMPANION_PICTURE_CHARS) pictures.push(picture);
      }

      const lines = marking.flatMap((l) => (l.pages ?? []).flat());
      const scheme = question ? schemeFor(lines, question) : onPage.map((n) => schemeFor(lines, n)).filter(Boolean).join('\n').slice(0, 4800);
      return { passage, pictures, scheme };
    },
  };
  const onScroll = () => {
    const box = scroller.current;
    if (!box?.clientHeight) return;
    const top = box.getBoundingClientRect().top, line = top + box.clientHeight / 3;
    let at = 1, seen = false;
    box.querySelectorAll<HTMLElement>('[data-page]').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!seen && r.bottom > top) { seen = true; places.current[open] = { page: Number(el.dataset.page), into: (top - r.top) / r.height }; }
      if (r.top <= line) at = Number(el.dataset.page);
    });
    setPage(at);
  };
  const step = 'grid h-11 w-11 cursor-pointer place-items-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:cursor-default disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';

  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} data-testid="paper-reader" onInteractOutside={(e) => e.preventDefault()} className="fixed inset-0 z-[120] flex flex-col bg-slate-100 text-slate-900 outline-none">
          <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-3 py-2 sm:px-5">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="truncate text-sm font-bold sm:text-base">{title}</Dialog.Title>
              {source && <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600">{source}{doc.officialUrl && <a href={doc.officialUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-indigo-700 underline underline-offset-2">{t('Official copy')}<ExternalLink className="h-3 w-3" aria-hidden /></a>}</p>}
            </div>
            <Dialog.Close aria-label={t('Close the paper')} className={step}><X className="h-5 w-5" aria-hidden /></Dialog.Close>
          </header>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-white px-3 py-2 sm:px-5">
            <div role="group" aria-label={t('Documents of this exam')} className="flex flex-wrap gap-1">
              {docs.map((d) => <button key={d.key} type="button" aria-pressed={open === d.key} onClick={() => { setOpen(d.key); setSide('paper'); setPage(places.current[d.key]?.page ?? 1); }} className={`min-h-11 cursor-pointer rounded-lg px-3 text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${open === d.key ? 'bg-indigo-100 text-indigo-900' : 'text-slate-700 hover:bg-slate-100'}`}>{d.label}</button>)}
            </div>
            <div className="ml-auto flex items-center gap-1 text-xs text-slate-700">
              {now && <span className="px-1 tabular-nums">{t('Page {n} of {total}', { n: page, total: now.pdf.numPages })}</span>}
              <button type="button" className={step} aria-label={t('Smaller')} disabled={zoom === 0} onClick={() => setZoom((z) => z - 1)}><Minus className="h-4 w-4" aria-hidden /></button>
              <button type="button" className={step} aria-label={t('Larger')} disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom((z) => z + 1)}><Plus className="h-4 w-4" aria-hidden /></button>
              {open === main.key && !noPaper && questions.length > 0 && <span className="w-40"><SelectBox aria-label={t('Go to a question')} value={question ?? ''} onChange={(e) => goTo(e.target.value ? Number(e.target.value) : null)} className={field}><option value="">{t('Go to a question')}</option>{questions.map((n) => <option key={n} value={n}>{t('Question {n}', { n })}</option>)}</SelectBox></span>}
            </div>
          </div>
          <div className="flex min-h-0 flex-1">
            <div ref={scroller} onScroll={onScroll} tabIndex={0} aria-label={doc.label} className={`min-w-0 flex-1 overflow-auto p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 sm:p-5 ${side === 'companion' ? 'max-lg:hidden' : ''}`}>
              {error && tooLarge[open] && doc.officialUrl ? <div role="alert" data-testid="paper-too-large" className="mx-auto my-8 max-w-md rounded-2xl bg-white p-6 text-center ring-1 ring-slate-200"><p className="text-sm leading-relaxed text-slate-700">{error}</p><a href={doc.officialUrl} target="_blank" rel="noreferrer" className={`${primary} mt-4`}>{t('Open on the official site')}<ExternalLink className="h-4 w-4" aria-label={t('opens in a new tab')} /></a></div>
                : error ? <Problem text={error} retry={() => setAttempt((n) => n + 1)} />
                : !now ? <p role="status" className="flex items-center justify-center gap-2 py-20 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />{progress && progress[1] > 1 ? t('Opening the paper… {done} of {of}', { done: progress[0], of: progress[1] }) : t('Opening the paper…')}</p>
                  : <Pages key={open} pdf={now.pdf} pages={now.pages} zoom={ZOOMS[zoom]!} scroller={scroller} onSize={() => restore(open)} />}
            </div>
            <aside aria-label={t('Study Companion')} className={`w-full overflow-y-auto border-slate-200 bg-white p-4 lg:w-[24rem] lg:shrink-0 lg:border-l xl:w-[27rem] ${side === 'paper' ? 'max-lg:hidden' : ''}`}>
              <h2 className="mb-3 flex items-center gap-2 font-serif text-lg font-bold"><GraduationCap className="h-5 w-5 text-indigo-700" aria-hidden />{t('Study Companion')}</h2>
              <StudyCompanion api={api} place={place} subject={subject} paper={paper} section="papers" />
            </aside>
          </div>
          <div role="group" aria-label={t('Show')} className="grid grid-cols-2 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
            {([['paper', FileText, t('exam::Paper')], ['companion', GraduationCap, t('Study Companion')]] as const).map(([id, Icon, label]) => <button key={id} type="button" aria-pressed={side === id} onClick={() => setSide(id)} className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${side === id ? 'bg-indigo-50 text-indigo-800' : 'text-slate-600'}`}><Icon className="h-4 w-4" aria-hidden />{label}</button>)}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface PlaceIn { page: number; into: number }
const TOP: PlaceIn = { page: 1, into: -0.05 };

function Pages({ pdf, pages, zoom, scroller, onSize }: { pdf: PDFDocumentProxy; pages: string[][] | null; zoom: number; scroller: React.RefObject<HTMLDivElement | null>; onSize: () => void }) {
  const [room, setRoom] = React.useState(0);
  const [ratio, setRatio] = React.useState(1.414);
  React.useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const style = getComputedStyle(box);
    // Hidden behind the Study Companion on a phone it measures 0: keep the last width then.
    const measure = () => { const w = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight); if (w > 50) setRoom(Math.min(900, Math.floor(w))); };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, [scroller]);
  React.useEffect(() => { let live = true; void pdf.getPage(1).then((p) => { const v = p.getViewport({ scale: 1 }); if (live) setRatio(v.height / v.width); }).catch(() => undefined); return () => { live = false; }; }, [pdf]);
  // The pages have a (new) size: back to the same place in the paper, with the middle of the page in view.
  React.useLayoutEffect(() => { const box = scroller.current; if (!room || !box) return; onSize(); box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; }, [room, zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!room) return null;
  return <div className="mx-auto space-y-4" style={{ width: room * zoom }}>{Array.from({ length: pdf.numPages }, (_, i) => <Sheet key={i} pdf={pdf} n={i + 1} width={room * zoom} ratio={ratio} lines={pages?.[i]} root={scroller} />)}</div>;
}

/** One page; it is drawn when it comes near the screen and let go when it is far away, so long papers work on small phones. */
function Sheet({ pdf, n, width, ratio, lines, root }: { pdf: PDFDocumentProxy; n: number; width: number; ratio: number; lines?: string[]; root: React.RefObject<HTMLDivElement | null> }) {
  const { t } = useT();
  const box = React.useRef<HTMLDivElement>(null);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [near, setNear] = React.useState(false);
  const [own, setOwn] = React.useState<number | null>(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setNear(!!e?.isIntersecting), { root: root.current, rootMargin: '900px 0px' });
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, [root]);
  React.useEffect(() => {
    const el = canvas.current;
    if (!near || !el) return;
    let task: { cancel: () => void; promise: Promise<void> } | null = null, live = true;
    void (async () => {
      try {
        const page = await pdf.getPage(n);
        const base = page.getViewport({ scale: 1 });
        if (!live) return;
        setOwn(base.height / base.width);
        // At most about 8 million pixels a page: phones refuse larger drawings.
        const sharp = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(8e6 / (width * width * (base.height / base.width))));
        const viewport = page.getViewport({ scale: (width / base.width) * sharp });
        el.width = Math.floor(viewport.width); el.height = Math.floor(viewport.height);
        task = page.render({ canvasContext: el.getContext('2d')!, viewport });
        await task.promise;
        if (live) setFailed(false);
      } catch (err) { if (live && (err as Error).name !== 'RenderingCancelledException') setFailed(true); }
    })();
    return () => { live = false; task?.cancel(); el.width = 0; el.height = 0; };
  }, [near, pdf, n, width]);
  return (
    <div ref={box} data-page={n} className="relative scroll-mt-3 overflow-hidden bg-white shadow-sm ring-1 ring-slate-200" style={{ width, height: Math.round(width * (own ?? ratio)) }}>
      <canvas ref={canvas} aria-hidden className="h-full w-full" />
      {failed && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-slate-600">{t('This page could not be shown.')}</p>}
      <div className="sr-only"><h3>{t('Page {n}', { n })}</h3>{lines?.map((l, i) => <p key={i}>{l}</p>)}</div>
    </div>
  );
}
