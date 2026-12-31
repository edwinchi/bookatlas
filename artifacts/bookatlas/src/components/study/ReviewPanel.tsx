import React from 'react';
import { RefreshCw } from 'lucide-react';
import type { StudyLevel, StudySubject } from '@workspace/bookatlas-catalog/study';
import { useT } from '../../i18n';
import { Heading, Loading, Problem, btn, card, field, message, primary, quiet, type PanelProps } from './parts';
import { KIND_NAME, LEVEL_NAME, REASON_NAME, RIGHTS_NAME, SUBJECT_NAME } from './studyData';
import type { ReviewQueue } from './useStudyApi';

/** The administrator's desk: new files and links, reports, and the automatic checks of the official sites. */
export function ReviewPanel({ api }: Pick<PanelProps, 'api'>) {
  const { t, tn, formatDate } = useT();
  const [queue, setQueue] = React.useState<ReviewQueue | null>(null);
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState('');
  const [result, setResult] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const load = React.useCallback(() => api.review().then((q) => { setQueue(q); setError(''); }).catch((e) => setError(message(e))), [api]);
  React.useEffect(() => { void load(); }, [load]);
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); await load(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  const read = (id: string) => void act(async () => {
    const url = URL.createObjectURL(new Blob([(await api.itemFile(id)) as BlobPart], { type: 'application/pdf' }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  });
  const buttons = (kind: 'item' | 'post', id: string, yes: string, no: string) => (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} className={primary} onClick={() => void act(() => api.decide(kind, id, 'publish'))}>{yes}</button>
      <button type="button" disabled={busy} className={quiet} onClick={() => void act(() => api.decide(kind, id, 'reject', notes[id] ?? ''))}>{no}</button>
      {kind === 'item' && <input aria-label={t('Reason (shown to the member)')} placeholder={t('Reason (shown to the member)')} maxLength={300} value={notes[id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [id]: e.target.value }))} className={`${field} min-w-0 flex-1 basis-56`} />}
    </div>
  );
  return (
    <div>
      <Heading title={t('study::Review')}>{t('Nothing shared by members is visible until you place it.')}</Heading>
      <Problem text={error} retry={() => void load()} />
      {!queue ? !error && <Loading /> : (
        <div className="space-y-8">
          <section><h3 className="mb-3 font-bold text-slate-900">{tn(queue.pending.length, '{n} new item', '{n} new items')}</h3>
            <ul className="space-y-3">{queue.pending.map((i) => (
              <li key={i.id} className={card}>
                <p className="text-xs text-slate-600">{[t(KIND_NAME[i.kind]), t(LEVEL_NAME[i.level as StudyLevel] ?? i.level), t(SUBJECT_NAME[i.subject as StudySubject] ?? i.subject), i.year, i.name].filter(Boolean).join(' · ')}</p>
                <h4 className="font-bold text-slate-900">{i.title}</h4>
                {i.description && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{i.description}</p>}
                {i.rights && <p className="mt-1 text-sm text-slate-700">{t('Right to share: {reason}', { reason: t(RIGHTS_NAME[i.rights]) })}</p>}
                <p className="mt-1">{i.url && <a href={i.url} target="_blank" rel="noreferrer" className="break-all text-sm font-semibold text-indigo-700 underline">{i.url}</a>}{i.file && <button type="button" onClick={() => read(i.id)} className={`${btn} -ml-2 px-2 text-indigo-700`}>{i.file}</button>}</p>
                {buttons('item', i.id, t('Place it'), t('Do not place'))}
              </li>
            ))}</ul>
          </section>
          <section><h3 className="mb-3 font-bold text-slate-900">{tn(queue.reported.length, '{n} report', '{n} reports')}</h3>
            <ul className="space-y-3">{queue.reported.map((r) => (
              <li key={r.id} className={card}>
                <p className="text-xs font-semibold text-amber-800">{r.reasons.map((x) => t(REASON_NAME[x] ?? x)).join(' · ')}{r.hidden && ` · ${t('hidden')}`}</p>
                <h4 className="font-bold text-slate-900">{r.title}</h4><p className="mt-1 whitespace-pre-line text-sm text-slate-700">{r.text}</p>
                {r.url && <a href={r.url} target="_blank" rel="noreferrer" className="break-all text-sm font-semibold text-indigo-700 underline">{r.url}</a>}
                {r.file && <button type="button" onClick={() => read(r.id)} className={`${btn} -ml-2 px-2 text-indigo-700`}>{r.file}</button>}
                {buttons(r.kind, r.id, t('It is fine, keep it'), t('Take it down'))}
              </li>
            ))}</ul>
          </section>
          <section className={card} data-testid="source-checks">
            <h3 className="font-bold text-slate-900">{t('Official sites, checked automatically')}</h3>
            <p className="mt-1 text-sm text-slate-600">{t('Every day a part is checked, so everything is seen at least once a month. New papers and marking schemes appear by themselves.')}</p>
            <p className="mt-2 text-sm text-slate-800">{queue.checks.last ? t('Last check: {date}. {n} pages and links in all.', { date: formatDate(queue.checks.last, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), n: queue.checks.checked }) : t('No check has run yet.')}</p>
            <button type="button" disabled={busy} className={`${quiet} mt-3`} onClick={() => void act(async () => { const { result: r } = await api.checkNow(); setResult(t('{checked} checked, {changed} changed, {failed} did not answer, {waiting} still waiting.', r)); })}><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden />{t('Check now')}</button>
            <p role="status" className="mt-2 text-sm text-slate-700">{result}</p>
            {queue.checks.failed > 0 && <details className="mt-2 text-sm"><summary className="min-h-11 cursor-pointer py-3 font-semibold text-amber-800">{tn(queue.checks.failed, '{n} did not answer', '{n} did not answer')}</summary><ul className="space-y-1 break-all text-xs text-slate-700">{queue.checks.failing.map((f) => <li key={f.id}>{f.id} · {f.http ?? '–'} · {tn(f.fails, '{n} time', '{n} times')}</li>)}</ul></details>}
          </section>
        </div>
      )}
    </div>
  );
}
