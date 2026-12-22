import React, { useEffect, useState } from 'react';
import { Headphones, Check, Loader2 } from 'lucide-react';
import { useT } from '../i18n';
import type { Book } from '../types';

/**
 * Audiobook bundles (owner request 2026-12-22, the "Morning Habits" money idea): several narrated free classics for
 * one low price. Shown on the home page from the first narrated book on; it can be bought once every book in it is
 * narrated. Buying it unlocks each audiobook; the eBooks stay free.
 */
interface BundleView {
  id: string;
  title: string;
  tagline: string;
  about: string;
  price: number;
  ready: number;
  total: number;
  separately: number | null;
  product: Book | null;
  books: { id: string; title: string; author: string; coverImage: string | null; ready: boolean; minutes: number | null }[];
}

interface Props {
  ownedIds: string[];
  onAddToCart: (book: Book, format: 'audiobook') => void;
}

export function AudioBundles({ ownedIds, onAddToCart }: Props) {
  const { t, formatPrice } = useT();
  const [bundles, setBundles] = useState<BundleView[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/catalog/bundles').then((r) => (r.ok ? r.json() : null)).then((d) => { if (!cancelled) setBundles(d?.bundles ?? []); }).catch(() => { if (!cancelled) setBundles([]); });
    return () => { cancelled = true; };
  }, []);
  // Nothing to show until at least one audiobook in a bundle is recorded.
  const shown = (bundles ?? []).filter((b) => b.ready > 0);
  if (!shown.length) return null;

  return (
    <div className="space-y-4">
      {shown.map((bundle) => {
        const owned = ownedIds.includes(bundle.id);
        const hours = Math.round(bundle.books.reduce((sum, b) => sum + (b.minutes ?? 0), 0) / 60);
        return (
          <section key={bundle.id} aria-labelledby={`${bundle.id}-title`} className="overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50 shadow-sm">
            <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-center">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-800">
                  <Headphones className="h-4 w-4" aria-hidden="true" />
                  {t('Audiobook bundle')}
                </div>
                <h2 id={`${bundle.id}-title`} className="text-2xl font-bold text-slate-950">{t(bundle.title)}</h2>
                <p className="text-sm font-semibold text-slate-700">{t(bundle.tagline)}</p>
                <p className="max-w-2xl text-sm leading-relaxed text-slate-600">{t(bundle.about)}</p>
                <ul className="flex flex-wrap gap-2" aria-label={t('Books in this bundle')}>
                  {bundle.books.map((b) => (
                    <li key={b.id} className="w-14" title={`${b.title} · ${b.author}`}>
                      <div className={`relative aspect-[2/3] overflow-hidden rounded-md border border-slate-200 bg-slate-100 ${b.ready ? '' : 'opacity-50'}`}>
                        {b.coverImage && <img src={b.coverImage} alt={b.title} loading="lazy" className="h-full w-full object-cover" />}
                        {!b.coverImage && <span className="absolute inset-0 grid place-items-center p-1 text-center text-[8px] font-semibold leading-tight text-slate-600">{b.title}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex min-w-[15rem] flex-col gap-2 rounded-xl border border-amber-200 bg-white p-4 text-center">
                <div className="text-3xl font-extrabold text-slate-950">{formatPrice(bundle.price)}</div>
                {bundle.separately && bundle.separately > bundle.price && (
                  <div className="text-xs text-slate-500">
                    <span className="line-through">{formatPrice(bundle.separately)}</span>{' '}{t('when bought one by one')}
                  </div>
                )}
                {bundle.product ? (
                  <>
                    <div className="text-xs text-slate-600">{t('{count} audiobooks · about {hours} hours of listening', { count: bundle.total, hours: Math.max(1, hours) })}</div>
                    <button
                      type="button"
                      disabled={owned}
                      onClick={() => bundle.product && onAddToCart(bundle.product, 'audiobook')}
                      className="mt-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 font-semibold text-white hover:bg-amber-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:bg-emerald-600"
                    >
                      {owned ? <><Check className="h-4 w-4" aria-hidden="true" />{t('Owned')}</> : t('Add the bundle to cart')}
                    </button>
                  </>
                ) : (
                  <div className="space-y-2 text-xs text-slate-600">
                    <div className="flex items-center justify-center gap-2 font-semibold text-amber-800">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      {t('Recording now: {ready} of {total} audiobooks ready', { ready: bundle.ready, total: bundle.total })}
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-amber-100" role="progressbar" aria-valuemin={0} aria-valuemax={bundle.total} aria-valuenow={bundle.ready} aria-label={t('Audiobooks ready')}>
                      <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.round((bundle.ready / bundle.total) * 100)}%` }} />
                    </div>
                    <p>{t('On sale as soon as every audiobook is recorded.')}</p>
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
