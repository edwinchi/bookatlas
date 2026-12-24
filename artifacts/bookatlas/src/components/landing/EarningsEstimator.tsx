import React, { useId, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { AUTHOR_SHARE, EBOOK_VAT_PERCENT, PLANS, saleBreakdown } from './earnings';
import { useT } from '../../i18n';

/**
 * What an author keeps at a shelf price (VAT included, as authors set it) and a number of copies a month,
 * with one sale worked out line by line so the 81% is visible in euros.
 */
export const EarningsEstimator: React.FC = () => {
  const [price, setPrice] = useState(7.99);
  const { t, formatPrice } = useT();
  const [copies, setCopies] = useState(40);
  const priceId = useId();
  const copiesId = useId();
  const sale = saleBreakdown(price);
  const month = Math.round(sale.share * copies * 100) / 100;
  const percent = Math.round(AUTHOR_SHARE * 100);
  const commissionPercent = Math.round(PLANS.standard.commission * 100);

  return (
    <div className="grid gap-8 rounded-3xl bg-white p-6 shadow-xl shadow-indigo-900/5 ring-1 ring-slate-200 sm:p-10 lg:grid-cols-2 lg:gap-12">
      <div className="space-y-8">
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor={priceId} className="text-sm font-semibold text-slate-800">{t('eBook price, VAT included')}</label>
            <output htmlFor={priceId} className="font-serif text-2xl font-bold text-slate-900">{formatPrice(price)}</output>
          </div>
          <input id={priceId} type="range" min={1.99} max={24.99} step={1} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="mt-3 w-full cursor-pointer accent-indigo-600" data-testid="earnings-price" />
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
          {t('You keep {percent}% of the price excluding VAT, and we pay the payment fees. No monthly fee, no setup cost.', { percent })}
        </p>
      </div>

      <div className="grid gap-4" aria-live="polite">
        <div className="flex flex-col rounded-2xl bg-indigo-600 p-5 text-white shadow-lg shadow-indigo-600/25 ring-1 ring-indigo-600">
          <h3 className="text-sm font-bold">{t('What you keep')}</h3>
          <p className="mt-3 font-serif text-3xl font-bold tabular-nums" data-testid="earnings-month">{formatPrice(month)}</p>
          <p className="text-xs text-indigo-100">{t('a month · {amount} a year', { amount: formatPrice(month * 12) })}</p>

          <h4 className="mt-5 border-t border-white/20 pt-4 text-xs font-bold uppercase tracking-wide text-indigo-100">{t('One sale, worked out')}</h4>
          <dl className="mt-2 space-y-1 text-xs tabular-nums text-indigo-50">
            <div className="flex justify-between gap-2"><dt>{t('Reader pays')}</dt><dd className="whitespace-nowrap">{formatPrice(sale.price)}</dd></div>
            <div className="flex justify-between gap-2"><dt>{t('VAT ({percent}%), we pay it to the tax office', { percent: EBOOK_VAT_PERCENT })}</dt><dd className="whitespace-nowrap">−{formatPrice(sale.vat)}</dd></div>
            <div className="flex justify-between gap-2"><dt>{t('Our commission ({percent}%)', { percent: commissionPercent })}</dt><dd className="whitespace-nowrap">−{formatPrice(sale.commission)}</dd></div>
            <div className="flex justify-between gap-2"><dt>{t('Payment fees')}</dt><dd className="whitespace-nowrap">{t('Paid by us')}</dd></div>
            <div className="flex justify-between gap-2 border-t border-white/20 pt-1.5 text-sm font-bold text-white"><dt>{t('You get')}</dt><dd className="whitespace-nowrap" data-testid="earnings-per-sale">{formatPrice(sale.share)}</dd></div>
          </dl>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">{t('Worked out with the Dutch e-book VAT of {percent}%, which applies to readers across the EU. For readers outside the EU no Dutch VAT is charged, so you get a little more. Paperback royalties are paid to you directly by Amazon or Lulu and are not included.', { percent: EBOOK_VAT_PERCENT })}</p>
      </div>
    </div>
  );
};
