import React, { useEffect, useState } from 'react';
import { Headphones, Loader2, RefreshCw } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../ui/alert-dialog';
import { ProgressBar } from './ManuscriptPicker';
import type { useEbookApi } from './ebookApi';
import { useT, LOCALES } from '../../i18n';
import { tk } from '../../i18n/core';

type Row = Awaited<ReturnType<ReturnType<typeof useEbookApi>['narrations']>>[number];
const LABEL: Record<Row['status'], string> = {
  awaiting_payment: tk('Waiting for payment'), paid: tk('Paid: approve or decline'), approved: tk('Approved'), running: tk('Narrating'), done: tk('Done'),
  failed: tk('Stopped after errors'), declined: tk('Declined'), refunded: tk('Declined and refunded'),
};

/** Administrators approve paid narration orders (Gemini spending starts only then), decline with a refund, or resume. */
export function NarrationQueue({ api }: { api: ReturnType<typeof useEbookApi> }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<{ row: Row; decision: 'approve' | 'decline' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { t, lang } = useT();
  // The browser's own format in English (as the site always showed), the language's format otherwise.
  const loc = lang === 'en' ? undefined : LOCALES[lang];
  const euro = (cents: number) => new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR' }).format(cents / 100);
  const usd = (micros: number) => (loc ? new Intl.NumberFormat(loc, { style: 'currency', currency: 'USD' }).format(micros / 1_000_000) : `US$${(micros / 1_000_000).toFixed(2)}`);
  const load = () => api.narrations().then(setRows).catch(() => setError(t('Narration orders could not be loaded.')));
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!rows?.some((r) => r.status === 'approved' || r.status === 'running')) return;
    const timer = setInterval(() => void load(), 15_000);
    return () => clearInterval(timer);
  }, [rows]);

  const act = async (row: Row, decision: 'approve' | 'decline' | 'resume') => {
    setBusy(row.id); setError('');
    try { await api.decideNarration(row.id, decision); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : t('The decision could not be saved.')); }
    finally { setBusy(null); setConfirm(null); }
  };
  const open = rows?.filter((r) => !['declined', 'refunded', 'awaiting_payment'].includes(r.status)) ?? [];
  // A book being recorded again (2026-12-22): its finished audiobook stays live until the new one is done.
  const recording = new Set(open.filter((r) => r.status === 'approved' || r.status === 'running').map((r) => r.bookId));
  const supersededIds = new Set(open.filter((r) => r.status === 'done' && recording.has(r.bookId)).map((r) => r.id));
  const hm = (sec: number) => { const m = Math.round(sec / 60); return m >= 60 ? t('{h} h {m} min', { h: Math.floor(m / 60), m: m % 60 }) : t('{m} min', { m }); };
  /** Recorded on the owner's computer with the free voice: nothing is paid or spent. */
  const isFree = (r: Row) => !r.priceCents && !r.estimateMicros && !r.spentMicros;

  return (
    <section aria-labelledby="narration-queue" className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="narration-queue" className="flex min-w-0 items-center gap-2 font-serif text-lg font-bold text-slate-900"><Headphones className="h-5 w-5 text-amber-600" aria-hidden />{t('Audiobook narration orders')}</h2>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"><RefreshCw className="h-3.5 w-3.5" aria-hidden />{t('Refresh')}</button>
      </div>
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      {!rows ? <p className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />{t('Loading…')}</p>
        : !open.length ? <p className="text-xs text-slate-500">{t('No narration orders to handle.')}</p>
          : <ul className="space-y-2">{open.map((r) => (
            <li key={r.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{r.title} · {r.voice}</p>
                  <p className="text-slate-500">{isFree(r)
                    ? t('{words} words · free voice on your computer', { words: r.words.toLocaleString(loc) })
                    : <>{t('{words} words · paid {price} · Gemini estimate {estimate}', { words: r.words.toLocaleString(loc), price: euro(r.priceCents), estimate: usd(r.estimateMicros) })}{r.spentMicros ? t(' · spent {amount}', { amount: usd(r.spentMicros) }) : ''}</>}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 font-semibold ${supersededIds.has(r.id) ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{supersededIds.has(r.id) ? t('Live until the new recording is finished') : t(LABEL[r.status])}</span>
              </div>
              {(r.status === 'approved' || r.status === 'running') && <>
                <ProgressBar value={r.total ? (r.done / r.total) * 100 : 0} label={t('Part {n} of {total} · {percent}%', { n: r.done, total: r.total, percent: r.total ? Math.floor((r.done / r.total) * 100) : 0 })} />
                {r.done > 0 && <p className="text-slate-500">{t('{recorded} of audio recorded, about {total} in all', { recorded: hm(r.seconds), total: hm((r.seconds / r.done) * r.total) })}</p>}
              </>}
              {r.error && <p className={r.status === 'running' ? 'text-amber-800' : 'text-rose-700'}>{r.error}</p>}
              <div className="flex flex-wrap gap-2">
                {r.status === 'paid' && <>
                  <button type="button" disabled={busy === r.id} onClick={() => setConfirm({ row: r, decision: 'approve' })} className="rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer">{t('Approve and narrate')}</button>
                  <button type="button" disabled={busy === r.id} onClick={() => setConfirm({ row: r, decision: 'decline' })} className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer">{t('Decline and refund')}</button>
                </>}
                {r.status === 'failed' && <>
                  <button type="button" disabled={busy === r.id} onClick={() => void act(r, 'resume')} className="rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer">{t('Resume')}</button>
                  <button type="button" disabled={busy === r.id} onClick={() => setConfirm({ row: r, decision: 'decline' })} className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer">{t('Stop and refund')}</button>
                </>}
              </div>
            </li>
          ))}</ul>}

      <AlertDialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <AlertDialogContent className="max-w-md rounded-2xl">
          {confirm && <>
            <AlertDialogHeader>
              <AlertDialogTitle className="font-serif">{confirm.decision === 'approve' ? t('Start the narration?') : t('Decline and refund?')}</AlertDialogTitle>
              <AlertDialogDescription>
                {confirm.decision === 'approve'
                  ? t('{title} ({words} words) will be narrated with {voice}. Gemini cost: about {estimate}, never more than {max}. It runs in the background, part by part.', { title: confirm.row.title, words: confirm.row.words.toLocaleString(loc), voice: confirm.row.voice, estimate: usd(confirm.row.estimateMicros), max: usd(Math.ceil(confirm.row.estimateMicros * 1.5)) })
                  : t('The author is refunded {price} in full through Stripe. Parts narrated so far are kept but not published.', { price: euro(confirm.row.priceCents) })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('Cancel')}</AlertDialogCancel>
              <AlertDialogAction className={confirm.decision === 'approve' ? '' : 'bg-rose-600 hover:bg-rose-500'} onClick={() => void act(confirm.row, confirm.decision)}>
                {confirm.decision === 'approve' ? t('Approve and narrate') : t('Decline and refund')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>}
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
