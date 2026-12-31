import React from 'react';
import { ExternalLink, Flag, Loader2, LogIn } from 'lucide-react';
import { STUDY_LEVELS, STUDY_REPORT_REASONS, STUDY_SOURCES, STUDY_SUBJECTS, type StudyCountry, type StudyLevel, type StudyReportReason, type StudySourceGroup, type StudySubject } from '@workspace/bookatlas-catalog/study';
import { useAccount } from '../../auth/AuthContext';
import { useT } from '../../i18n';
import { SelectBox } from '../ui/select-box';
import { LEVEL_NAME, REASON_NAME, SOURCE_TEXT, SUBJECT_NAME } from './studyData';
import type { StudyApi } from './useStudyApi';

/** What the student studies: chosen once, kept on this device. */
export interface Place { country: StudyCountry; level: StudyLevel; subject: StudySubject | '' }
export interface PanelProps { api: StudyApi; place: Place; setPlace: (p: Place) => void; go: (section: string) => void }

export const btn = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold cursor-pointer disabled:cursor-default disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2';
export const primary = `${btn} bg-indigo-700 text-white hover:bg-indigo-600`;
export const quiet = `${btn} bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-50`;
export const field = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
export const card = 'rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:p-5';
export const message = (err: unknown) => (err instanceof Error ? err.message : '');

export function Heading({ title, children }: { title: string; children?: React.ReactNode }) {
  return <header className="mb-5"><h2 className="font-serif text-2xl font-bold text-slate-900">{title}</h2>{children && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">{children}</p>}</header>;
}
export function Loading() { const { t } = useT(); return <p role="status" className="flex items-center gap-2 py-6 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />{t('Loading…')}</p>; }
export function Problem({ text, retry }: { text: string; retry?: () => void }) {
  const { t } = useT();
  return text ? <div role="alert" className="my-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><span className="min-w-0 flex-1">{text}</span>{retry && <button type="button" onClick={retry} className="min-h-11 cursor-pointer rounded-lg bg-amber-800 px-4 text-xs font-bold text-white">{t('Try again')}</button>}</div> : null;
}
export function Labelled({ label, children, hint }: { label: string; children: React.ReactElement<{ id?: string }>; hint?: string }) {
  const id = React.useId();
  return <div className="min-w-0"><label htmlFor={id} className="mb-1 block text-sm font-semibold text-slate-800">{label}</label>{React.cloneElement(children, { id })}{hint && <p className="mt-1 text-xs text-slate-600">{hint}</p>}</div>;
}

/** Signing in comes back to the same part of Study Together. */
export function useStudySignIn(section: string) {
  const { account, requireSignIn } = useAccount();
  return { account, signIn: () => requireSignIn('study', `/study-together?part=${section}`) };
}
export function SignInBox({ section, children }: { section: string; children: React.ReactNode }) {
  const { t } = useT();
  const { signIn } = useStudySignIn(section);
  return <div className={`${card} flex flex-wrap items-center gap-4`}><p className="min-w-0 flex-1 basis-60 text-sm text-slate-700">{children}</p><button type="button" onClick={signIn} className={primary}><LogIn className="h-4 w-4" aria-hidden />{t('Sign in or create a free account')}</button></div>;
}

export function LevelBox({ place, onChange, id }: { place: Place; onChange: (level: StudyLevel) => void; id?: string }) {
  const { t } = useT();
  return <SelectBox id={id} value={place.level} onChange={(e) => onChange(e.target.value as StudyLevel)} className={field} aria-label={t('Level')}>{STUDY_LEVELS[place.country].map((l) => <option key={l} value={l}>{t(LEVEL_NAME[l])}</option>)}</SelectBox>;
}
export function SubjectBox({ value, onChange, all, id }: { value: string; onChange: (s: StudySubject | '') => void; all?: boolean; id?: string }) {
  const { t, lang } = useT();
  const names = STUDY_SUBJECTS.filter((s) => s !== 'other').map((s) => [s, t(SUBJECT_NAME[s])] as const).sort((a, b) => a[1].localeCompare(b[1], lang));
  return (
    <SelectBox id={id} value={value} onChange={(e) => onChange(e.target.value as StudySubject | '')} className={field} aria-label={t('Subject')}>
      <option value="">{all ? t('All subjects') : t('Choose a subject')}</option>
      {names.map(([s, name]) => <option key={s} value={s}>{name}</option>)}
      <option value="other">{t(SUBJECT_NAME.other)}</option>
    </SelectBox>
  );
}

/** Official sites for a country, with when they were last checked. */
export function Sources({ api, country, group, level }: { api: StudyApi; country: StudyCountry; group: StudySourceGroup; level?: string }) {
  const { t, formatDate } = useT();
  const [state, setState] = React.useState<Awaited<ReturnType<StudyApi['sources']>>>([]);
  React.useEffect(() => { let live = true; api.sources().then((s) => { if (live) setState(s); }).catch(() => undefined); return () => { live = false; }; }, [api]);
  const list = STUDY_SOURCES.filter((s) => s.group === group && (s.country === country || (group === 'scholarship' && s.country === 'world'))
    // Cambridge has a page per level; the GCE Board and the Office du Baccalauréat each hold their own exams.
    && !(level === 'igcse' && s.id === 'world-a-level') && !(level === 'a-level' && s.id === 'world-igcse')
    && !(group === 'papers' && level && (/^gce/.test(level) ? /obc/.test(s.id) : /^(?:probatoire|bac)$/.test(level) && /gce/.test(s.id))));
  if (!list.length) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2" data-testid={`sources-${group}`}>
      {list.map((s) => {
        const now = state.find((x) => x.id === s.id);
        return (
          <li key={s.id}>
            <a href={s.url} target="_blank" rel="noreferrer" className={`${card} flex h-full flex-col transition-shadow hover:ring-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}>
              <span className="flex items-start justify-between gap-2 font-bold text-slate-900">{s.name}<ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-label={t('opens in a new tab')} /></span>
              <span className="mt-1 flex-1 text-sm leading-relaxed text-slate-600">{t(SOURCE_TEXT[s.id])}</span>
              {now?.down ? <span className="mt-2 text-xs font-semibold text-amber-800">{t('This site did not answer at our last checks.')}</span>
                : now?.checkedAt && <span className="mt-2 text-xs text-slate-500">{t('Checked on {date}', { date: formatDate(now.checkedAt, { day: 'numeric', month: 'long', year: 'numeric' }) })}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** "Report", then a reason. */
export function ReportButton({ api, kind, id, section }: { api: StudyApi; kind: 'item' | 'post'; id: string; section: string }) {
  const { t } = useT();
  const { account, signIn } = useStudySignIn(section);
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState<StudyReportReason>('copyright');
  const [state, setState] = React.useState('');
  if (state === 'sent') return <span role="status" className="text-xs text-slate-600">{t('Reported, thank you')}</span>;
  if (!open) return <button type="button" onClick={() => (account ? setOpen(true) : signIn())} className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-xs font-semibold text-slate-600 hover:text-rose-700"><Flag className="h-3.5 w-3.5" aria-hidden />{t('Report')}</button>;
  return (
    <span className="flex w-full flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 basis-48"><SelectBox value={reason} onChange={(e) => setReason(e.target.value as StudyReportReason)} className={field} aria-label={t('Why do you report this?')}>{STUDY_REPORT_REASONS.map((r) => <option key={r} value={r}>{t(REASON_NAME[r])}</option>)}</SelectBox></span>
      <button type="button" className={quiet} onClick={() => { api.report(kind, id, reason).then(() => setState('sent')).catch((e) => setState(message(e))); }}>{t('Report')}</button>
      <button type="button" className={`${btn} text-slate-600`} onClick={() => setOpen(false)}>{t('Cancel')}</button>
      {state && <span role="alert" className="w-full text-xs text-rose-700">{state}</span>}
    </span>
  );
}
