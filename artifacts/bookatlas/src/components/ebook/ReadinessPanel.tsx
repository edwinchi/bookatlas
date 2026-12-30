import React, { useState } from 'react';
import { ClipboardCheck, Copy, Download, Loader2 } from 'lucide-react';
import { saveBlob, type ReadinessPackage } from './ebookApi';
import { ProofreadTab } from './ProofreadTab';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';

type Check = ReadinessPackage['chapters'][number]['editing'];
const CHECK: Record<Check, { label: string; tone: string }> = {
  ok: { label: tk('OK'), tone: 'bg-emerald-50 text-emerald-800' },
  review: { label: tk('Review'), tone: 'bg-amber-50 text-amber-900' },
  fix: { label: tk('Fix'), tone: 'bg-rose-50 text-rose-800' },
  manual: { label: tk('Verify'), tone: 'bg-indigo-50 text-indigo-800' },
  'n/a': { label: '—', tone: 'text-slate-400' },
};
const Pill: React.FC<{ value: Check }> = ({ value }) => {
  const { t } = useT();
  return <span className={`inline-block rounded-full px-1.5 py-px text-[10px] font-bold ${CHECK[value].tone}`}>{value === 'n/a' ? CHECK[value].label : t(CHECK[value].label)}</span>;
};

type Item = ReadinessPackage['kdpEbook'][number];
const Checklist: React.FC<{ items: Item[] }> = ({ items }) => (
  <ul className="space-y-2">
    {items.map((item, i) => (
      <li key={i} className="flex gap-2 text-xs">
        <Pill value={item.status} />
        <span><span className="font-semibold text-slate-900">{item.label}.</span> <span className="text-slate-600">{item.detail}</span></span>
      </li>
    ))}
  </ul>
);

const TABS = [
  { id: 'production', label: tk('Cover to cover') },
  { id: 'drafts', label: tk('Drafts and prices') },
  { id: 'chapters', label: tk('Chapters') },
  { id: 'kdpEbook', label: tk('KDP eBook') },
  { id: 'kdpPrint', label: tk('KDP print') },
  { id: 'lulu', label: 'Lulu' },
  { id: 'metadata', label: tk('Metadata') },
  { id: 'proofread', label: tk('Proofread') },
] as const;

/** The Amazon KDP and Lulu readiness package for one submission: score, issues, chapter audit, checklists, metadata. */
export const ReadinessPanel: React.FC<{ title: string; load: () => Promise<ReadinessPackage>; submissionId?: string }> = ({ title, load, submissionId }) => {
  const { t, formatNumber } = useT();
  const [pkg, setPkg] = useState<ReadinessPackage | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('production');
  const [copied, setCopied] = useState('');

  const open = async () => {
    setState('loading');
    try { setPkg(await load()); setState('idle'); } catch { setState('error'); }
  };
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); window.setTimeout(() => setCopied(''), 1500); } catch { /* clipboard blocked */ }
  };

  if (!pkg) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3">
        <ClipboardCheck className="h-5 w-5 text-indigo-600" aria-hidden />
        <p className="flex-1 text-xs text-slate-700"><span className="font-semibold text-slate-900">{t('Publication readiness for Amazon KDP, Lulu, Google Play and BooksAtlas.')}</span> {t('Front cover to back cover: a score, a checklist for every part of the book, drafts for what is missing, prices, metadata and upload checklists.')}</p>
        <button type="button" onClick={open} disabled={state === 'loading'} className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-60">
          {state === 'loading' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}{state === 'loading' ? t('Auditing the book…') : t('Open readiness report')}
        </button>
        {state === 'error' && <p role="alert" className="basis-full text-xs text-rose-700">{t('The report could not be made. Please retry.')}</p>}
      </div>
    );
  }

  const tone = pkg.score >= 90 ? 'text-emerald-600' : pkg.score >= 70 ? 'text-amber-500' : 'text-rose-500';
  const checklist = tab === 'kdpEbook' ? pkg.kdpEbook : tab === 'kdpPrint' ? pkg.kdpPrint : tab === 'lulu' ? pkg.lulu : null;
  const meta = pkg.metadata;

  return (
    <section className="mt-4 rounded-xl border border-slate-200 bg-white">
      <header className="flex flex-wrap items-center gap-4 border-b border-slate-100 p-4">
        <div className="relative grid h-16 w-16 shrink-0 place-items-center" aria-label={t('Readiness score {score} of 100', { score: pkg.score })}>
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r="15.5" fill="none" className="stroke-slate-100" strokeWidth="3.5" />
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"
              strokeDasharray={`${(pkg.score / 100) * 97.4} 97.4`} className={`${tone} transition-[stroke-dasharray] duration-700`} />
          </svg>
          <span className="text-lg font-black tabular-nums text-slate-900">{pkg.score}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-bold ${tone}`}>{pkg.verdictText ?? t(pkg.verdict)}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{pkg.summary}</p>
        </div>
        <button type="button" onClick={() => saveBlob(new Blob([pkg.markdown], { type: 'text/markdown' }), `${title.replace(/[^\w-]+/g, '_')}_Book_Production_Package.md`)}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
          <Download className="h-3.5 w-3.5" aria-hidden />{t('Download package (.md)')}
        </button>
      </header>

      {pkg.issues.length > 0 && (
        <ul className="space-y-1 border-b border-slate-100 px-4 py-3">
          {pkg.issues.map((issue, i) => (
            <li key={i} className={`text-xs ${issue.severity === 'error' ? 'text-rose-700' : 'text-amber-800'}`}>{issue.severity === 'error' ? t('Fix: {text}', { text: issue.text }) : t('Review: {text}', { text: issue.text })}</li>
          ))}
        </ul>
      )}

      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-slate-100 px-3 pt-2 text-xs font-semibold">
        {TABS.filter((x) => x.id !== 'proofread' || submissionId).map((x) => (
          <button key={x.id} role="tab" aria-selected={tab === x.id} type="button" onClick={() => setTab(x.id)}
            className={`whitespace-nowrap rounded-t-lg px-3 py-2 ${tab === x.id ? 'border-b-2 border-indigo-600 text-indigo-700' : 'text-slate-500 hover:text-slate-800'}`}>{x.id === 'lulu' ? x.label : t(x.label)}</button>
        ))}
      </div>

      <div className="max-h-[28rem] overflow-auto p-3">
        {tab === 'chapters' && (
          <table className="w-full min-w-[40rem] text-left text-xs">
            <thead className="sticky top-0 bg-white text-[10px] uppercase tracking-wider text-slate-500">
              <tr>{[tk('Chapter'), tk('Words'), tk('Editing'), tk('Formatting'), tk('Duplication'), tk('Fact check'), tk('Images'), tk('Ready')].map((h) => <th key={h} className="px-2 py-1.5 font-bold">{t(h)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pkg.chapters.map((c, i) => (
                <tr key={i} className="align-top">
                  <td className="px-2 py-1.5">
                    <p className="font-semibold text-slate-900">{c.title}</p>
                    {c.notes.length > 0 && <p className="mt-0.5 text-[11px] text-slate-500">{c.notes.join('; ')}.</p>}
                  </td>
                  <td className="px-2 py-1.5 tabular-nums text-slate-600">{formatNumber(c.words)}</td>
                  <td className="px-2 py-1.5"><Pill value={c.editing} /></td>
                  <td className="px-2 py-1.5"><Pill value={c.formatting} /></td>
                  <td className="px-2 py-1.5"><Pill value={c.duplication} /></td>
                  <td className="px-2 py-1.5"><Pill value={c.factCheck} /></td>
                  <td className="px-2 py-1.5"><Pill value={c.imagesCheck} /></td>
                  <td className="px-2 py-1.5 font-bold">{c.ready ? <span className="text-emerald-700">{t('Yes')}</span> : <span className="text-slate-500">{t('No')}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'proofread' && submissionId && <ProofreadTab submissionId={submissionId} chapters={pkg.chapters.map((c) => c.title)} />}

        {checklist && <Checklist items={checklist} />}

        {tab === 'production' && pkg.production && (
          <div className="space-y-4">
            <p className="text-xs font-semibold text-slate-700">{t('{done} of {total} points are in order.', { done: pkg.production.done, total: pkg.production.total })}</p>
            {[...pkg.production.sections,
              { id: 'googlePlay', title: t('Google Play Books'), items: pkg.production.googlePlay },
              { id: 'booksAtlas', title: 'BooksAtlas', items: pkg.production.booksAtlas }].map((s) => (
              <section key={s.id}>
                <h4 className="mb-2 text-sm font-bold text-slate-900">{s.title}</h4>
                <Checklist items={s.items} />
              </section>
            ))}
          </div>
        )}

        {tab === 'drafts' && pkg.production && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-xs">
                <thead className="text-slate-500"><tr>{[tk('Store'), tk('eBook'), tk('You earn'), tk('Print cost'), tk('Lowest print price'), tk('Suggested print price'), tk('You earn')].map((h, i) => <th key={i} className="px-2 py-1.5 font-semibold">{t(h)}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100 tabular-nums text-slate-700">
                  {pkg.production.pricing.map((p) => (
                    <tr key={p.currency}>
                      <td className="px-2 py-1.5 font-semibold text-slate-900">{p.market}</td>
                      {[p.ebook, p.ebookRoyalty, p.print?.cost, p.print?.minimum, p.print?.suggested, p.print?.royalty].map((n, i) => (
                        <td key={i} className="px-2 py-1.5">{n === undefined ? '—' : formatNumber(n, { style: 'currency', currency: p.currency })}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 px-2 text-[11px] text-slate-500">{t('Black-ink paperback. Before VAT and tax; check the final amounts in Amazon’s calculator.')}</p>
            </div>
            <p className="text-xs text-slate-600">{t('Drafted from what you already wrote. Read each one before you use it.')}</p>
            {pkg.production.drafts.map((d) => (
              <section key={d.id} className="rounded-lg border border-slate-100 p-2.5">
                <h4 className="flex items-center justify-between text-xs font-bold text-slate-900">
                  {d.title}
                  <button type="button" onClick={() => copy(d.id, d.text)} className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50">
                    <Copy className="h-3 w-3" aria-hidden />{copied === d.id ? t('Copied') : t('Copy')}
                  </button>
                </h4>
                <p className="mt-1 whitespace-pre-line break-words text-xs text-slate-800">{d.text}</p>
              </section>
            ))}
          </div>
        )}

        {tab === 'metadata' && (
          <dl className="space-y-3 text-xs">
            {([
              [tk('Title'), meta.title], [tk('Subtitle'), meta.subtitle], [tk('Author'), meta.author], [tk('Language'), meta.language],
              [tk('Categories'), meta.categories.join('\n')], [tk('Keywords'), meta.keywords.join(', ')],
              ['ISBN', [meta.isbn.ebook && t('eBook {isbn}', { isbn: meta.isbn.ebook }), meta.isbn.print && t('Print {isbn}', { isbn: meta.isbn.print })].filter(Boolean).join(' · ')],
              [tk('Amazon book description'), pkg.description], [tk('Copyright page'), pkg.copyright],
            ] as [string, string | undefined][]).filter(([, v]) => v).map(([label, value]) => (
              <div key={label} className="rounded-lg border border-slate-100 p-2.5">
                <dt className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {label === 'ISBN' ? label : t(label)}
                  <button type="button" onClick={() => copy(label, value!)} className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-indigo-700 hover:bg-indigo-50">
                    <Copy className="h-3 w-3" aria-hidden />{copied === label ? t('Copied') : t('Copy')}
                  </button>
                </dt>
                <dd className="mt-1 whitespace-pre-line text-slate-800">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
};
