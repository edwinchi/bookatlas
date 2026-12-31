import React, { useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, Check, Compass, Loader2, LogIn, Sparkles } from 'lucide-react';
import { Checkbox } from '../ui/checkbox';
import { useEbookApi, EbookApiError, type InnerAtlasAccess } from '../ebook/ebookApi';
import { useT } from '../../i18n';

/** What Inner Atlas Plus includes; shown on the sign-in and subscribe screens. */
const INCLUDED = [
  'Six decks with three steps each, and your own statements',
  'Read aloud and repeat up to 108 times',
  'Breathing ring, 22 pure tones from 111 to 1111 Hz and two binaural beats',
  'Today, tonight and wins, with your proof and the resonance grid',
  'Printable cards, and everything saved to your account',
] as const;

export const euro = (cents: number, lang: string) =>
  new Intl.NumberFormat(lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-GB', { style: 'currency', currency: 'EUR' }).format(cents / 100);

function Shell({ children }: { children: React.ReactNode }) {
  const { t } = useT();
  return (
    <main className="min-h-[100dvh] bg-gradient-to-b from-amber-50 to-white text-slate-900" data-testid="inner-atlas-gate">
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-slate-600 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden />{t('Back to BooksAtlas')}</Link>
        <p className="mt-4 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-600"><Compass className="h-4 w-4" aria-hidden />{t('Inner Atlas')}</p>
        {children}
      </div>
    </main>
  );
}

function Included() {
  const { t } = useT();
  return (
    <ul className="mt-5 grid gap-2 text-sm">
      {INCLUDED.map((line) => <li key={line} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />{t(line)}</li>)}
    </ul>
  );
}

/** Consent to start at once (Directive 2011/83/EU art. 16(m)), then Stripe's payment page. */
export function SubscribeBox({ access, compact = false }: { access: InnerAtlasAccess; compact?: boolean }) {
  const { t, lang } = useT();
  const api = useEbookApi();
  const [waiver, setWaiver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const price = euro(access.priceCents, lang);
  const start = async () => {
    setBusy(true); setError('');
    try { window.location.href = (await api.plusCheckout(waiver, lang)).url; }
    catch (e) { setError(e instanceof EbookApiError ? e.message : t('Payments are not available just now. Please try again later.')); setBusy(false); }
  };
  if (!access.payments) return <p className="mt-4 rounded-xl bg-amber-100 p-3 text-sm text-amber-900">{t('Subscriptions open shortly. Please check back soon.')}</p>;
  return (
    <div className={compact ? 'mt-3' : 'mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200'} data-testid="plus-subscribe">
      {!compact && <p className="text-lg font-bold">{t('Inner Atlas Plus: {price} a month', { price })}</p>}
      {!compact && <p className="mt-1 text-sm text-slate-600">{t('Renews every month until you cancel. Cancel online at any time; you keep access until the end of the month you paid for.')}</p>}
      <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
        <Checkbox checked={waiver} onCheckedChange={(v) => setWaiver(v === true)} className="mt-0.5 border-slate-400 data-[state=checked]:border-indigo-600 data-[state=checked]:bg-indigo-600 data-[state=checked]:text-white" data-testid="plus-waiver" />
        <span>{t('Start Inner Atlas Plus straight away. I understand that I then lose the 14-day right of withdrawal.')}</span>
      </label>
      <button type="button" onClick={() => void start()} disabled={!waiver || busy} data-testid="plus-start"
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer sm:w-auto">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}{t('Subscribe for {price} a month', { price })}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
    </div>
  );
}

/** Signed out: Inner Atlas needs an account, so the 13-day trial counts once per reader. */
export function SignInScreen({ onSignIn, trialDays, priceCents }: { onSignIn: () => void; trialDays: number; priceCents: number }) {
  const { t, lang } = useT();
  return (
    <Shell>
      <h1 className="mt-1 font-serif text-3xl font-bold sm:text-4xl">{t('Affirmations for every part of your life')}</h1>
      <p className="mt-3 text-slate-600">{t('Try Inner Atlas free for {days} days. After that it is {price} a month, and you can cancel online at any time.', { days: trialDays, price: euro(priceCents, lang) })}</p>
      <Included />
      <button type="button" onClick={onSignIn} data-testid="plus-sign-in" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-500 cursor-pointer">
        <LogIn className="h-4 w-4" aria-hidden />{t('Sign in to start your free trial')}
      </button>
      <p className="mt-2 text-xs text-slate-500">{t('No payment details needed for the trial.')}</p>
    </Shell>
  );
}

/** The trial has ended: everything the reader saved is kept and returns when they subscribe. */
export function PaywallScreen({ access }: { access: InnerAtlasAccess }) {
  const { t } = useT();
  return (
    <Shell>
      <h1 className="mt-1 font-serif text-3xl font-bold sm:text-4xl" data-testid="plus-paywall">{t('Your free trial has ended')}</h1>
      <p className="mt-3 text-slate-600">{t('Your statements, notes and progress are saved. Subscribe to Inner Atlas Plus to carry on where you left off.')}</p>
      <Included />
      <SubscribeBox access={access} />
      <p className="mt-4 text-sm text-slate-600">{t('Inner Atlas is also part of BooksAtlas Plus Unlimited, together with the books and audiobooks.')} <Link href="/plus" className="font-bold text-indigo-700 underline underline-offset-2">{t('See Plus Unlimited')}</Link></p>
    </Shell>
  );
}

/** Trial days left, or the subscription with its renewal date and an online cancel button. */
export function PlusBar({ access, onChange, dark }: { access: InnerAtlasAccess; onChange: (a: InnerAtlasAccess) => void; dark: boolean }) {
  const { t, lang } = useT();
  const api = useEbookApi();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = dark ? 'bg-white/5 ring-white/10 text-slate-200' : 'bg-white ring-slate-200 text-slate-700';
  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const cancel = async (value: boolean) => { setBusy(true); try { onChange(await api.plusCancel(value)); } finally { setBusy(false); } };
  if (access.state === 'admin') return <p className={`mt-4 rounded-xl px-3 py-2 text-xs ring-1 ${box}`} data-testid="plus-bar">{t('Administrator: full access to Inner Atlas.')}</p>;
  if (access.state === 'trial') {
    return (
      <div className={`mt-4 rounded-xl px-4 py-3 text-sm ring-1 ${box}`} data-testid="plus-bar">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p><span className="font-semibold">{t('Free trial: {n} days left.', { n: access.daysLeft })}</span> {t('Then {price} a month.', { price: euro(access.priceCents, lang) })}</p>
          <button type="button" onClick={() => setOpen((v) => !v)} className="rounded-full bg-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer">{t('Subscribe now')}</button>
        </div>
        {open && <SubscribeBox access={access} compact />}
      </div>
    );
  }
  if (access.state !== 'active') return null;
  if (access.unlimited) {
    return (
      <p className={`mt-4 rounded-xl px-4 py-3 text-sm ring-1 ${box}`} data-testid="plus-bar">
        {t('Included in your BooksAtlas Plus Unlimited membership.')} <Link href="/plus" className="font-bold underline underline-offset-2">{t('Manage membership')}</Link>
      </p>
    );
  }
  return (
    <div className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm ring-1 ${box}`} data-testid="plus-bar">
      {access.alsoUnlimited && <p className="w-full font-semibold" data-testid="plus-double">{t('Your BooksAtlas Plus Unlimited membership already includes Inner Atlas. You can cancel this separate subscription.')}</p>}
      <p>{access.cancelAtPeriodEnd
        ? t('Inner Atlas Plus ends on {date}.', { date: day(access.renewsAt) })
        : t('Inner Atlas Plus renews on {date}.', { date: day(access.renewsAt) })}</p>
      <button type="button" disabled={busy} onClick={() => void cancel(!access.cancelAtPeriodEnd)} data-testid="plus-cancel"
        className="rounded-full px-4 py-1.5 text-xs font-bold ring-1 ring-current disabled:opacity-50 cursor-pointer">
        {access.cancelAtPeriodEnd ? t('Keep my subscription') : t('Cancel subscription')}
      </button>
    </div>
  );
}
