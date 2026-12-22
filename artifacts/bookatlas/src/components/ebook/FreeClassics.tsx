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
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="free-classics-title">
      <h3 id="free-classics-title" className="flex items-center gap-2 text-base font-bold text-slate-900">
        <Library className="h-5 w-5 text-emerald-700" /> {t('Free classics')}
      </h3>
      <p className="mt-1 text-sm text-slate-600">
        {t('Public-domain books from Project Gutenberg, hosted in the BooksAtlas reader and free to read. Only books whose authors and translators all died in 1955 or earlier are included. They always appear after your own books.')}
      </p>
      {status && (
        <p className="mt-3 text-sm font-semibold text-slate-800" data-testid="classics-status">
          {t('{imported} of {total} books are in the store.', { imported: status.imported, total: status.total })}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void run()}
          disabled={running || !status || left === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          {running && <Loader2 className="h-4 w-4 animate-spin" />}
          {running ? t('Importing…') : left === 0 && status ? t('All books imported') : t('Import {count} books', { count: left })}
        </button>
        {running && (
          <button type="button" onClick={() => { stop.current = true; }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            {t('Stop after these')}
          </button>
        )}
      </div>
      {running && <p className="mt-2 text-xs text-slate-500">{t('Keep this page open. Each book takes a few seconds.')}</p>}
      {downloading && (
        <p className="mt-1 text-xs text-slate-600" aria-live="polite">
          {t('Downloading {title}: {percent}% (Project Gutenberg is slow at the moment)', { title: downloading.title, percent: downloading.percent })}
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {done.length > 0 && (
        <details className="mt-3 text-sm text-slate-700">
          <summary className="cursor-pointer font-semibold">{t('Imported now: {count}', { count: done.length })}</summary>
          <ul className="mt-1 list-disc ps-5">{done.map((title) => <li key={title}>{title}</li>)}</ul>
        </details>
      )}
      {failed.length > 0 && (
        <div className="mt-3 text-sm">
          <p className="font-semibold text-amber-800">{t('Not imported: {count}', { count: failed.length })}</p>
          <ul className="mt-1 list-disc ps-5 text-slate-700">{failed.map((f) => <li key={f.gutenberg}>{f.title}: {f.reason}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
