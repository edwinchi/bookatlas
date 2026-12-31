import React from 'react';
import { Link } from 'wouter';
import { ArrowLeft, BookOpen, Briefcase, FileText, Gift, GraduationCap, MessagesSquare, Presentation, School, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
import { INVITE, STUDY_COUNTRIES, STUDY_LEVELS, STUDY_SUBJECTS, isStudyLevel, type StudyCountry, type StudyLevel, type StudySubject } from '@workspace/bookatlas-catalog/study';
import { useAccount } from '../../auth/AuthContext';
import { useT } from '../../i18n';
import { getLang, tk } from '../../i18n/core';
import { SchoolsSection } from '../reading/SchoolsSection';
import { SelectBox } from '../ui/select-box';
import { BooksPanel } from './BooksPanel';
import { GroupsPanel } from './GroupsPanel';
import { InvitePanel, inviteCode } from './InvitePanel';
import { PapersPanel } from './PapersPanel';
import { Heading, LevelBox, Sources, type Place } from './parts';
import { QuestionsPanel } from './QuestionsPanel';
import { ReviewPanel } from './ReviewPanel';
import { SharedItems } from './SharedItems';
import { StudyCompanion } from './StudyCompanion';
import { COUNTRY_NAME } from './studyData';
import { StudyApiError, useStudyApi } from './useStudyApi';

const SECTIONS: { id: string; label: string; icon: LucideIcon; admin?: true }[] = [
  { id: 'papers', label: tk('Past papers'), icon: FileText },
  { id: 'companion', label: tk('Study Companion'), icon: GraduationCap },
  { id: 'questions', label: tk('Questions'), icon: MessagesSquare },
  { id: 'groups', label: tk('Study groups'), icon: Users },
  { id: 'books', label: tk('Study books'), icon: BookOpen },
  { id: 'teachers', label: tk('For teachers'), icon: Presentation },
  { id: 'classes', label: tk('Classes'), icon: School },
  { id: 'opportunities', label: tk('Scholarships and jobs'), icon: Briefcase },
  { id: 'invite', label: tk('Invite friends'), icon: Gift },
  { id: 'review', label: tk('study::Review'), icon: ShieldCheck, admin: true },
];

const KEY = 'bookatlas:study-place';
/** The country the visitor chose before; otherwise a first guess from their time zone and language, which they can change. */
function firstPlace(asked?: StudyCountry | null): Place {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Place> | null;
    if (p && isStudyLevel(p.country, p.level) && (!asked || p.country === asked)) return { country: p.country!, level: p.level!, subject: (STUDY_SUBJECTS as readonly unknown[]).includes(p.subject) ? p.subject as StudySubject : '' };
  } catch { /* storage blocked or old data */ }
  let zone = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* no time zone known */ }
  const country: StudyCountry = asked ?? (zone === 'Africa/Douala' ? 'cm' : zone === 'Europe/Amsterdam' || getLang() === 'nl' ? 'nl' : 'world');
  return { country, level: country === 'nl' ? 'havo' : country === 'cm' && getLang() === 'fr' ? 'bac' : country === 'cm' ? 'gce-a' : 'a-level', subject: '' };
}

/** What the address asks for: a part of the page, a paper to open after signing in, a group to join, an invite. */
function readAddress() {
  const params = new URLSearchParams(window.location.search);
  const invite = params.get('invite')?.trim().toUpperCase() ?? '';
  if (invite) inviteCode.set(invite);
  const paper = params.get('paper'), join = params.get('join')?.trim().toUpperCase();
  const asked = invite ? 'invite' : params.get('part') ?? window.location.hash.slice(1);
  return { section: SECTIONS.some((s) => s.id === asked) ? asked : 'papers', paper: paper && /^20\d\d\/[a-z-]+\/\d\/[a-z0-9-]+$/.test(paper) ? paper : null, join: join && /^[A-Z0-9]{10}$/.test(join) ? join : null, country: STUDY_COUNTRIES.find((c) => c === params.get('country')) ?? null };
}

export default function StudyPage() {
  const { t } = useT();
  const { account } = useAccount();
  const api = useStudyApi();
  const [start] = React.useState(readAddress);
  const [section, setSection] = React.useState(start.section);
  const [paper, setPaper] = React.useState(start.paper);
  const [join, setJoin] = React.useState(start.join);
  const [place, setPlaceState] = React.useState<Place>(() => {
    const level = start.paper?.split('/')[1];
    return level && isStudyLevel('nl', level) ? { country: 'nl', level: level as StudyLevel, subject: '' } : firstPlace(start.country);
  });
  const setPlace = React.useCallback((p: Place) => { setPlaceState(p); try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage blocked: kept until the page closes */ } }, []);
  const content = React.useRef<HTMLDivElement>(null);
  const tabs = React.useRef<HTMLUListElement>(null);
  const admin = account?.role === 'admin';
  // On a phone the open part's button is brought into view in the row.
  React.useEffect(() => { const row = tabs.current, on = row?.querySelector<HTMLElement>('[aria-current]'); if (row && on) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.offsetWidth) / 2; }, [section]);

  React.useEffect(() => { const old = document.title; document.title = t('Study Together | BooksAtlas'); return () => { document.title = old; }; }, [t]);
  React.useEffect(() => {
    // From here the address says which part is open; a paper or code in it has been read.
    window.history.replaceState(window.history.state, '', `${window.location.pathname}#${start.section}`);
    // A country or paper from the address is remembered like a choice on the page, also through signing in.
    if (start.country || start.paper) setPlace(place);
    const follow = () => { const s = window.location.hash.slice(1); if (SECTIONS.some((x) => x.id === s)) { setSection(s); content.current?.scrollIntoView({ block: 'start' }); } };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A friend who came with an invite link gets it recorded as soon as there is an account, whatever part is open.
  const [joined, setJoined] = React.useState(false);
  React.useEffect(() => {
    const code = account ? inviteCode.get() : '';
    if (!code) return;
    api.claimInvite(code).then(() => { inviteCode.clear(); setJoined(true); }).catch((err) => { if (err instanceof StudyApiError && [404, 409].includes(err.status)) inviteCode.clear(); });
  }, [api, account?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (s: string) => { if (s !== section) window.location.hash = s; content.current?.scrollIntoView({ block: 'start' }); };

  const props = { api, place, setPlace, go };
  const shown = SECTIONS.filter((s) => !s.admin || admin);
  const wide = section === 'opportunities' || section === 'books' || section === 'classes' || section === 'invite' || section === 'review';
  return (
    <main className="min-h-[100dvh] bg-slate-50">
      <header className="bg-[radial-gradient(ellipse_60%_120%_at_85%_0%,rgba(250,204,21,0.18),transparent),linear-gradient(to_bottom,#232272,#1c1b5a)] px-4 pb-7 pt-4 text-white sm:px-6">
        <div className="mx-auto max-w-6xl">
          <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-indigo-100 hover:text-white"><ArrowLeft className="h-4 w-4" aria-hidden />{t('Back to BooksAtlas')}</Link>
          <h1 className="mt-1 font-serif text-3xl font-bold sm:text-4xl">{t('Study Together')}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-indigo-100 sm:text-base">{t('Past papers, a Study Companion, questions, study groups and books for your exams, per country.')}</p>
          <div className="mt-5 flex flex-wrap items-end gap-3 text-slate-900" data-testid="study-place">
            <div className="w-full min-w-0 sm:w-60"><label htmlFor="study-country" className="mb-1 block text-sm font-semibold text-white">{t('Country')}</label>
              <SelectBox id="study-country" value={place.country} onChange={(e) => { const country = e.target.value as StudyCountry; setPlace({ country, level: country === 'nl' ? 'havo' : STUDY_LEVELS[country][country === 'world' ? 1 : 0] as StudyLevel, subject: place.subject }); }} className="min-h-11 w-full rounded-xl bg-white px-3 py-2 text-sm font-semibold">{STUDY_COUNTRIES.map((c) => <option key={c} value={c}>{t(COUNTRY_NAME[c])}</option>)}</SelectBox></div>
            <div className="w-full min-w-0 sm:w-72"><label htmlFor="study-level" className="mb-1 block text-sm font-semibold text-white">{t('Level')}</label><LevelBox id="study-level" place={place} onChange={(level) => setPlace({ ...place, level })} /></div>
          </div>
        </div>
      </header>

      <nav aria-label={t('Study Together')} className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <ul ref={tabs} className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2 sm:flex-wrap sm:px-6">
          {shown.map((s) => <li key={s.id} className="shrink-0"><a href={`#${s.id}`} onClick={(e) => { e.preventDefault(); go(s.id); }} aria-current={section === s.id ? 'page' : undefined} className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold sm:px-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${section === s.id ? 'bg-indigo-100 text-indigo-900' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}><s.icon className="h-4 w-4" aria-hidden />{t(s.label)}</a></li>)}
        </ul>
      </nav>

      <div ref={content} className={`mx-auto min-h-[100dvh] scroll-mt-16 px-4 py-8 sm:px-6 ${wide ? 'max-w-6xl' : 'max-w-4xl'}`}>
        {joined && <p role="status" className="mb-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{t('Your invite is saved. Study on {days} days, {minutes} minutes in all, and you both get your free days.', { days: INVITE.studyDays, minutes: INVITE.studyMinutes })}</p>}
        {section === 'papers' && <PapersPanel {...props} wanted={paper} onWanted={() => setPaper(null)} />}
        {section === 'companion' && <><Heading title={t('Study Companion')}>{t('Explains, gives hints, makes practice questions and answers what you ask, for the level and subject you choose. Studying from a paper? Open it under Past papers and it reads along.')}</Heading><StudyCompanion api={api} place={place} setPlace={setPlace} subject={place.subject} section="companion" /></>}
        {section === 'questions' && <QuestionsPanel {...props} />}
        {section === 'groups' && <GroupsPanel {...props} join={join} onJoined={() => setJoin(null)} />}
        {section === 'books' && <BooksPanel place={place} />}
        {section === 'teachers' && <div><Heading title={t('For teachers')}>{t('Schemes of work, progression sheets and syllabuses, shared by teachers, and the official sites.')}</Heading><SharedItems api={api} place={place} setPlace={setPlace} kinds={['scheme', 'progression', 'syllabus']} section="teachers" /><h3 className="mb-3 mt-8 text-base font-bold text-slate-900">{t('Official sites')}</h3><Sources api={api} country={place.country} group="teachers" /></div>}
        {section === 'classes' && <div><Heading title={t('Classes')}>{t('Teachers make a class, share its code, set books with due dates and see how everyone gets on.')}</Heading><SchoolsSection /></div>}
        {section === 'opportunities' && <div><Heading title={t('Scholarships and jobs')}>{t('Official scholarship sites, and teaching jobs and scholarships shared by members. Applying is always free: never pay anyone to apply.')}</Heading><Sources api={api} country={place.country} group="scholarship" /><h3 className="mb-3 mt-8 text-base font-bold text-slate-900">{t('Shared by members')}</h3><SharedItems api={api} place={place} setPlace={setPlace} kinds={['vacancy', 'scholarship']} section="opportunities" /></div>}
        {section === 'invite' && <InvitePanel key={String(joined)} api={api} onShare={() => { go('papers'); setTimeout(() => document.getElementById('shared-papers')?.scrollIntoView({ block: 'start' }), 200); }} />}
        {section === 'review' && (admin ? <ReviewPanel api={api} /> : <p className="text-sm text-slate-600">{t('This part is for administrators.')}</p>)}
      </div>
    </main>
  );
}
