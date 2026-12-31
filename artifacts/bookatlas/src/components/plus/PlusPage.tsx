import React, { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, Check, Loader2, LogIn, Sparkles, UserPlus } from 'lucide-react';
import { Checkbox } from '../ui/checkbox';
import { useConfirm } from '../ui/confirm';
import { useAccount } from '../../auth/AuthContext';
import { useEbookApi, EbookApiError, type PlusMembership } from '../ebook/ebookApi';
import { euro } from '../inner-atlas/PlusScreens';
import { tk, useT } from '../../i18n';
import { PLUS_DAYS, PLUS_PRICE } from './plus';

const MEMBER = [
  tk('Every BooksAtlas book marked Plus, in full'),
  tk('Their audiobooks and the audiobooks of our free classics'),
  tk('Reading Companion, voice companion, Matchmaker and Live Search Radar'),
  tk('Inner Atlas, with every deck and tone'),
  tk('On every device, with your place, notes and highlights kept'),
] as const;
const FREE = [
  tk('Read every free book in full'),
  tk('Your library, wishlist, notes and highlights'),
  tk('Previews of every other book and audiobook'),
] as const;
const QUESTIONS = [
  [tk('How does the 28 days work?'), tk('You pay when you start and then once every 28 days, which is 13 payments a year. You can cancel online at any time; everything stays open until the 28 days you paid for are over.')],
  [tk('What is not included?'), tk('Books by other authors that are not marked Plus, because we sell those for their author, books sold by other shops, printed books, and services for authors such as audiobook production.')],
  [tk('Can I still buy a book?'), tk('Yes. A book or audiobook you buy stays yours, also after your membership ends.')],
] as const;

function List({ lines, light = false }: { lines: readonly string[]; light?: boolean }) {
  const { t } = useT();
  return (
    <ul className="mt-4 grid gap-2.5 text-sm">
      {lines.map((line) => <li key={line} className="flex items-start gap-2"><Check className={`mt-0.5 h-4 w-4 shrink-0 ${light ? 'text-amber-300' : 'text-emerald-600'}`} aria-hidden />{t(line)}</li>)}
    </ul>
  );
}

/** BooksAtlas Plus Unlimited (TASK-0033): what it opens, subscribing, and the member's own page. */
export default function PlusPage() {
  const { t, lang } = useT();
  const { account, loading, requireSignIn, refresh } = useAccount();
  const api = useEbookApi();
  const [membership, setMembership] = useState<PlusMembership | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiver, setWaiver] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** Paid, but Stripe has not confirmed it yet: no second payment is offered meanwhile. */
  const [pending, setPending] = useState(false);
  const [withdrawn, setWithdrawn] = useState<{ refundCents: number; emailed: boolean } | null>(null);
  const { confirm, dialog } = useConfirm();

  useEffect(() => {
    document.title = `${t('BooksAtlas Plus Unlimited')} | BooksAtlas`;
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!account) { setMembership(null); return; }
    let live = true;
    const params = new URLSearchParams(window.location.search);
    const session = params.get('paid') ? params.get('session_id') : null;
    setError('');
    (session ? api.membershipConfirm(session) : api.membership())
      .then((m) => {
        if (!live) return;
        setMembership(m);
        setPending(!!session && (m.state !== 'active' || !!m.gift));
        if (!session) return;
        // Paid: tell the member, and let the rest of the site see the membership.
        setWelcome(m.state === 'active' && !m.gift);
        if (m.state === 'active' && !m.gift) { window.history.replaceState(null, '', window.location.pathname); refresh(); }
        else setError(t('Your payment is still being confirmed. This page shows your membership as soon as it is; please check again in a minute.'));
      })
      .catch((e) => { if (live) setError(e instanceof EbookApiError ? e.message : t('Your membership could not be loaded. Please try again.')); });
    return () => { live = false; };
  }, [account?.id, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await work(); } catch (e) { setError(e instanceof EbookApiError ? e.message : t('Payments are not available just now. Please try again later.')); }
    setBusy(false);
  };
  const subscribe = () => run(async () => { window.location.href = (await api.membershipCheckout(waiver, lang)).url; await new Promise((r) => setTimeout(r, 8000)); });
  const cancel = (value: boolean) => run(async () => { setMembership(await api.membershipCancel(value)); });
  const withdraw = async () => {
    if (!(await confirm({ title: t('Withdraw from your membership?'), body: t('Plus Unlimited stops at once. You pay only for the days that have passed and get the rest back within 14 days.'), action: t('Confirm withdrawal'), destructive: true }))) return;
    await run(async () => { const done = await api.membershipWithdraw(); setWithdrawn(done); setMembership(done.membership); refresh(); });
  };

  const price = euro(membership?.priceCents ?? Math.round(PLUS_PRICE * 100), lang);
  const days = membership?.days ?? PLUS_DAYS;
  const date = membership?.renewsAt ? new Date(membership.renewsAt).toLocaleDateString(lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const button = 'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold cursor-pointer disabled:opacity-50';

  return (
    <main className="min-h-[100dvh] bg-slate-50 text-slate-900" data-testid="plus-page">
      {dialog}
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-slate-600 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden />{t('Back to BooksAtlas')}</Link>
        <h1 className="mt-3 font-serif text-3xl font-bold sm:text-4xl">{t('BooksAtlas Plus Unlimited')}</h1>
        <p className="mt-3 max-w-2xl text-slate-600">{t('Read and listen as much as you like for {price} every {days} days.', { price, days })}</p>

        {error && (
          <div role="alert" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <span className="min-w-0 flex-1">{error}</span>
            {account && (pending || !membership) && <button type="button" onClick={() => setAttempt((n) => n + 1)} className="min-h-11 rounded-lg bg-amber-900 px-4 text-xs font-bold text-white cursor-pointer">{t('Check my membership again')}</button>}
          </div>
        )}

        {withdrawn && (
          <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950" data-testid="plus-withdrawn">
            {t('Your withdrawal is recorded and your membership has ended. You get {amount} back within 14 days.', { amount: euro(withdrawn.refundCents, lang) })} {withdrawn.emailed && t('We emailed you a confirmation.')}
          </p>
        )}
        {membership?.innerAtlasSeparate && (
          <p className="mt-5 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950" data-testid="plus-double">
            {t('You also pay for Inner Atlas Plus. Plus Unlimited includes Inner Atlas, so you can cancel that separate subscription.')} <Link href="/inner-atlas" className="font-bold underline underline-offset-2">{t('Open Inner Atlas')}</Link>
          </p>
        )}

        <div className="mt-8 grid items-start gap-5 md:grid-cols-[3fr_2fr]">
          <section aria-labelledby="plus-member" className="rounded-2xl bg-indigo-950 p-6 text-white sm:p-8">
            <h2 id="plus-member" className="text-lg font-bold">{t('Plus Unlimited')}</h2>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2"><span className="text-3xl font-extrabold">{price}</span> <span className="text-sm text-indigo-200">{t('every {days} days', { days })}</span></p>
            <List lines={MEMBER} light />

            <div className="mt-6 border-t border-white/15 pt-5">
              {membership?.state === 'admin' ? <p className="text-sm" data-testid="plus-status">{t('Administrator: everything on BooksAtlas is open to you.')}</p>
                : membership?.state === 'active' && !membership.gift ? (
                  <div data-testid="plus-status">
                    {welcome && <p role="status" className="mb-2 text-base font-bold text-amber-300">{t('Welcome to Plus Unlimited. Everything is open to you now.')}</p>}
                    <p className="text-sm">{membership.cancelAtPeriodEnd ? t('Your membership ends on {date}. Until then everything stays open.', { date }) : t('Your membership is active and renews on {date}.', { date })}</p>
                    {membership.paymentProblem && <p className="mt-2 text-sm text-amber-300">{t('Your last payment did not go through. We try again automatically; please check that your payment method still works.')}</p>}
                    {membership.payUrl && <a href={membership.payUrl} className={`${button} mt-3 bg-amber-400 text-slate-950 hover:bg-amber-300`} data-testid="plus-pay">{t('Pay now or use another payment method')}</a>}
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      <Link href="/" className={`${button} bg-amber-400 text-slate-950 hover:bg-amber-300`}>{t('Start reading')}</Link>
                      <button type="button" disabled={busy} onClick={() => void cancel(!membership.cancelAtPeriodEnd)} data-testid="membership-cancel" className={`${button} ring-1 ring-white/40 hover:bg-white/10`}>
                        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{membership.cancelAtPeriodEnd ? t('Keep my subscription') : t('Cancel subscription')}
                      </button>
                    </div>
                    {membership.withdrawUntil && (
                      <button type="button" disabled={busy} onClick={() => void withdraw()} data-testid="plus-withdraw" className="mt-3 min-h-11 cursor-pointer text-left text-xs text-indigo-200 underline underline-offset-2 disabled:opacity-50">
                        {t('Withdraw within 14 days')}
                      </button>
                    )}
                  </div>
                ) : !account ? (
                  <button type="button" disabled={loading} onClick={() => requireSignIn('membership', '/plus')} data-testid="plus-sign-in" className={`${button} bg-amber-400 text-slate-950 hover:bg-amber-300`}>
                    <LogIn className="h-4 w-4" aria-hidden />{t('Sign in to subscribe')}
                  </button>
                ) : !membership ? (error ? null : <p role="status" className="flex items-center gap-2 text-sm text-indigo-200"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t('Loading your membership…')}</p>)
                : pending ? null : !membership.payments ? <p className="text-sm text-amber-200" data-testid="plus-soon">{membership.gift ? t('Your free Plus days run until {date}.', { date }) : t('Subscriptions open shortly. Please check back soon.')}</p>
                : (
                  <div data-testid="plus-subscribe">
                    {membership.gift && <p className="mb-4 text-sm font-semibold text-amber-300" data-testid="plus-gift">{t('Your free Plus days run until {date}. Subscribe to keep everything open after that.', { date })}</p>}
                    <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-indigo-100">
                      <Checkbox checked={waiver} onCheckedChange={(v) => setWaiver(v === true)} data-testid="plus-waiver" className="mt-0.5 border-indigo-200 data-[state=checked]:border-amber-400 data-[state=checked]:bg-amber-400 data-[state=checked]:text-slate-950" />
                      <span>{t('Start Plus Unlimited straight away. I can withdraw within 14 days and then pay only for the days that have passed.')}</span>
                    </label>
                    <button type="button" onClick={() => void subscribe()} disabled={!waiver || busy} data-testid="plus-start" className={`${button} mt-4 bg-amber-400 text-slate-950 hover:bg-amber-300`}>
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}{t('Subscribe for {price} every {days} days', { price, days })}
                    </button>
                    <p className="mt-2 text-xs text-indigo-200">{t('Renews every {days} days until you cancel. You pay safely through Stripe.', { days })}</p>
                  </div>
                )}
            </div>
          </section>

          <section aria-labelledby="plus-free" className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <h2 id="plus-free" className="text-lg font-bold">{t('Free account')}</h2>
            <p className="mt-1 text-3xl font-extrabold">{euro(0, lang)}</p>
            <List lines={FREE} />
            {!account && !loading && (
              <Link href="/sign-up?feature=membership&returnTo=%2Fplus" data-testid="plus-sign-up" className={`${button} mt-6 bg-white text-indigo-700 ring-1 ring-indigo-300 hover:bg-indigo-50`}>
                <UserPlus className="h-4 w-4" aria-hidden />{t('Create a free account')}
              </Link>
            )}
          </section>
        </div>

        <section aria-labelledby="plus-questions" className="mt-10 max-w-3xl">
          <h2 id="plus-questions" className="font-serif text-2xl font-bold">{t('Good to know')}</h2>
          <dl className="mt-4 divide-y divide-slate-200">
            {QUESTIONS.map(([q, a]) => <div key={q} className="py-4"><dt className="font-bold">{t(q)}</dt><dd className="mt-1 text-sm leading-relaxed text-slate-600">{t(a)}</dd></div>)}
          </dl>
        </section>
      </div>
    </main>
  );
}
