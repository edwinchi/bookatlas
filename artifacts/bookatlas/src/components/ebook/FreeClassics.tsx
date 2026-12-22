import React, { useEffect, useRef, useState } from 'react';
import { Library, Loader2 } from 'lucide-react';
import { useEbookApi } from './ebookApi';
import { useT } from '../../i18n';

type Failed = { gutenberg: number; title: string; reason: string };

/**
 * Free classics (owner request 2026-12-22): public-domain books BooksAtlas hosts in its reader, free to read. The list
 * ships with the code (lib/bookatlas-catalog freeClassics.ts); this panel imports the books not yet in the store, a
 * few per request, until none are left. Imported books sort after every other book, so the owner's stay first.
 */
export function FreeClassics({ api }: { api: ReturnType<typeof useEbookApi> }) {
  const { t } = useT();
  const [status, setStatus] = useState<{ total: number; imported: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const [failed, setFailed] = useState<Failed[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<{ title: string; percent: number } | null>(null);
  const stop = useRef(false);

  const refresh = () => api.classicsStatus().then((s) => setStatus({ total: s.total, imported: s.imported })).catch((err) => setError(err instanceof Error ? err.message : t('The status could not be loaded.')));
  useEffect(() => { void refresh(); return () => { stop.current = true; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async () => {
    // A new run tries the books that failed before again (most failures are slow downloads from Project Gutenberg).
    // Within a run, books that fail are tried once more at the end, after all the others.
    setRunning(true); setError(null); setFailed([]); stop.current = false;
    try {
      let failedNow: Failed[] = [];
      const lastReceived: Record<number, number> = {};
      let stalled = 0;
      for (let pass = 1; pass <= 2; pass++) {
        const retry = new Set(failedNow.map((f) => f.gutenberg));
        // Pass 1: every book not yet in the store. Pass 2: only the ones that failed in pass 1.
        const skip: number[] = pass === 1 ? [] : (await api.classicsStatus()).missing.map((m) => m.gutenberg).filter((g) => !retry.has(g));
        failedNow = [];
        // Each request imports up to three books; keep going until nothing is left or every remaining book failed.
        for (;;) {
          if (stop.current) break;
          const r = await api.importClassics(skip);
          setDone((d) => [...d, ...r.imported.map((b) => b.title)]);
          setStatus((s) => (s ? { ...s, imported: s.imported + r.imported.length } : s));
          if (r.failed.length) { failedNow = [...failedNow, ...r.failed]; skip.push(...r.failed.map((b) => b.gutenberg)); }
          // A slow download continues over several requests; one that stops moving for three requests counts as failed.
          if (r.pending) {
            const { gutenberg, title, received, total } = r.pending;
            setDownloading({ title, percent: total ? Math.floor((received / total) * 100) : 0 });
            stalled = lastReceived[gutenberg] === received ? stalled + 1 : 0;
            lastReceived[gutenberg] = received;
            if (stalled >= 3) {
              failedNow = [...failedNow, { gutenberg, title, reason: t('The download from Project Gutenberg stopped. Try again later.') }];
              skip.push(gutenberg); stalled = 0;
            }
          } else setDownloading(null);
          if (!r.remaining || (!r.imported.length && !r.failed.length && !r.pending)) break;
        }
        if (stop.current || !failedNow.length) break;
      }
      setFailed(failedNow);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('The import stopped. Start it again to continue.'));
    } finally {
      setRunning(false); setDownloading(null);
      void refresh();
    }
  };

  const left = status ? status.total - status.imported : 0;
  const share = status && status.total ? Math.round((status.imported / status.total) * 100) : 0;
  const latest = done[done.length - 1];
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="free-classics-title">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700" aria-hidden="true">
            <Library className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="free-classics-title" className="text-base font-bold text-slate-900">{t('Free classics')}</h3>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800">{t('Public domain')}</span>
            </div>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
              {t('Classic books from Project Gutenberg, free to read in the BooksAtlas reader. Every author and translator died in 1955 or earlier. They always appear after your own books.')}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          {running && (
            <button
              type="button"
              onClick={() => { stop.current = true; }}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"
            >
              {t('Pause')}
            </button>
          )}
          <button
            type="button"
            onClick={() => void run()}
            disabled={running || !status || left === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-emerald-700/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            {running && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {running ? t('Importing…') : left === 0 && status ? t('All books imported') : t('Import {count} books', { count: left })}
          </button>
        </div>
      </div>

      {status && (
        <div className="border-t border-slate-100 px-5 py-4">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold text-slate-800" data-testid="classics-status">
              {t('{imported} of {total} books in the store', { imported: status.imported, total: status.total })}
            </span>
            <span className="tabular-nums text-slate-500">{share}%</span>
          </div>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-label={t('Books in the store')}
            aria-valuemin={0}
            aria-valuemax={status.total}
            aria-valuenow={status.imported}
          >
            <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-500" style={{ width: `${share}%` }} />
          </div>

          {running && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3" aria-live="polite">
              {downloading ? (
                <>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-slate-700">
                      <span className="font-semibold text-slate-900">{t('Downloading')}</span> {downloading.title}
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-500">{downloading.percent}%</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                    <div className="h-full rounded-full bg-sky-600 transition-[width] duration-500" style={{ width: `${downloading.percent}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">{t('Project Gutenberg’s download server is slow at the moment, so larger books can take a minute or two.')}</p>
                </>
              ) : (
                <p className="flex items-center gap-2 text-sm text-slate-700">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-700" aria-hidden="true" />
                  {latest ? t('Added {title}. Preparing the next books…', { title: latest }) : t('Preparing the next books…')}
                </p>
              )}
              <p className="mt-2 text-xs text-slate-500">{t('Keep this page open until the import finishes. You can pause at any time and continue later.')}</p>
            </div>
          )}

          {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

          {(done.length > 0 || failed.length > 0) && (
            <div className="mt-4 grid gap-2">
              {done.length > 0 && (
                <details className="group rounded-lg border border-slate-200 px-3 py-2 text-sm">
                  <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-slate-800">
                    {t('Added this session')}
                    <span className="rounded-full bg-emerald-50 px-2 text-xs font-semibold tabular-nums text-emerald-800">{done.length}</span>
                  </summary>
                  <ul className="mt-2 grid gap-1 text-slate-700 sm:grid-cols-2">{done.map((title) => <li key={title} className="truncate">{title}</li>)}</ul>
                </details>
              )}
              {failed.length > 0 && (
                <details open className="rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-sm">
                  <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-amber-900">
                    {t('Not imported yet')}
                    <span className="rounded-full bg-amber-100 px-2 text-xs font-semibold tabular-nums text-amber-900">{failed.length}</span>
                  </summary>
                  <ul className="mt-2 grid gap-1.5 text-slate-700">
                    {failed.map((f) => <li key={f.gutenberg}><span className="font-medium text-slate-900">{f.title}</span> <span className="text-slate-500">· {f.reason}</span></li>)}
                  </ul>
                  <p className="mt-2 text-xs text-slate-500">{t('Click Import again later to retry these.')}</p>
                </details>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
