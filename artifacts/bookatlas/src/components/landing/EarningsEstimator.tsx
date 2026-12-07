import React, { useId, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { AUTHOR_SHARE, monthlyEarnings } from './earnings';
import { useT } from '../../i18n';

/** What an author keeps from their eBook sales at a price and a number of copies a month. */
export const EarningsEstimator: React.FC = () => {
  const [price, setPrice] = useState(7.99);
  const { t, formatPrice } = useT();
  const eur = { format: formatPrice };
  const [copies, setCopies] = useState(40);
  const priceId = useId();
  const copiesId = useId();
  const e = monthlyEarnings(price, copies);

  return (
    <div className="grid gap-8 rounded-3xl bg-white p-6 shadow-xl shadow-indigo-900/5 ring-1 ring-slate-200 sm:p-10 lg:grid-cols-2 lg:gap-12">
      <div className="space-y-8">
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor={priceId} className="text-sm font-semibold text-slate-800">{t('eBook price')}</label>
            <output htmlFor={priceId} className="font-serif text-2xl font-bold text-slate-900">{eur.format(price)}</output>
          </div>
          <input id={priceId} type="range" min={1.99} max={24.99} step={1} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="mt-3 w-full cursor-pointer accent-indigo-600" />
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor={copiesId} className="text-sm font-semibold text-slate-800">{t('Copies sold a month')}</label>
            <output htmlFor={copiesId} className="font-serif text-2xl font-bold text-slate-900">{copies}</output>
          </div>
          <input id={copiesId} type="range" min={0} max={500} step={5} value={copies} onChange={(e) => setCopies(Number(e.target.value))} className="mt-3 w-full cursor-pointer accent-indigo-600" />
        </div>
        <p className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900 ring-1 ring-emerald-200">
          <TrendingUp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t('You keep {percent}% of every sale, with no monthly fee and no setup cost.', { percent: Math.round(AUTHOR_SHARE * 100) })}
        </p>
      </div>

      <div className="grid gap-4" aria-live="polite">
        <div className="flex flex-col rounded-2xl bg-indigo-600 p-5 text-white shadow-lg shadow-indigo-600/25 ring-1 ring-indigo-600">
          <h3 className="text-sm font-bold">{t('What you keep')}</h3>
          <p className="text-xs text-indigo-100">{t('You keep {percent}% · no monthly fee', { percent: Math.round(AUTHOR_SHARE * 100) })}</p>
          <p className="mt-4 font-serif text-3xl font-bold tabular-nums">{eur.format(e.net)}</p>
          <p className="text-xs text-indigo-100">{t('a month · {amount} a year', { amount: eur.format(e.net * 12) })}</p>
          <dl className="mt-4 space-y-1 border-t border-white/20 pt-3 text-xs tabular-nums text-indigo-50">
            <div className="flex justify-between gap-2"><dt>{t('Sales')}</dt><dd className="whitespace-nowrap">{eur.format(e.sales)}</dd></div>
            <div className="flex justify-between gap-2"><dt>{t('Our commission')}</dt><dd className="whitespace-nowrap">−{eur.format(e.commission)}</dd></div>
          </dl>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">{t('Estimates before VAT and payment fees. Paperback royalties are paid to you directly by Amazon or Lulu and are not included.')}</p>
      </div>
    </div>
  );
};
