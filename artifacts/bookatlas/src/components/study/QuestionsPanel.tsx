import React from 'react';
import { ArrowLeft, Check, MessageSquarePlus, Search, Trash2 } from 'lucide-react';
import type { StudyLevel, StudySubject } from '@workspace/bookatlas-catalog/study';
import { useT } from '../../i18n';
import { useConfirm } from '../ui/confirm';
import { SelectBox } from '../ui/select-box';
import { Heading, Labelled, Loading, Problem, ReportButton, SubjectBox, btn, card, field, message, primary, quiet, useStudySignIn, type PanelProps } from './parts';
import { LEVEL_NAME, SUBJECT_NAME } from './studyData';
import type { QuestionPage, StudyQuestion } from './useStudyApi';

export function QuestionsPanel({ api, place, setPlace }: PanelProps) {
  const { t, tn, formatDate } = useT();
  const { account, signIn } = useStudySignIn('questions');
  const [show, setShow] = React.useState<'all' | 'open' | 'mine'>('all');
  const [typed, setTyped] = React.useState('');
  const [q, setQ] = React.useState('');
  const [list, setList] = React.useState<StudyQuestion[] | null>(null);
  const [error, setError] = React.useState('');
  const [round, setRound] = React.useState(0);
  const [asking, setAsking] = React.useState(false);
  const [open, setOpen] = React.useState<string | null>(null);
  React.useEffect(() => { const timer = setTimeout(() => setQ(typed.trim()), 400); return () => clearTimeout(timer); }, [typed]);
  React.useEffect(() => {
    let live = true;
    setError('');
    api.questions(show === 'mine' ? { mine: '1' } : { country: place.country, level: place.level, subject: place.subject || undefined, q: q || undefined, open: show === 'open' ? '1' : undefined })
      .then((l) => { if (live) setList(l); }).catch((e) => { if (live) { setList([]); setError(message(e)); } });
    return () => { live = false; };
  }, [api, show, q, place.country, place.level, place.subject, round]);
  if (open) return <Question id={open} api={api} onBack={() => { setOpen(null); setRound((n) => n + 1); }} />;
  return (
    <div>
      <Heading title={t('Questions and answers')}>{t('Stuck on something? Ask other students and teachers of {level}, or help someone with an answer.', { level: t(LEVEL_NAME[place.level]) })}</Heading>
      <div className="grid gap-3 sm:grid-cols-3">
        <Labelled label={t('Subject')}><SubjectBox all value={place.subject} onChange={(subject) => setPlace({ ...place, subject })} /></Labelled>
        <Labelled label={t('Show')}><SelectBox value={show} onChange={(e) => { const v = e.target.value as typeof show; if (v === 'mine' && !account) signIn(); else setShow(v); }} className={field}><option value="all">{t('All questions')}</option><option value="open">{t('Without an answer')}</option><option value="mine">{t('My questions')}</option></SelectBox></Labelled>
        <Labelled label={t('Search')}><input type="search" value={typed} maxLength={80} onChange={(e) => setTyped(e.target.value)} className={field} /></Labelled>
      </div>
      <div className="mt-4">{asking ? <AskForm api={api} place={place} setPlace={setPlace} onDone={(made) => { setAsking(false); if (made) setOpen(made.id); }} /> : <button type="button" className={primary} onClick={() => (account ? setAsking(true) : signIn())}><MessageSquarePlus className="h-4 w-4" aria-hidden />{t('Ask a question')}</button>}</div>
      <Problem text={error} retry={() => setRound((n) => n + 1)} />
      {list === null ? <Loading /> : list.length === 0 ? !error && <p className="mt-6 flex items-center gap-2 text-sm text-slate-600"><Search className="h-4 w-4" aria-hidden />{t('No questions here yet.')}</p> : (
        <ul className="mt-5 space-y-3" data-testid="question-list">
          {list.map((item) => (
            <li key={item.id}><button type="button" onClick={() => setOpen(item.id)} className={`${card} block w-full cursor-pointer text-left hover:ring-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}>
              <span className="block font-bold text-slate-900">{item.title}</span>
              <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">{t(SUBJECT_NAME[item.subject as StudySubject] ?? item.subject)} · {t(LEVEL_NAME[item.level as StudyLevel] ?? item.level)} · {item.name} · {formatDate(item.date, { day: 'numeric', month: 'short' })}<b className={item.solved ? 'text-emerald-800' : 'text-slate-800'}>{item.solved ? t('Solved') : tn(item.answers, '{n} answer', '{n} answers')}</b></span>
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AskForm({ api, place, setPlace, onDone }: Pick<PanelProps, 'api' | 'place' | 'setPlace'> & { onDone: (made: StudyQuestion | null) => void }) {
  const { t } = useT();
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { onDone(await api.ask({ country: place.country, level: place.level, subject: place.subject, title, body })); } catch (err) { setError(message(err)); setBusy(false); }
  };
  return (
    <form onSubmit={(e) => void send(e)} className={`${card} space-y-4`}>
      <Labelled label={t('Subject')}><SubjectBox value={place.subject} onChange={(subject) => setPlace({ ...place, subject })} /></Labelled>
      <Labelled label={t('Your question in one sentence')}><input required minLength={10} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} className={field} /></Labelled>
      <Labelled label={t('More about it (optional)')} hint={t('Say what you tried. Leave out phone numbers, e-mail addresses and links.')}><textarea rows={4} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} className={field} /></Labelled>
      <Problem text={error} />
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className={primary}>{busy ? t('Sending…') : t('Place my question')}</button><button type="button" className={quiet} onClick={() => onDone(null)}>{t('Cancel')}</button></div>
    </form>
  );
}

function Question({ id, api, onBack }: { id: string; api: PanelProps['api']; onBack: () => void }) {
  const { t, tn, formatDate } = useT();
  const { account, signIn } = useStudySignIn('questions');
  const { confirm, dialog } = useConfirm();
  const [page, setPage] = React.useState<QuestionPage | null>(null);
  const [text, setText] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const load = React.useCallback(() => { setError(''); api.question(id).then(setPage).catch((e) => setError(message(e))); }, [api, id]);
  React.useEffect(load, [load, account?.id]);
  const act = async (fn: () => Promise<void>) => { setBusy(true); setError(''); try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  const remove = async (postId: string, whole: boolean) => {
    if (!(await confirm({ title: whole ? t('Delete this question and its answers?') : t('Delete this answer?'), action: t('Delete'), destructive: true }))) return;
    await act(async () => { await api.removePost(postId); if (whole) onBack(); else load(); });
  };
  const when = (d: string) => formatDate(d, { day: 'numeric', month: 'long', year: 'numeric' });
  const del = 'inline-flex min-h-11 cursor-pointer items-center gap-1 text-xs font-semibold text-slate-600 hover:text-rose-700';
  return (
    <div>
      {dialog}
      <button type="button" onClick={onBack} className={`${btn} -ml-3 px-3 text-indigo-700 hover:bg-indigo-50`}><ArrowLeft className="h-4 w-4" aria-hidden />{t('All questions')}</button>
      <Problem text={error} retry={page ? undefined : load} />
      {!page ? !error && <Loading /> : (
        <>
          <article className={`${card} mt-2`}>
            <p className="text-xs text-slate-600">{t(SUBJECT_NAME[page.subject as StudySubject] ?? page.subject)} · {t(LEVEL_NAME[page.level as StudyLevel] ?? page.level)}</p>
            <h2 className="mt-1 font-serif text-xl font-bold text-slate-900">{page.title}</h2>
            {page.body && page.body !== page.title && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-800">{page.body}</p>}
            {page.hidden && <p className="mt-2 text-sm font-semibold text-amber-800">{t('Hidden after a report. We are checking it.')}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-x-4 text-xs text-slate-600"><span>{page.name} · {when(page.date)}</span>{page.canDelete && <button type="button" onClick={() => void remove(page.id, true)} className={del}><Trash2 className="h-3.5 w-3.5" aria-hidden />{t('Delete')}</button>}{!page.mine && <ReportButton api={api} kind="post" id={page.id} section="questions" />}</div>
          </article>
          <h3 className="mb-3 mt-6 font-bold text-slate-900">{tn(page.list.length, '{n} answer', '{n} answers')}</h3>
          <ul className="space-y-3">
            {page.list.map((a) => (
              <li key={a.id} className={`${card} ${a.best ? '!ring-2 !ring-emerald-500' : ''}`}>
                {a.best && <p className="mb-1 flex items-center gap-1 text-xs font-bold text-emerald-800"><Check className="h-4 w-4" aria-hidden />{t('Best answer')}</p>}
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-800">{a.body}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 text-xs text-slate-600"><span>{a.name} · {when(a.date)}</span>
                  {page.mine && <button type="button" disabled={busy} onClick={() => void act(async () => setPage(await api.best(page.id, a.best ? null : a.id)))} className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-xs font-semibold text-indigo-700"><Check className="h-3.5 w-3.5" aria-hidden />{a.best ? t('Not the best answer') : t('This helped me most')}</button>}
                  {a.canDelete && <button type="button" onClick={() => void remove(a.id, false)} className={del}><Trash2 className="h-3.5 w-3.5" aria-hidden />{t('Delete')}</button>}
                  {!a.mine && <ReportButton api={api} kind="post" id={a.id} section="questions" />}
                </div>
              </li>
            ))}
          </ul>
          {account
            ? <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); void act(async () => { setPage(await api.answer(page.id, text)); setText(''); }); }}>
              <Labelled label={t('Your answer')} hint={t('Explain the steps, not only the result.')}><textarea required rows={5} maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} className={field} /></Labelled>
              <button type="submit" disabled={busy || text.trim().length < 2} className={primary}>{t('Place my answer')}</button>
            </form>
            : <button type="button" onClick={signIn} className={`${primary} mt-5`}>{t('Sign in to answer')}</button>}
        </>
      )}
    </div>
  );
}
