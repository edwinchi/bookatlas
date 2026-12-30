import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ReaderReportsQueue } from './ReaderReportsQueue';
import { BookUp, CheckCircle2, ClipboardList, ExternalLink, Loader2, Plus, Sparkles } from 'lucide-react';
import { EBOOK_REQUIREMENTS, PRINT_REQUIREMENTS, AMAZON_PRINT_REQUIREMENTS, LULU_PRINT_REQUIREMENTS, HARDCOPY_HELP, type PaperId, type Requirement, type TrimSizeId } from '@workspace/bookatlas-catalog/publishing';
import { useAccount } from '../../auth/AuthContext';
import { AUDIOBOOK_ID } from '../../auth/navigation';
import { EbookApiError, saveBlob, useEbookApi, type FeedbackOverview, type Submission } from './ebookApi';
import { AuthorSalesDashboard } from './AuthorSalesDashboard';
import { SocialKit } from './SocialKit';
import { AuthorInsights } from './AuthorInsights';
import { ServicesOverview } from './ServicesOverview';
import { PublishingGuides } from './PublishingGuides';
import { AuthorHub } from './AuthorHub';
import { NarrationPanel } from './NarrationPanel';
import { NarrationQueue } from './NarrationQueue';
import { RecommendBooks } from './RecommendBooks';
import { FreeClassics } from './FreeClassics';
import { EditBookTextButton } from './BookTextEditor';
import { AdminGuide } from './AdminGuide';
import { EnquiriesInbox } from './EnquiriesInbox';
import { SubmissionForm } from './SubmissionForm';
import { SubmissionCard } from './SubmissionCard';
import { FeedImport } from './FeedImport';
import { PrintCalculator } from './PrintCalculator';
import { REQUIREMENTS_EVENT, takeRequestedRequirements, type RequirementsTab } from '../../utils/requirementsLink';
import { useT } from '../../i18n';

const Checklist: React.FC<{ items: Requirement[] }> = ({ items }) => {
  const { t } = useT();
  return (
  <ul className="space-y-2.5">
    {items.map((r) => (
      <li key={r.id} className="text-sm">
        <span className="flex items-center gap-2 font-semibold text-slate-900">
          {t(r.label)}
          {r.automatic && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">{t('Checked for you')}</span>}
        </span>
        <span className="block text-xs leading-relaxed text-slate-600">{t(r.detail)}</span>
      </li>
    ))}
  </ul>
  );
};

/** Store feedback: each rejection message teaches the checks (admins only). */
const StoreFeedback: React.FC<{ api: ReturnType<typeof useEbookApi> }> = ({ api }) => {
  const [overview, setOverview] = useState<FeedbackOverview | null>(null);
  const [store, setStore] = useState('Lulu');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const { t } = useT();
  const load = useCallback(() => { api.feedback().then(setOverview).catch(() => setOverview(null)); }, []);
  useEffect(load, [load]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await api.addFeedback(store, message);
    setResult(saved.matched_rules.length ? t('Matched: {rules}. Future books are now blocked on this.', { rules: saved.matched_rules.join(', ') }) : t('No rule answers this yet; it is queued as a new rule to build.'));
    setMessage('');
    load();
  };
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-slate-900"><Sparkles className="h-5 w-5 text-amber-500" aria-hidden />{t('Learn from store feedback')}</h2>
      <p className="mt-1 text-xs text-slate-600">{t('Paste a rejection message from Lulu, KDP or another store. Known issues become blocking checks; new ones are queued for a new rule.')}</p>
      <form onSubmit={submit} className="mt-3 space-y-2">
        <input aria-label={t('Store')} value={store} onChange={(e) => setStore(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <textarea aria-label={t('Store message')} value={message} onChange={(e) => setMessage(e.target.value)} className="min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder={t('Copyright year mismatch ~ …')} />
        <button type="submit" disabled={!message.trim()} className="rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{t('Record feedback')}</button>
        {result && <p className="text-xs text-slate-700" aria-live="polite">{result}</p>}
      </form>
      {overview && (
        <div className="mt-4 space-y-3">
          <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
            {overview.rules.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5">
                <span className="text-slate-700">{r.title}{r.automaticFix && <span className="text-emerald-700">{t(' · auto-fix')}</span>}</span>
                <span className={r.blocking ? 'font-bold text-rose-700' : 'text-slate-400'}>{r.storeRejections ? t('{n}× rejected', { n: r.storeRejections }) : '—'}</span>
              </li>
            ))}
          </ul>
          {overview.needsNewRule.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('Needs a new rule')}</h3>
              <ul className="mt-1 space-y-1 text-xs text-slate-700">
                {overview.needsNewRule.map((f) => <li key={f.id}><b>{f.store}:</b> {f.message}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export const EbookPublishing: React.FC = () => {
  const { account } = useAccount();
  const api = useEbookApi();
  const { t } = useT();
  const isAdmin = account?.role === 'admin';
  const [submissions, setSubmissions] = useState<Submission[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [mode, setMode] = useState<{ kind: 'new' } | { kind: 'edit'; submission: Submission } | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [problem, setProblem] = useState<{ message: string; fields?: Record<string, string> } | null>(null);
  const [scope, setScope] = useState<RequirementsTab>('ebook');
  // A menu asked for one of the guides (Products → Printed books): open that tab and bring it into view.
  const requirementsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const open = () => {
      const tab = takeRequestedRequirements();
      if (!tab) return;
      setScope(tab);
      requestAnimationFrame(() => requestAnimationFrame(() => requirementsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
    };
    open();
    window.addEventListener(REQUIREMENTS_EVENT, open);
    return () => window.removeEventListener(REQUIREMENTS_EVENT, open);
  }, []);
  // The audiobook-ready email's button (?audiobook=<book id>): that book's price box opens and scrolls into view.
  const [priceBook, setPriceBook] = useState<string | null>(() => {
    const id = new URLSearchParams(window.location.search).get('audiobook') ?? '';
    return AUDIOBOOK_ID.test(id) ? id : null;
  });
  // Someone already typing or clicking elsewhere keeps their place: the box is prepared, but the page does not jump.
  const busyElsewhere = useRef(false);
  useEffect(() => {
    if (!priceBook) return;
    const mark = () => { busyElsewhere.current = true; };
    window.addEventListener('input', mark);
    window.addEventListener('click', mark);
    return () => { window.removeEventListener('input', mark); window.removeEventListener('click', mark); };
  }, [priceBook]);
  /** Handled: a reload no longer asks. Returns whether the page may move to the box. */
  const priceAsked = () => {
    const params = new URLSearchParams(window.location.search);
    params.delete('audiobook');
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`);
    setPriceBook(null);
    return !busyElsewhere.current;
  };
  /** The book in the store behind a submission; a new version in progress belongs to the book it will replace. */
  const liveBook = (s: Submission) => (s.status === 'published' ? s.bookId : s.replacesBookId);
  const priceCard = priceBook ? submissions?.find((s) => liveBook(s) === priceBook)?.id : undefined;
  const [calc, setCalc] = useState<{ trimSize: TrimSizeId; paper: PaperId; pageCount: number }>({ trimSize: '6x9', paper: 'cream', pageCount: 300 });

  const load = useCallback(() => {
    api.list().then(setSubmissions).catch((e) => setProblem({ message: e.message }));
  }, []);
  useEffect(() => {
    load();
    fetch('/api/categories').then((r) => r.json()).then((d) => setCategories(d.allCategories ?? [])).catch(() => undefined);
  }, [load]);
  // Coming back to the tab shows the current state (another tab or an admin may have changed it).
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') load(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [load]);
  // Validation runs in the background worker; refresh while anything is in flight.
  useEffect(() => {
    if (!submissions?.some((s) => s.status === 'checking' || s.status === 'preparing')) return;
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [submissions, load]);

  const replace = (next: Submission) => setSubmissions((list) => [next, ...(list ?? []).filter((s) => s.id !== next.id)]);
  const handle = async (task: () => Promise<Submission>) => {
    setBusy(true); setProblem(null);
    try { replace(await task()); setMode(null); }
    catch (e) {
      setProblem(e instanceof EbookApiError ? { message: e.message, fields: e.fields } : { message: t('Something went wrong. Please retry.') });
      // A conflict means this page is out of date (for example, the book was published meanwhile).
      if (e instanceof EbookApiError && e.status === 409) load();
    }
    finally { setBusy(false); setProgress(null); }
  };

  // The form opens at the top of the page: bring it into view (the buttons that open it are further down).
  const formRef = useRef<HTMLElement>(null);
  const modeKey = mode ? (mode.kind === 'edit' ? mode.submission.id : 'new') : null;
  useEffect(() => {
    if (!modeKey) return;
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      formRef.current?.querySelector<HTMLElement>('#ebook-form-title')?.focus({ preventScroll: true });
    });
  }, [modeKey]);

  return (
    <div className="space-y-8">
      <header className="rounded-3xl bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900 p-6 text-white sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">{t('Publish your eBook')}</p>
        <h1 className="mt-3 font-serif text-3xl font-bold sm:text-4xl">{t('Upload your EPUB, Word or PDF. We make it store-ready.')}</h1>
        <p className="mt-3 max-w-2xl text-sm text-indigo-100">
          {t('Tell us about your book and upload your manuscript. Word and PDF files are converted to EPUB right in your browser, with the cover taken from your book. BooksAtlas fixes what stores reject (covers with a back panel, copyright mismatches, old EPUB versions, restricted fonts), validates it with the official EPUBCheck, and puts it on sale once reviewed.')}
        </p>
        {!mode && (
          <button type="button" onClick={() => setMode({ kind: 'new' })} className="mt-6 inline-flex items-center gap-2 rounded-full bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300">
            <Plus className="h-4 w-4" aria-hidden />{t('New eBook')}
          </button>
        )}
      </header>

      {!mode && <AuthorHub api={api} submissions={submissions} onShowBooks={() => document.getElementById('your-ebooks')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />}

      {!mode && <PublishingGuides />}

      {!mode && <ServicesOverview />}

      {priceBook && submissions && !priceCard && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{t('That audiobook belongs to another account. Sign in with the email address you published the book with to set its price.')}</p>
      )}

      {problem && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{problem.message}</p>}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          {mode && (
            <section ref={formRef} aria-labelledby="ebook-form-title" className="scroll-mt-40 rounded-2xl border border-indigo-300 bg-white p-5 shadow-sm ring-2 ring-indigo-100 sm:p-6">
              <h2 id="ebook-form-title" tabIndex={-1} className="mb-4 flex items-center gap-2 font-serif text-xl font-bold text-slate-900 focus:outline-none"><BookUp className="h-5 w-5 text-indigo-600" aria-hidden />{mode.kind === 'new' ? t('New eBook') : mode.submission.status === 'published' ? t('New version of {title}', { title: mode.submission.intake.title }) : t('Edit {title}', { title: mode.submission.intake.title })}</h2>
              <SubmissionForm
                key={mode.kind === 'edit' ? mode.submission.id : 'new'}
                suggest={(body) => api.suggestMetadata(body)}
                prepared={mode.kind === 'edit' && mode.submission.report ? { cover: mode.submission.report.cover, findings: { errors: mode.submission.report.summary.errors, warnings: mode.submission.report.summary.warnings } } : undefined}
                categories={categories}
                initial={mode.kind === 'edit' ? mode.submission.intake : undefined}
                serverErrors={problem?.fields}
                progress={progress}
                busy={busy}
                fileRequired={mode.kind === 'new' || ['uploading', 'published', 'rejected'].includes(mode.submission.status)}
                onCancel={() => setMode(null)}
                onSubmit={(intake, file) => {
                  const onProgress = (done: number, total: number) => setProgress({ done, total });
                  return handle(() => mode.kind === 'new' ? api.submit(intake, file!, onProgress)
                    : mode.submission.status === 'published' ? api.newVersion(mode.submission.id, intake, file!, onProgress)
                    : file ? api.reupload(mode.submission.id, intake, file, onProgress)
                      : api.updateIntake(mode.submission.id, intake));
                }}
              />
            </section>
          )}

          {/* Sales of the signed-in author's own published books (cycle 3). */}
          {submissions?.some((s) => s.status === 'published') && <AuthorSalesDashboard api={api} />}
          {/* How readers read the author's books (phase 9): aggregates only. */}
          {submissions?.some((s) => s.status === 'published') && <AuthorInsights api={api} />}
          {/* Social media kit (TASK-0021): shows itself only when switched on and there is a published book. */}
          {!mode && <SocialKit api={api} />}

          {/* Recommended books (2026-12-04): in the wide column, the form needs the room. */}
          {isAdmin && <RecommendBooks api={api} categories={categories} />}
          {isAdmin && <FreeClassics api={api} />}

          <section id="your-ebooks" className="space-y-4 scroll-mt-40">
            <h2 className="font-serif text-xl font-bold text-slate-900">{isAdmin ? t('All submissions') : t('Your eBooks')}</h2>
            {!submissions ? <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t('Loading…')}</p>
              : !submissions.length ? <p className="text-sm text-slate-500">{t('No eBooks yet. Start with “New eBook”.')}</p>
                : submissions.map((s) => (
                  <SubmissionCard key={s.id} submission={s} isAdmin={isAdmin}
                    onDownload={async (file) => saveBlob(await api.download(s.id, file), file === 'epub' ? (s.upload?.fileName ?? 'book.epub').replace(/\.epub$/i, '-prepared.epub') : `${s.intake.title}-cover.jpg`)}
                    onEdit={() => setMode({ kind: 'edit', submission: s })}
                    onPrintLinks={async (links) => handle(() => api.setPrintLinks(s.id, links))}
                    onPrice={async (price) => handle(() => api.setPrice(s.id, price))}
                    onReadiness={() => api.readiness(s.id)}
                    onCover={async (fix) => handle(() => fix === 'enlarge' ? api.enlargeCover(s.id)
                      : fix === 'original' ? api.originalCover(s.id) : api.replaceCover(s.id, fix.upload))}
                    onPublish={async () => handle(() => api.publish(s.id))}
                    onReject={async (reason) => handle(() => api.reject(s.id, reason))}
                    extra={<>
                      {s.status === 'published' && s.bookId && <EditBookTextButton api={api} bookId={s.bookId} title={s.intake.title} />}
                      {liveBook(s) && <NarrationPanel api={api} bookId={liveBook(s)!} title={s.intake.title} askPrice={s.id === priceCard} onPriceAsked={priceAsked} />}
                    </>}
                  />
                ))}
          </section>
        </div>

        <aside className="space-y-6">
          <section ref={requirementsRef} id="book-requirements" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-slate-900"><ClipboardList className="h-5 w-5 text-indigo-600" aria-hidden />{t('What a complete book needs')}</h2>
            <div role="tablist" className="mt-3 inline-flex flex-wrap rounded-2xl bg-slate-100 p-1 text-xs font-semibold">
              {(['ebook', 'print', 'amazon', 'lulu'] as const).map((s) => (
                <button key={s} role="tab" aria-selected={scope === s} type="button" onClick={() => setScope(s)}
                  className={`rounded-full px-3 py-1 ${scope === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>{s === 'ebook' ? t('eBook') : s === 'print' ? t('Print') : s === 'amazon' ? t('Amazon print') : t('Lulu print')}</button>
              ))}
            </div>
            {scope === 'amazon' && <p className="mt-3 text-xs text-slate-600">{t('To sell the print edition on Amazon, publish it yourself on Amazon KDP. These are the steps and KDP\'s file rules.')}</p>}
            {scope === 'lulu' && <p className="mt-3 text-xs text-slate-600">{t('To sell the print edition through Lulu (its bookstore, your own site or retailers), publish it yourself on lulu.com. These are the steps; the same print-ready files work on KDP and Lulu.')}</p>}
            <div className="mt-4"><Checklist items={scope === 'ebook' ? EBOOK_REQUIREMENTS : scope === 'print' ? PRINT_REQUIREMENTS : scope === 'amazon' ? AMAZON_PRINT_REQUIREMENTS : LULU_PRINT_REQUIREMENTS} /></div>
            {(scope === 'amazon' || scope === 'lulu' || scope === 'print') && (
              <div className="mt-4 rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-bold text-slate-900">{t('Official help')}</p>
                <ul className="mt-1.5 space-y-1">
                  {HARDCOPY_HELP.filter((h) => scope === 'print' || h.store === scope).map((h) => (
                    <li key={h.href}><a href={h.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">{t(h.label)}<ExternalLink className="h-3 w-3" aria-hidden /></a></li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-4 flex items-start gap-2 text-xs text-slate-500"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden />{t('“Checked for you” items are verified, and fixed where possible, after upload.')}</p>
          </section>
          {scope !== 'ebook' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-serif text-lg font-bold text-slate-900">{t('Print cover calculator')}</h2>
              <div className="mt-3"><PrintCalculator {...calc} onChange={setCalc} /></div>
            </section>
          )}
          {isAdmin && <EnquiriesInbox />}
          {isAdmin && <AdminGuide />}
          {isAdmin && <NarrationQueue api={api} />}
          {isAdmin && <ReaderReportsQueue api={api} />}
          {isAdmin && <StoreFeedback api={api} />}
          {isAdmin && <FeedImport />}
        </aside>
      </div>
    </div>
  );
};
