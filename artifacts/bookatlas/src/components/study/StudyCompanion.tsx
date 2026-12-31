import React from 'react';
import { GraduationCap, HelpCircle, Lightbulb, ListChecks, Loader2, MessageCircleQuestion, PencilRuler, type LucideIcon } from 'lucide-react';
import { COMPANION_FREE, COMPANION_MODES, type CompanionMode, type StudySubject } from '@workspace/bookatlas-catalog/study';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';
import { SelectBox } from '../ui/select-box';
import { Labelled, LevelBox, Problem, SignInBox, SubjectBox, field, message, primary, useStudySignIn, type Place } from './parts';
import type { StudyApi } from './useStudyApi';

const MODES: Record<CompanionMode, { icon: LucideIcon; label: string; hint: string }> = {
  explain: { icon: Lightbulb, label: tk('Explain'), hint: tk('What does the question ask, and what do you need to know?') },
  hint: { icon: HelpCircle, label: tk('Give a hint'), hint: tk('A push in the right direction, without the answer.') },
  check: { icon: ListChecks, label: tk('Check my answer'), hint: tk('Write your answer and compare it with the marking scheme.') },
  practice: { icon: PencilRuler, label: tk('Practise more'), hint: tk('Three new questions of the same kind, with answers.') },
  ask: { icon: MessageCircleQuestion, label: tk('study::Ask'), hint: tk('Ask anything about this subject.') },
};

/** What an open paper gives the Study Companion. */
export interface PaperContext { questions: number[]; question: number | null; setQuestion: (n: number | null) => void; page: number; /** The questions have no known place, so the student opens the page. */ choosePage: boolean; /** The question or page with its sources, as text and as pictures, and its part of the marking scheme. */ material: (forCheck: boolean) => Promise<{ passage: string; pictures: string[]; scheme: string }>; hasScheme: boolean; /** Parts of the exam that are too large to open here. */ unseen: string[]; /** Neither the open page nor the question can be shown to the Study Companion. */ nothingToSee: boolean }

interface Turn { id: number; mode: CompanionMode; about: string; asked: string; answer: string }

export function StudyCompanion({ api, place, setPlace, subject, paper, section }: { api: StudyApi; place: Place; setPlace?: (p: Place) => void; subject: StudySubject | ''; paper?: PaperContext; section: string }) {
  const { t, tn } = useT();
  const { account } = useStudySignIn(section);
  const [mode, setMode] = React.useState<CompanionMode>(paper ? 'explain' : 'ask');
  const [text, setText] = React.useState('');
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [left, setLeft] = React.useState<number | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const writes = !paper || mode === 'ask' || mode === 'check';
  const blind = !writes && !!paper?.nothingToSee;
  // "B" is a whole answer to a multiple-choice question, when the Study Companion knows which question.
  const missing = blind || (writes && text.trim().length < (mode === 'check' && paper && !(paper.nothingToSee && paper.question === null) ? 1 : 2));

  const send = async () => {
    setBusy(true); setError('');
    try {
      const { passage, pictures, scheme } = paper ? await paper.material(mode === 'check') : { passage: '', pictures: [], scheme: '' };
      const got = await api.companion({ mode, country: place.country, level: place.level, subject: subject || 'other', ...(text.trim() && writes ? { question: text.trim() } : {}), ...(paper?.question ? { about: paper.question } : {}), ...(passage ? { passage } : {}), ...(pictures.length ? { pictures } : {}), ...(scheme ? { scheme } : {}) });
      const about = paper ? (paper.question ? t('Question {n}', { n: paper.question }) : t('Page {n}', { n: paper.page })) : '';
      setTurns((all) => [{ id: Date.now(), mode, about, asked: writes ? text.trim() : '', answer: got.answer }, ...all].slice(0, 20));
      setLeft(got.left);
      if (writes && mode !== 'check') setText('');
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  };

  if (!account) return <SignInBox section={section}>{t('The Study Companion is free for members: {n} answers a day. Sign in or create a free account to use it.', { n: COMPANION_FREE })}</SignInBox>;
  return (
    <div data-testid="study-companion">
      {!paper && setPlace && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <Labelled label={t('Level')}><LevelBox place={place} onChange={(level) => setPlace({ ...place, level })} /></Labelled>
          <Labelled label={t('Subject')}><SubjectBox value={place.subject} onChange={(s) => setPlace({ ...place, subject: s })} /></Labelled>
        </div>
      )}
      <div role="group" aria-label={t('What should the Study Companion do?')} className="flex flex-wrap gap-2">
        {COMPANION_MODES.map((m) => {
          const { icon: Icon, label } = MODES[m];
          return <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold ring-1 ring-inset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${mode === m ? 'bg-indigo-700 text-white ring-indigo-700' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'}`}><Icon className="h-4 w-4" aria-hidden />{t(label)}</button>;
        })}
      </div>
      <p className="mt-2 text-[13px] text-slate-600">{t(MODES[mode].hint)}</p>
      <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); if (!busy && !missing) void send(); }}>
        {paper && (
          <Labelled label={t('study::About')}>
            <SelectBox value={paper.question ?? ''} onChange={(e) => paper.setQuestion(e.target.value ? Number(e.target.value) : null)} className={field}>
              <option value="">{t('The page that is open ({n})', { n: paper.page })}</option>
              {paper.questions.map((n) => <option key={n} value={n}>{t('Question {n}', { n })}</option>)}
            </SelectBox>
          </Labelled>
        )}
        {!!paper?.unseen.length && <p data-testid="unseen" className="rounded-xl bg-amber-50 p-3 text-[13px] leading-relaxed text-amber-950 ring-1 ring-inset ring-amber-200">{t('Too large to open here, so the Study Companion cannot see it: {files}.', { files: paper.unseen.join(', ') })} {t('Copy the text you need help with from the official site and use “Ask”.')}</p>}
        {paper?.choosePage && paper.question !== null && <p className="text-xs text-slate-600">{t('Open the page with this question in the paper, so that the Study Companion sees it.')}</p>}
        {writes && (
          <Labelled label={mode === 'check' ? t('Your answer') : mode === 'ask' ? t('Your question') : t('The question or topic')} hint={mode === 'check' && !paper ? t('Write the exam question first, then your answer.') : undefined}>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={paper ? 4 : 5} maxLength={2000} className={field} />
          </Labelled>
        )}
        <button type="submit" disabled={busy || missing} className={`${primary} w-full sm:w-auto`}>{busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <GraduationCap className="h-4 w-4" aria-hidden />}{busy ? t('One moment…') : t(MODES[mode].label)}</button>
        {mode === 'check' && paper && !paper.hasScheme && <p className="text-xs text-slate-600">{t('There is no marking scheme with this paper, so your answer is checked without one.')}</p>}
      </form>
      <Problem text={error} />
      {left !== null && <p className="mt-2 text-xs text-slate-600">{tn(left, '{n} answer left today', '{n} answers left today')}</p>}
      <div aria-live="polite" className="mt-4 space-y-3">
        {turns.map((turn) => (
          <article key={turn.id} className="rounded-2xl bg-indigo-50/70 p-4 ring-1 ring-indigo-100">
            <h3 className="text-xs font-bold text-indigo-900">{[turn.about, t(MODES[turn.mode].label)].filter(Boolean).join(' · ')}</h3>
            {turn.asked && <p className="mt-1 whitespace-pre-line border-l-2 border-indigo-300 pl-3 text-[13px] text-slate-600">{turn.asked}</p>}
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-900">{turn.answer}</p>
          </article>
        ))}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-slate-600">{t('Answers are made by AI and can be wrong; the official marking scheme decides. The Study Companion sees the text and the pictures of the page you study. Leave out names and contact details.')}</p>
    </div>
  );
}
