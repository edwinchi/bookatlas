import React, { useId, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, Check, Loader2, Rocket, X } from 'lucide-react';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';

/**
 * Launch packages (owner request 2026-12-25), with early access for the two paid ones. Bronze is what every author gets
 * today. Silver and Gold are not sold yet: the button reserves a place (email, optional book link) so the owner can see
 * which package authors want before building it. The wording says so plainly: nothing is paid, nothing is promised
 * beyond an email when it opens at the founding price. Reservations arrive as "launch" enquiries in the admin inbox.
 */
const TIERS = [
  {
    id: 'bronze', name: tk('Bronze'), title: tk('Publish'), price: 0, unit: tk('no fees, no subscription'),
    points: [tk('Your eBook in the BooksAtlas store, sold worldwide'), tk('You keep 81% of every sale'), tk('Your own author page and buy link'), tk('Easy to find on Google and in book search')],
  },
  {
    id: 'silver', name: tk('Silver'), title: tk('Launch kit'), price: 29, unit: tk('once, founding price'), popular: true,
    points: [tk('Everything in Bronze'), tk('We write your book description and keywords with you'), tk('A person checks your cover and first pages'), tk('Ready-made posts for your social media'), tk('Three short promo video scripts')],
  },
  {
    id: 'gold', name: tk('Gold'), title: tk('Launch for you'), price: 199, unit: tk('per launch'),
    points: [tk('Everything in Silver'), tk('We set up your whole launch for you'), tk('Promo images in every social media size'), tk('Featured on the BooksAtlas home page in your launch week')],
  },
] as const;
type TierId = typeof TIERS[number]['id'];

export function LaunchPackages({ onPublish }: { onPublish: () => void }) {
  const { t, formatPrice } = useT();
  const [open, setOpen] = useState<Exclude<TierId, 'bronze'> | null>(null);
  const [email, setEmail] = useState('');
  const [link, setLink] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const id = useId();
  const tier = TIERS.find((x) => x.id === open);

  const reserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!open) return;
    setState('sending'); setError('');
    try {
      const res = await fetch('/api/book-enquiries', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ topic: 'launch', launchTier: open, email, title: link, name: '', message: '', website: '' }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || t('Your reservation could not be sent. Please try again.'));
      setState('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Your reservation could not be sent. Please try again.'));
      setState('idle');
    }
  };
  const close = () => { setOpen(null); setState('idle'); setError(''); };

  return (
    <div data-testid="launch-packages">
      <div className="grid gap-5 lg:grid-cols-3">
        {TIERS.map((x) => {
          const popular = 'popular' in x && x.popular;
          return (
            <div key={x.id} className={`relative flex flex-col rounded-3xl p-6 ring-1 ${popular ? 'bg-slate-950 text-white ring-slate-950 shadow-xl shadow-indigo-900/20' : 'bg-white text-slate-900 ring-slate-200'}`}>
              {popular && <span className="absolute -top-3 left-6 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-950">{t('Recommended')}</span>}
              <p className={`text-xs font-bold uppercase tracking-wider ${popular ? 'text-amber-300' : 'text-indigo-600'}`}>{t(x.name)}</p>
              <h3 className="mt-1 font-serif text-2xl font-bold">{t(x.title)}</h3>
              <p className="mt-3 font-serif text-4xl font-bold">{x.price === 0 ? t('Free') : formatPrice(x.price)}</p>
              <p className={`text-xs ${popular ? 'text-slate-300' : 'text-slate-500'}`}>{t(x.unit)}</p>
              <ul className={`mt-5 flex-1 space-y-2 text-sm ${popular ? 'text-slate-200' : 'text-slate-700'}`}>
                {x.points.map((p) => <li key={p} className="flex gap-2"><Check className={`mt-0.5 h-4 w-4 shrink-0 ${popular ? 'text-amber-400' : 'text-indigo-600'}`} aria-hidden />{t(p)}</li>)}
              </ul>
              {x.id === 'bronze' ? (
                <button type="button" onClick={onPublish} className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-500 cursor-pointer">{t('Publish free')}<ArrowRight className="h-4 w-4" aria-hidden /></button>
              ) : (
                <>
                  <button type="button" onClick={() => setOpen(x.id)} data-testid={`launch-reserve-${x.id}`}
                    className={`mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold cursor-pointer ${popular ? 'bg-amber-400 text-slate-950 hover:bg-amber-300' : 'bg-slate-950 text-white hover:bg-slate-800'}`}>
                    {t('Reserve early access')}<ArrowRight className="h-4 w-4" aria-hidden />
                  </button>
                  <p className={`mt-2 text-center text-[11px] ${popular ? 'text-slate-400' : 'text-slate-500'}`}>{t('Opening soon. Nothing to pay now.')}</p>
                </>
              )}
            </div>
          );
        })}
      </div>

      <Dialog.Root open={!!open} onOpenChange={(v) => { if (!v) close(); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-sm" />
          <Dialog.Content aria-describedby={`${id}-d`} className="fixed inset-x-0 bottom-0 z-[91] rounded-t-3xl bg-white p-6 shadow-2xl outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[min(28rem,94vw)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3">
              <Dialog.Title className="flex items-center gap-2 font-serif text-xl font-bold text-slate-900"><Rocket className="h-5 w-5 text-indigo-600" aria-hidden />{tier ? t('Reserve {tier}', { tier: `${t(tier.name)} · ${t(tier.title)}` }) : ''}</Dialog.Title>
              <Dialog.Close aria-label={t('Close')} className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="h-5 w-5" /></Dialog.Close>
            </div>
            {state === 'sent' ? (
              <div role="status" className="mt-4 space-y-3 text-sm text-slate-700">
                <p className="flex items-center gap-2 font-semibold text-emerald-800"><Check className="h-5 w-5" aria-hidden />{t('Your place is reserved.')}</p>
                <p>{t('We email you as soon as this package opens, at the founding price. Nothing is charged until you say yes.')}</p>
                <button type="button" onClick={close} className="mt-2 h-11 rounded-xl bg-slate-900 px-6 font-bold text-white hover:bg-slate-700 cursor-pointer">{t('Done')}</button>
              </div>
            ) : (
              <form onSubmit={reserve} className="mt-3 space-y-4">
                <Dialog.Description id={`${id}-d`} className="text-sm text-slate-600">{tier ? t('This package is not open yet. Leave your email and we will tell you first, at {price}. Nothing to pay now.', { price: formatPrice(tier.price) }) : ''}</Dialog.Description>
                <label className="block text-xs font-semibold text-slate-700">{t('Email')}
                  <input required type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="launch-email"
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">{t('Your book or store page')} <span className="font-normal text-slate-500">{t('(optional)')}</span>
                  <input type="text" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://"
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
                </label>
                {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
                <p className="text-[11px] leading-relaxed text-slate-500">{t('We use your email only to tell you when this package opens, and delete it after 12 months.')}</p>
                <button type="submit" disabled={state === 'sending'} data-testid="launch-submit" className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60 cursor-pointer">
                  {state === 'sending' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}{t('Reserve my place')}
                </button>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
