import React, { useEffect, useMemo, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { SelectBox } from '../ui/select-box';
import { useT } from '../../i18n';
import type { usePayments } from './usePayments';

const LOCALES = { en: undefined, nl: 'nl-NL', fr: 'fr-FR' } as const;

/** The country of a reader's phone settings (fr-SN → SN), when mobile money is offered there. */
function guessCountry(codes: string[]) {
  for (const l of navigator.languages ?? [navigator.language]) {
    const region = l.split('-')[1]?.toUpperCase();
    if (region && codes.includes(region)) return region;
  }
  return '';
}

/**
 * Pay from an African mobile wallet through pawaPay (owner request 2026-12-04): the reader picks the country of their
 * wallet, sees the price in their currency, and confirms on pawaPay's page with their provider and PIN.
 */
export function MobileMoneyPay({ payments, bookIds, cents, waiver, disabled, onStart, onError }: {
  payments: ReturnType<typeof usePayments>; bookIds: string[]; cents: number; waiver: boolean; disabled: boolean;
  onStart: () => boolean; onError: (message: string) => void;
}) {
  const { t, lang } = useT();
  const codes = payments.mobileMoney.map((c) => c.code);
  const [country, setCountry] = useState(() => guessCountry(codes));
  const [quote, setQuote] = useState<{ currency: string; amount: string; wallets: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const names = useMemo(() => {
    let dn: Intl.DisplayNames | null = null;
    try { dn = new Intl.DisplayNames(LOCALES[lang as keyof typeof LOCALES] ?? undefined, { type: 'region' }); } catch { dn = null; }
    return payments.mobileMoney.map((c) => ({ ...c, name: dn?.of(c.code) ?? c.code }))
      .sort((a, b) => a.name.localeCompare(b.name, LOCALES[lang as keyof typeof LOCALES]));
  }, [payments.mobileMoney, lang]);

  useEffect(() => {
    setQuote(null);
    if (!country || cents < 1) return;
    let stale = false;
    payments.mobileMoneyQuote(cents, country).then((q) => { if (!stale) setQuote(q); }).catch(() => { if (!stale) setQuote(null); });
    return () => { stale = true; };
  }, [country, cents]);

  const pay = async () => {
    if (!country || !onStart()) return;
    setBusy(true);
    try {
      const { url } = await payments.startMobileMoneyCheckout(bookIds, country, waiver);
      window.location.assign(url);
    } catch (e) {
      setBusy(false);
      onError(e instanceof Error ? e.message : t('Checkout could not start. Please retry.'));
    }
  };

  const local = quote ? new Intl.NumberFormat(LOCALES[lang as keyof typeof LOCALES], { style: 'currency', currency: quote.currency, maximumFractionDigits: 0 }).format(Number(quote.amount)) : null;
  return (
    <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
      <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-900"><Smartphone className="h-4 w-4" aria-hidden />{t('Pay with mobile money (Africa)')}</p>
      <label className="block text-[11px] font-semibold text-slate-700">{t('Country of your mobile money account')}
        <SelectBox className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={country} placeholder={t('Choose your country')}
          onChange={(e) => setCountry(String(e.target.value))}>
          {names.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </SelectBox>
      </label>
      {quote && <p className="text-[11px] leading-relaxed text-slate-700">{t('You pay {amount} with {wallets}. Your phone asks you to approve the payment with your PIN.', { amount: local ?? '', wallets: quote.wallets })}</p>}
      <button type="button" onClick={() => void pay()} disabled={disabled || busy || !waiver || !country}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white transition-all hover:bg-emerald-600 disabled:opacity-60 cursor-pointer">
        {busy
          ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />{t('Opening mobile money…')}</>
          : <><Smartphone className="h-4 w-4" aria-hidden />{local ? t('Pay {price} with mobile money', { price: local }) : t('Pay with mobile money')}</>}
      </button>
      <p className="text-center text-[10px] text-slate-500">{t('M-Pesa, MTN MoMo, Orange Money, Airtel Money, Wave and more through pawaPay. The price is converted from euros; no VAT outside the EU.')}</p>
    </div>
  );
}
