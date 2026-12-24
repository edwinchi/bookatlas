import React, { useId, useState } from 'react';
import * as SliderPrimitive from '@radix-ui/react-slider';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { BadgeCheck, Banknote, CreditCard, Headphones, Languages, ShieldCheck } from 'lucide-react';
import { MIN_AUDIO_PRICE } from '@workspace/bookatlas-catalog/publishing';
import { AUTHOR_SHARE, EBOOK_VAT_PERCENT, PLANS, estimate, saleBreakdown } from './earnings';
import { narrationPriceCents } from '../pricing/narration';
import { useT } from '../../i18n';
import { enquiryHref } from '../StartBookDialog';

interface RangeProps {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  hint?: string;
  testId?: string;
}

/** A labelled Radix slider with the current value on the right; large thumb for touch. */
const Range: React.FC<RangeProps> = ({ label, value, display, min, max, step, onChange, hint, testId }) => {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label id={id} className="text-sm font-semibold text-slate-800">{label}</label>
        <output aria-labelledby={id} className="whitespace-nowrap font-serif text-lg font-bold tabular-nums text-slate-900 sm:text-2xl">{display}</output>
      </div>
      <SliderPrimitive.Root
        aria-labelledby={id}
        className="relative mt-3 flex h-6 w-full touch-none select-none items-center"
        value={[value]} min={min} max={max} step={step}
        onValueChange={([v]) => onChange(v)}
        data-testid={testId}
      >
        <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-slate-200">
          <SliderPrimitive.Range className="absolute h-full bg-indigo-600" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb aria-label={label} aria-valuetext={display} className="block h-5 w-5 rounded-full border-2 border-indigo-600 bg-white shadow-md transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200" />
      </SliderPrimitive.Root>
      {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
};

/** Cumulative earnings over the first 12 months; hover or focus a bar to read its month. */
const YearChart: React.FC<{ values: number[]; format: (n: number) => string }> = ({ values, format }) => {
  const { t } = useT();
  const [hover, setHover] = useState<number | null>(null);
  const W = 360, H = 120, gap = 4;
  const max = Math.max(1, ...values);
  const bw = (W - gap * 11) / 12;
  const y = (v: number) => H - (v / max) * H;
  const shown = hover ?? 11;
  return (
    <figure className="mt-4">
      <div className="flex items-baseline justify-between text-xs text-slate-600">
        <figcaption className="font-semibold text-slate-800">{t('Your earnings over the first year')}</figcaption>
        <span className="tabular-nums" aria-live="polite">{t('Month {n}: {amount}', { n: shown + 1, amount: format(values[shown] ?? 0) })}</span>
      </div>
      <svg viewBox={`0 -8 ${W} ${H + 24}`} className="mt-2 w-full" role="img" aria-label={t('Earnings after each of the first 12 months')} onMouseLeave={() => setHover(null)}>
        <line x1={0} x2={W} y1={H} y2={H} className="stroke-slate-200" strokeWidth={1} />
        {values.map((v, i) => {
          const x = i * (bw + gap);
          const h = Math.max(2, H - y(v));
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={t('Month {n}: {amount}', { n: i + 1, amount: format(v) })} className="cursor-default outline-none">
              <rect x={x - gap / 2} y={-8} width={bw + gap} height={H + 24} fill="transparent" />
              <path d={`M${x},${H} V${H - h + 4} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${H} Z`} className={i === shown ? 'fill-indigo-600' : 'fill-indigo-300'} />
              {(i === 0 || i === 5 || i === 11) && <text x={x + bw / 2} y={H + 14} textAnchor="middle" className="fill-slate-500 text-[9px]">{i + 1}</text>}
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{t('Earnings after each of the first 12 months')}</caption>
        <tbody>{values.map((v, i) => <tr key={i}><th scope="row">{t('Month {n}', { n: i + 1 })}</th><td>{format(v)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
};

/**
 * What an author earns from one book: eBook price and copies, where readers live (VAT), and an optional audiobook
 * with its one-off narration. All amounts follow the server's rounding (earnings.ts), with one sale worked out.
 */
export const EarningsEstimator: React.FC<{ /** Opens the narration service (Publish page when signed in). */ onNarrate: () => void }> = ({ onNarrate }) => {
  const { t, formatPrice, formatNumber } = useT();
  const [price, setPrice] = useState(7.99);
  const [copies, setCopies] = useState(40);
  const [outside, setOutside] = useState(20);
  const [audioOn, setAudioOn] = useState(true);
  const [audioPrice, setAudioPrice] = useState(4.99);
  const [take, setTake] = useState(25);
  const [words, setWords] = useState(60_000);
  const switchId = useId();

  const narration = narrationPriceCents(words) / 100;
  const e = estimate({ price, copies, outsideEu: outside / 100, audio: audioOn ? { price: audioPrice, takeRate: take / 100, words, narration } : undefined });
  const sale = saleBreakdown(price);
  const percent = Math.round(AUTHOR_SHARE * 100);
  const commissionPercent = Math.round(PLANS.standard.commission * 100);
  const hours = Math.round((words / 150 / 60) * 10) / 10;

  const promises = [
    { icon: BadgeCheck, text: t('{percent}% of every sale, excluding VAT', { percent }) },
    { icon: CreditCard, text: t('Payment fees paid by us, never by you') },
    { icon: Banknote, text: t('Paid to your bank or mobile money once a sale is 30 days old') },
    { icon: ShieldCheck, text: t('No setup fee and no monthly fee') },
  ];

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-indigo-900/5 ring-1 ring-slate-200">
      <div className="grid lg:grid-cols-[1fr_1.1fr]">
        {/* Inputs */}
        <div className="space-y-7 p-6 sm:p-10">
          <Range label={t('eBook price, VAT included')} value={price} display={formatPrice(price)} min={1.99} max={24.99} step={1} onChange={setPrice} testId="earnings-price" />
          <Range label={t('Copies sold a month')} value={copies} display={formatNumber(copies)} min={0} max={500} step={5} onChange={setCopies} />
          <Range label={t('Readers outside the EU')} value={outside} display={`${outside}%`} min={0} max={100} step={5} onChange={setOutside} hint={t('No Dutch VAT is charged to them, so you keep more of each sale.')} />

          <div className="rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-200">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor={switchId} className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Headphones className="h-4 w-4 text-indigo-600" aria-hidden />{t('Add an audiobook')}
              </label>
              <SwitchPrimitive.Root id={switchId} checked={audioOn} onCheckedChange={setAudioOn} data-testid="earnings-audio" className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 data-[state=checked]:bg-indigo-600">
                <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
              </SwitchPrimitive.Root>
            </div>
            <p className="mt-1 text-xs text-slate-600">{t('We narrate your book in a natural voice and sell the audiobook next to the eBook.')}</p>
            {audioOn && (
              <div className="mt-5 space-y-6">
                <Range label={t('Audiobook price, VAT included')} value={audioPrice} display={formatPrice(audioPrice)} min={MIN_AUDIO_PRICE} max={14.99} step={0.5} onChange={(v) => setAudioPrice(Math.round(v * 100) / 100)} />
                <Range label={t('Readers who add the audiobook')} value={take} display={`${take}%`} min={0} max={100} step={5} onChange={setTake} />
                <Range
                  label={t('Book length')} value={words} display={t('{words} words', { words: formatNumber(words) })} min={20_000} max={200_000} step={5_000} onChange={setWords}
                  hint={t('About {hours} hours of audio. Narration costs {price} once, VAT included.', { hours: formatNumber(hours), price: formatPrice(narration) })}
                />
              </div>
            )}
          </div>
        </div>

        {/* Results */}
        <div className="border-t border-slate-200 bg-slate-50/60 p-6 sm:p-10 lg:border-l lg:border-t-0" aria-live="polite">
          <div className="rounded-2xl bg-indigo-600 p-5 text-white shadow-lg shadow-indigo-600/25">
            <h3 className="text-sm font-bold">{t('What you keep')}</h3>
            <p className="mt-2 font-serif text-4xl font-bold tabular-nums" data-testid="earnings-month">{formatPrice(e.month)}</p>
            <p className="text-xs text-indigo-100">{t('a month · {amount} a year', { amount: formatPrice(e.year) })}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-white/20 pt-4 text-xs">
              <div>
                <dt className="text-indigo-100">{audioOn ? t('First year, after narration') : t('First year')}</dt>
                <dd className="mt-0.5 font-serif text-lg font-bold tabular-nums">{formatPrice(e.firstYear)}</dd>
              </div>
              <div>
                <dt className="text-indigo-100">{t('Narration paid back')}</dt>
                <dd className="mt-0.5 font-serif text-base font-bold sm:text-lg" data-testid="earnings-payback">
                  {!audioOn ? t('No narration') : e.paybackMonth === null ? '—' : e.paybackMonth === 1 ? t('In the first month') : t('In month {n}', { n: e.paybackMonth })}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={onNarrate} data-testid="earnings-narrate" className="inline-flex items-center justify-center gap-2 rounded-full bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-indigo-600/20 transition hover:-translate-y-0.5 hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 cursor-pointer">
              <Headphones className="h-4 w-4" aria-hidden />{t('Narrate my book')}
            </button>
            <a href={enquiryHref('translation')} data-testid="earnings-translate" className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-slate-900 ring-1 ring-slate-300 transition hover:-translate-y-0.5 hover:ring-indigo-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200">
              <Languages className="h-4 w-4 text-indigo-600" aria-hidden />{t('Translate my book')}
            </a>
          </div>
          <p className="mt-2 text-center text-xs text-slate-500">{t('A translated edition reaches readers in their own language. Ask for a quote; there is no obligation.')}</p>

          <YearChart values={e.cumulative} format={formatPrice} />

          <div className="mt-5 rounded-2xl bg-white p-5 ring-1 ring-slate-200">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">{t('One sale, worked out')}</h4>
            <dl className="mt-2 space-y-1 text-sm tabular-nums text-slate-700">
              <div className="flex justify-between gap-2"><dt>{t('Reader pays')}</dt><dd className="whitespace-nowrap">{formatPrice(sale.price)}</dd></div>
              <div className="flex justify-between gap-2"><dt>{t('VAT ({percent}%), we pay it to the tax office', { percent: EBOOK_VAT_PERCENT })}</dt><dd className="whitespace-nowrap">−{formatPrice(sale.vat)}</dd></div>
              <div className="flex justify-between gap-2"><dt>{t('Our commission ({percent}%)', { percent: commissionPercent })}</dt><dd className="whitespace-nowrap">−{formatPrice(sale.commission)}</dd></div>
              <div className="flex justify-between gap-2"><dt>{t('Payment fees')}</dt><dd className="whitespace-nowrap font-semibold text-emerald-700">{t('Paid by us')}</dd></div>
              <div className="flex justify-between gap-2 border-t border-slate-200 pt-1.5 font-bold text-slate-900"><dt>{t('You get')}</dt><dd className="whitespace-nowrap" data-testid="earnings-per-sale">{formatPrice(sale.share)}</dd></div>
            </dl>
            {audioOn && (
              <p className="mt-3 border-t border-slate-200 pt-3 text-xs text-slate-600">
                {t('Each audiobook sale: you get {amount}. About {n} audiobook sales a month.', { amount: formatPrice(saleBreakdown(audioPrice).share), n: formatNumber(e.audioSales) })}
              </p>
            )}
          </div>
        </div>
      </div>

      <ul className="grid gap-3 border-t border-slate-200 bg-slate-950 px-6 py-5 text-xs text-slate-200 sm:grid-cols-2 sm:px-10 lg:grid-cols-4">
        {promises.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-2"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden />{text}</li>
        ))}
      </ul>
      <p className="px-6 py-4 text-[11px] leading-relaxed text-slate-500 sm:px-10">{t('Worked out with the Dutch e-book VAT of {percent}%, which applies to readers across the EU. For readers outside the EU no Dutch VAT is charged, so you get a little more. Paperback royalties are paid to you directly by Amazon or Lulu and are not included.', { percent: EBOOK_VAT_PERCENT })}</p>
    </div>
  );
};
