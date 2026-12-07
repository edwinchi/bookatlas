import React, { useEffect, useState } from 'react';
import { Banknote, Download, ExternalLink, Globe2, Loader2, RefreshCw, Smartphone } from 'lucide-react';
import { useEbookApi, saveBlob, type PayoutOverview, type PayoutRun } from './ebookApi';
import { useConfirm } from '../ui/confirm';
import { useT, LOCALES } from '../../i18n';

/**
 * The owner's payout screen (step 12, 2026-12-06): what each author can be paid now, a payout run, the SEPA file
 * for the bank and the record of every payout. Bank payouts count as paid once the owner confirms the bank sent
 * them; mobile money payouts once pawaPay reports them completed; Wise payouts (US and Canada) once the owner has
 * approved and paid them in Wise and Wise reports them sent.
 */
export function PayoutsPanel() {
  const api = useEbookApi();
  const { t, lang } = useT();
  const { confirm, dialog } = useConfirm();
  const [data, setData] = useState<PayoutOverview | null>(null);
  const [run, setRun] = useState<PayoutRun | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const loc = lang === 'en' ? undefined : LOCALES[lang];
  const euro = (cents: number) => new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR' }).format(cents / 100);
  const date = (iso: string) => new Date(iso).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' });

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key); setError('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : t('Please retry.')); } finally { setBusy(''); }
  };
  const load = () => act('load', async () => setData(await api.payoutOverview()));
  useEffect(() => { void load(); }, []);

  const due = data?.authors.filter((a) => a.due) ?? [];
  const dueTotal = due.reduce((n, a) => n + a.availableCents, 0);
  const startRun = async () => {
    if (!(await confirm({ title: t('Pay {count} authors {total}?', { count: due.length, total: euro(dueTotal) }), body: t('Mobile money is sent through pawaPay at once. Bank payouts go into a SEPA file you upload to the bank.'), action: t('Start payout run') }))) return;
    await act('run', async () => { setRun(await api.runPayouts()); setData(await api.payoutOverview()); });
  };
  const download = (batchId: string) => act(`file-${batchId}`, async () => saveBlob(await api.sepaFile(batchId), `${batchId}.xml`));
  const markPaid = async (batchId: string) => {
    if (!(await confirm({ title: t('Has the bank carried out {batch}?', { batch: batchId }), body: t('Only confirm once the transfers have left the BooksAtlas account. The authors then see them as paid.'), action: t('Mark as paid') }))) return;
    await act(`paid-${batchId}`, async () => { await api.markBatchPaid(batchId); setData(await api.payoutOverview()); });
  };
  const markFailed = async (id: string) => {
    if (!(await confirm({ title: t('Mark this payout as not delivered?'), body: t('The amount returns to the author’s balance and is paid in the next run.'), action: t('Not delivered'), destructive: true }))) return;
    await act(`failed-${id}`, async () => { await api.markPayoutFailed(id, 'Returned by the bank'); setData(await api.payoutOverview()); });
  };
  const status: Record<string, string> = { pending: t('In the bank file'), sent: t('Sent to pawaPay'), paid: t('Paid'), failed: t('Not delivered') };
  const statusOf = (p: { method: string; status: string; provider_ref?: string | null }) => (p.method === 'wise' && p.status === 'pending' ? (p.provider_ref ? t('To approve in Wise') : t('Not created in Wise')) : p.method === 'wise' && p.status === 'sent' ? t('Wise is sending it') : status[p.status] ?? p.status);
  const btn = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-60 cursor-pointer';

  return (
    <section aria-labelledby="payouts-title" className="mb-6 space-y-4 rounded-3xl bg-slate-50 p-5 sm:p-6">
      {dialog}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="payouts-title" className="flex items-center gap-2 font-serif text-xl font-bold text-slate-900"><Banknote className="h-5 w-5 text-violet-600" aria-hidden />{t('Author payouts')}</h2>
        <button type="button" onClick={() => void load()} disabled={!!busy} className={`${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-100`}><RefreshCw className={`h-3.5 w-3.5 ${busy === 'load' ? 'animate-spin' : ''}`} aria-hidden />{t('Refresh')}</button>
      </div>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {!data && !error && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t('Loading…')}</p>}
      {data && <>
        <p className="text-xs text-slate-600">{t('Authors are paid their share of sales older than {days} days, once it reaches {min} ({wiseMin} through Wise). BooksAtlas pays the transfer costs.', { days: data.holdDays, min: euro(data.minimumCents), wiseMin: euro(data.wiseMinimumCents) })}</p>
        {!data.sepaDebtor && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">{t('Set PAYOUT_DEBTOR_IBAN (and PAYOUT_DEBTOR_BIC) to the BooksAtlas business account to create bank files.')}</p>}
        {!data.wise && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">{t('Payouts to US and Canadian bank accounts start once Wise is connected (WISE_API_TOKEN and WISE_PROFILE_ID); until then those authors wait.')}</p>}
        {data.wiseAwaitingApproval.count > 0 && (
          <p className="flex flex-wrap items-center gap-2 rounded-xl bg-sky-50 p-3 text-xs text-sky-900 ring-1 ring-sky-200">
            <Globe2 className="h-4 w-4 shrink-0" aria-hidden />
            <span className="mr-auto">{t('{count} Wise transfers ({total}) wait for you: approve and pay them in Wise. They count as paid once Wise has sent them.', { count: data.wiseAwaitingApproval.count, total: euro(data.wiseAwaitingApproval.totalCents) })}</span>
            <a href="https://wise.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold underline">{t('Open Wise')}<ExternalLink className="h-3 w-3" aria-hidden /></a>
          </p>
        )}
        {!data.mobileMoney && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">{t('Mobile money payouts start once pawaPay is connected (PAWAPAY_API_TOKEN); until then those authors wait.')}</p>}

        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          <p className="mr-auto text-sm text-slate-800">{due.length ? t('{count} authors can be paid {total} now.', { count: due.length, total: euro(dueTotal) }) : t('Nobody is due a payout now.')}</p>
          <button type="button" onClick={() => void startRun()} disabled={!due.length || !!busy} className={`${btn} bg-violet-600 text-white hover:bg-violet-500`}>
            {busy === 'run' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}{t('Start payout run')}
          </button>
        </div>
        {run && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900 ring-1 ring-emerald-200">
          {t('Run done: {bank} bank payouts ({total}) in {batch}; {mm} mobile money payouts sent; {wise} Wise transfers to approve in Wise.', { bank: run.bank.count, total: euro(run.bank.totalCents), batch: run.batchId ?? '–', mm: run.mobileMoney.filter((m) => m.status === 'sent').length, wise: run.wise.filter((m) => m.status !== 'failed').length })}
          {run.mobileMoney.filter((m) => m.status === 'failed').map((m) => <span key={m.id} className="block text-rose-700">{t('Mobile money refused: {reason}', { reason: m.failure ?? '' })}</span>)}
          {run.wise.filter((m) => m.status === 'failed').map((m) => <span key={m.id} className="block text-rose-700">{t('Wise refused: {reason}', { reason: m.failure ?? '' })}</span>)}
        </p>}

        {data.openBankBatches.map((b) => (
          <div key={b} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <p className="mr-auto text-sm text-slate-800">{t('Bank file {batch}: upload it to the bank as a batch payment, then confirm.', { batch: b })}</p>
            <button type="button" onClick={() => void download(b)} disabled={!!busy || !data.sepaDebtor} className={`${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-100`}><Download className="h-3.5 w-3.5" aria-hidden />{t('SEPA file')}</button>
            <button type="button" onClick={() => void markPaid(b)} disabled={!!busy} className={`${btn} bg-emerald-600 text-white hover:bg-emerald-500`}>{t('Mark as paid')}</button>
          </div>
        ))}

        <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200">
          <table className="w-full min-w-[36rem] text-left text-xs">
            <thead className="text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-2">{t('Author')}</th><th className="px-2 py-2">{t('Paid to')}</th><th className="px-2 py-2 text-right">{t('Can be paid')}</th><th className="px-2 py-2 text-right">{t('In refund window')}</th><th className="px-4 py-2 text-right">{t('Paid so far')}</th></tr></thead>
            <tbody>
              {data.authors.map((a) => (
                <tr key={a.userId} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-semibold text-slate-900">{a.accountHolder}</td>
                  <td className="px-2 py-2 text-slate-600"><span className="inline-flex items-center gap-1">{a.method === 'mobile_money' ? <Smartphone className="h-3.5 w-3.5 text-emerald-600" aria-hidden /> : a.method === 'wise' ? <Globe2 className="h-3.5 w-3.5 text-sky-600" aria-hidden /> : <Banknote className="h-3.5 w-3.5 text-violet-600" aria-hidden />}<span className="font-mono">{a.destination}</span></span></td>
                  <td className={`px-2 py-2 text-right tabular-nums ${a.due ? 'font-bold text-emerald-700' : a.availableCents < 0 ? 'text-amber-700' : ''}`}>{euro(a.availableCents)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-slate-500">{euro(a.heldCents)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{euro(a.paidCents)}{a.inProgressCents > 0 && <span className="block text-[11px] text-slate-500">{t('+{amount} on its way', { amount: euro(a.inProgressCents) })}</span>}</td>
                </tr>
              ))}
              {!data.authors.length && <tr><td colSpan={5} className="px-4 py-3 text-slate-500">{t('No author has added payout details yet.')}</td></tr>}
            </tbody>
          </table>
        </div>

        {data.recent.length > 0 && (
          <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200">
            <table className="w-full min-w-[36rem] text-left text-xs">
              <thead className="text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-2">{t('Date')}</th><th className="px-2 py-2">{t('Author')}</th><th className="px-2 py-2 text-right">{t('Amount')}</th><th className="px-2 py-2">{t('Status')}</th><th className="px-4 py-2" /></tr></thead>
              <tbody>
                {data.recent.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100">
                    <td className="px-4 py-2 text-slate-600">{date(p.created_at)}</td>
                    <td className="px-2 py-2">{p.account_holder}<span className="block font-mono text-[11px] text-slate-400">{p.destination}</span></td>
                    <td className="px-2 py-2 text-right tabular-nums">{euro(p.amount_cents)}{p.local_amount && p.currency !== 'EUR' && <span className="block text-[11px] text-slate-500">{Number(p.local_amount).toLocaleString(loc)} {p.currency}</span>}</td>
                    <td className="px-2 py-2">{statusOf(p)}{p.failure && <span className="block text-[11px] text-rose-700">{p.failure}</span>}</td>
                    <td className="px-4 py-2 text-right">{((p.method === 'bank' && (p.status === 'pending' || p.status === 'paid')) || (p.method === 'wise' && p.status === 'pending' && !p.provider_ref)) && <button type="button" onClick={() => void markFailed(p.id)} disabled={!!busy} className="text-[11px] font-semibold text-rose-700 underline cursor-pointer">{t('Not delivered')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </>}
    </section>
  );
}
