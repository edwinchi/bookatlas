import React from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import type { StudySubject } from '@workspace/bookatlas-catalog/study';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';
import type * as List from './dutchBookList';
import type { DutchBook } from './dutchBookList';
import { Labelled, Loading, Problem, SubjectBox, quiet, type Place } from './parts';
import { LEVEL_NAME, SUBJECT_NAME } from './studyData';

const GROUPS: { kind: DutchBook['kind']; title: string; text: string }[] = [
  { kind: 'aid', title: tk('Allowed at the exam'), text: tk('The information books for science subjects. Use your own edition while you study, so you find everything fast.') },
  { kind: 'exam', title: tk('Exam practice and summaries'), text: tk('Books to practise with real exam questions, or with all the exam material in short.') },
  { kind: 'method', title: tk('Books used at school'), text: tk('Your school chooses these and lends them to you for free. Ask your teacher which one you have before you buy one.') },
];
const FIRST = 12;

/** The study books of Dutch secondary schools, each with its cover and the publisher's own page. */
export function DutchBooks({ place, q }: { place: Place; q: string }) {
  const { t, tn } = useT();
  const [list, setList] = React.useState<typeof List | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const [subject, setSubject] = React.useState<StudySubject | ''>(place.subject);
  React.useEffect(() => { let live = true; setFailed(false); void import('./dutchBookList').then((m) => { if (live) setList(m); }).catch(() => { if (live) setFailed(true); }); return () => { live = false; }; }, [attempt]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = (list?.DUTCH_BOOKS ?? []).filter((b) => b.levels.includes(place.level) && list!.fitsSubject(b, place.level, subject)
    && words.every((w) => `${b.title} ${b.publisher} ${t(SUBJECT_NAME[b.subject])} ${b.isbn ?? ''}`.toLowerCase().includes(w)));
  return (
    <section aria-labelledby="dutch-books" data-testid="dutch-books" className="mb-10">
      <h3 id="dutch-books" className="font-serif text-xl font-bold text-slate-900">{t('Study books for {level}', { level: t(LEVEL_NAME[place.level]) })}{list && <span className="ml-2 font-sans text-sm font-normal text-slate-600">{tn(found.length, '{n} book', '{n} books')}</span>}</h3>
      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">{t('Books that schools in the Netherlands use. Choose one to go to the publisher, to find out more and order it.')}</p>
      <div className="my-4 max-w-xs"><Labelled label={t('Subject')}><SubjectBox all value={subject} onChange={setSubject} /></Labelled></div>
      {failed ? <Problem text={t('The books could not be loaded.')} retry={() => setAttempt((n) => n + 1)} /> : !list ? <Loading /> : !found.length ? <p className="text-sm text-slate-600">{t('No books found. Try another subject or word.')}</p>
        : <div className="space-y-8">{GROUPS.map((g) => <Group key={`${g.kind}-${place.level}-${subject}-${q}`} title={t(g.title)} text={t(g.text)} books={found.filter((b) => b.kind === g.kind)} />)}</div>}
    </section>
  );
}

function Group({ title, text, books }: { title: string; text: string; books: DutchBook[] }) {
  const { t } = useT();
  const [all, setAll] = React.useState(false);
  if (!books.length) return null;
  return (
    <section aria-label={title}>
      <h4 className="text-base font-bold text-slate-900">{title}</h4>
      <p className="mt-0.5 max-w-2xl text-sm text-slate-600">{text}</p>
      <ul className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {(all ? books : books.slice(0, FIRST)).map((b) => (
          <li key={b.url}>
            <a href={b.url} target="_blank" rel="noopener noreferrer" className="group block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
              <Cover book={b} />
              <span lang="nl" className="mt-2 line-clamp-3 hyphens-auto break-words text-[13px] font-bold leading-snug text-slate-900 group-hover:text-indigo-700">{b.title}</span>
              <span className="block text-xs text-slate-600">{b.publisher}</span>
              <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">{t('To the publisher')}<ExternalLink className="h-3 w-3" aria-hidden /><span className="sr-only">{t('(opens in a new tab)')}</span></span>
            </a>
          </li>
        ))}
      </ul>
      {!all && books.length > FIRST && <button type="button" onClick={() => setAll(true)} className={`${quiet} mt-4`}>{t('Show all {n}', { n: books.length })}</button>}
    </section>
  );
}

/** The publisher's own picture; without one, or when it does not load, a cover with the title. */
function Cover({ book }: { book: DutchBook }) {
  const { t } = useT();
  const [failed, setFailed] = React.useState(false);
  if (book.cover && !failed) return (
    // The exam books are photographed small, with a wide white edge.
    <span className="block aspect-[3/4] w-full overflow-hidden rounded-lg bg-white ring-1 ring-slate-200"><img src={book.cover} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`h-full w-full object-contain ${book.kind === 'exam' ? 'scale-[1.6]' : 'p-1.5'}`} /></span>
  );
  return (
    <span aria-hidden className="flex aspect-[3/4] w-full flex-col justify-between rounded-lg bg-gradient-to-br from-indigo-800 to-indigo-950 p-3 text-white">
      <BookOpen className="h-5 w-5 text-amber-300" />
      <span><span lang="nl" className="block hyphens-auto break-words font-serif text-base font-bold leading-tight">{book.title}</span><span className="mt-1 block text-[11px] text-indigo-100">{t(SUBJECT_NAME[book.subject])}</span></span>
    </span>
  );
}
