import React from 'react';
import { Link } from 'wouter';
import { useT } from '../../i18n';
import type { Book } from '../../types';
import { DutchBooks } from './DutchBooks';
import { Heading, Loading, Problem, field, Labelled, quiet, type PanelProps } from './parts';
import { BOOK_SHELVES } from './studyData';

/** Study books from the shop, per country. */
export function BooksPanel({ place }: Pick<PanelProps, 'place'>) {
  const { t } = useT();
  const dutch = place.country === 'nl' && place.level !== 'mbo' && place.level !== 'nl-higher'; // no list for those two yet
  const [typed, setTyped] = React.useState('');
  const [q, setQ] = React.useState('');
  React.useEffect(() => { const timer = setTimeout(() => setQ(typed.trim()), 400); return () => clearTimeout(timer); }, [typed]);
  return (
    <div>
      <Heading title={t('Study books')}>{dutch ? t('First the study books for your level, with where to get them. Below them, books you can read here with the Reading Companion, quizzes and flashcards.') : t('Read them in your browser with the Reading Companion, quizzes and flashcards. Free classics are free for registered members.')}</Heading>
      <div className="mb-6 max-w-md"><Labelled label={t('Search by title, author or subject')}><input type="search" maxLength={80} value={typed} onChange={(e) => setTyped(e.target.value)} className={field} /></Labelled></div>
      {dutch && <DutchBooks key={place.level} place={place} q={q} />}
      <div className="space-y-8">{BOOK_SHELVES[place.country].map((s) => <Shelf key={`${place.country}-${s.genre}`} genre={s.genre} title={t(s.title)} q={q} />)}</div>
    </div>
  );
}

function Shelf({ genre, title, q }: { genre: string; title: string; q: string }) {
  const { t, tn, formatPrice } = useT();
  const [got, setGot] = React.useState<{ books: Partial<Book>[]; total: number; hasMore: boolean } | null>(null);
  const [page, setPage] = React.useState(1);
  const [error, setError] = React.useState('');
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => { setPage(1); }, [genre, q]);
  React.useEffect(() => {
    const stop = new AbortController();
    setError('');
    fetch(`/api/catalog/search?${new URLSearchParams({ genre, limit: '12', page: String(page), ...(q ? { q } : {}) })}`, { signal: stop.signal })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((d) => setGot((old) => ({ ...d, books: page > 1 && old ? [...old.books, ...d.books.filter((b: Partial<Book>) => !old.books.some((x) => x.id === b.id))] : d.books })))
      .catch(() => { if (!stop.signal.aborted) setError(t('The books could not be loaded.')); });
    return () => stop.abort();
  }, [genre, q, page, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section aria-label={title}>
      <h3 className="text-base font-bold text-slate-900">{title}{got && <span className="ml-2 text-sm font-normal text-slate-600">{tn(got.total, '{n} book', '{n} books')}</span>}</h3>
      <Problem text={error} retry={() => setAttempt((n) => n + 1)} />
      {!got ? !error && <Loading /> : (
        <>
          <ul className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {got.books.map((b) => (
              <li key={b.id}><Link href={`/books/${encodeURIComponent(b.id!)}`} className="group block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                <img src={b.coverImage} alt="" loading="lazy" className="aspect-[2/3] w-full rounded-lg bg-slate-200 object-cover shadow-sm" />
                <span className="mt-2 line-clamp-2 block text-[13px] font-bold leading-snug text-slate-900 group-hover:text-indigo-700">{b.title}</span>
                <span className="block truncate text-xs text-slate-600">{b.author}</span>
                <span className="block text-xs font-semibold text-slate-800">{b.price ? formatPrice(b.price) : t('Free for members')}</span>
              </Link></li>
            ))}
          </ul>
          {got.hasMore && <button type="button" onClick={() => setPage((n) => n + 1)} className={`${quiet} mt-4`}>{t('Show more')}</button>}
        </>
      )}
    </section>
  );
}
