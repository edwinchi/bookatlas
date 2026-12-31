import React from 'react';
import { BookOpenCheck, FileUp, FileText } from 'lucide-react';
import { STUDY_LEVELS, hasPapers, type PaperDoc, type PaperSubject, type StudySubject } from '@workspace/bookatlas-catalog/study';
import { useAccount } from '../../auth/AuthContext';
import { useT } from '../../i18n';
import { SelectBox } from '../ui/select-box';
import { PaperReader, type ReaderDoc } from './PaperReader';
import { Heading, Labelled, Loading, Problem, Sources, SubjectBox, btn, card, field, message, primary, quiet, type PanelProps } from './parts';
import { SharedItems } from './SharedItems';
import { LEVEL_NAME, subjectOf } from './studyData';

const officialUrl = (id: string) => { const [year, level, session, file] = id.split('/'); return `https://www.examenblad.nl/${year}/${level}/documenten/cse-${session}/${file}`; };
type OpenPaper = { title: string; docs: ReaderDoc[]; first?: string; source?: string; subject: StudySubject | '' };
const MAX_OWN = 60 * 1024 * 1024;

export function PapersPanel({ api, place, setPlace, wanted, onWanted }: PanelProps & { wanted: string | null; onWanted: () => void }) {
  const { t } = useT();
  const { account, requireSignIn } = useAccount();
  const [papers, setPapers] = React.useState<PaperSubject[] | null>(null);
  const [current, setCurrent] = React.useState(false);
  const [error, setError] = React.useState('');
  const [attempt, setAttempt] = React.useState(0);
  const [key, setKey] = React.useState('');
  const [year, setYear] = React.useState('');
  const [open, setOpen] = React.useState<OpenPaper | null>(null);
  const inside = hasPapers(place.level);
  React.useEffect(() => {
    if (!inside) return;
    let live = true;
    setPapers(null); setError(''); setCurrent(false);
    // The list that comes with the site shows at once; the server's list, with papers found since, takes its place.
    const known = import('@workspace/bookatlas-catalog/papers').then((m) => m.seedSubjects(place.level), () => null);
    void known.then((p) => { if (live && p) setPapers((now) => now ?? p); });
    api.papers(place.level).then((p) => { if (live) { setPapers(p); setCurrent(true); } }).catch(async (e) => { const shown = await known; if (live) { setCurrent(true); if (!shown) setError(message(e)); } });
    return () => { live = false; };
  }, [api, inside, place.level, attempt]);

  const subject = papers?.find((p) => p.key === key) ?? papers?.find((p) => subjectOf(p) === place.subject) ?? papers?.[0];
  const years = subject ? Object.keys(subject.years).sort().reverse() : [];
  const shownYear = years.includes(year) ? year : years[0];
  const docs = (subject && shownYear && subject.years[shownYear]) || [];
  const session = (n: string) => (n === '1' ? t('First session') : n === '2' ? t('Second session') : n === '3' ? t('Third session') : t('Session {n}', { n }));
  const names = (all: PaperDoc[]) => {
    const seen: Record<string, number> = {}, name = { q: t('Questions'), a: t('Appendix'), m: t('Marking scheme'), s: t('Addition to the marking scheme') };
    return all.map((d) => { seen[d.kind] = (seen[d.kind] ?? 0) + 1; return all.filter((x) => x.kind === d.kind).length > 1 ? `${name[d.kind]} ${seen[d.kind]}` : name[d.kind]; });
  };
  const show = (id: string, from: PaperSubject, given: PaperDoc[]) => {
    const all = [...given].sort((a, b) => 'qams'.indexOf(a.kind) - 'qams'.indexOf(b.kind));
    if (!account) { requireSignIn('study', `/study-together?part=papers&paper=${id}`); return; }
    const labels = names(all), y = id.split('/')[0]!;
    const list = all.map((d, i): ReaderDoc => ({ key: d.id, label: labels[i]!, scheme: d.kind === 'm' || d.kind === 's', load: (signal, onPart) => api.paperFile(d.id, signal, onPart), officialUrl: officialUrl(d.id) }));
    setOpen({ title: `${from.name} · ${t(LEVEL_NAME[place.level])} · ${y} · ${session(id.split('/')[2]!)}`, docs: list, first: id, source: t('Source: Examenblad.nl, State of the Netherlands. Shown unchanged.'), subject: subjectOf(from) });
  };

  // Back from signing in: open the paper that was chosen before.
  React.useEffect(() => {
    if (!wanted) return;
    // StudyPage already chose its level; another level now means that the student moved on.
    if (wanted.split('/')[1] !== place.level) { onWanted(); return; }
    if (!papers || !account) return;
    const from = papers.find((p) => Object.values(p.years).some((all) => all.some((d) => d.id === wanted)));
    if (from) {
      const [y, , s] = wanted.split('/');
      setKey(from.key); setYear(y!);
      show(wanted, from, from.years[y!]!.filter((d) => d.session === s));
    }
    // A paper that is newer than this version of the site comes with the server's list.
    if (from || current) onWanted();
  }, [wanted, papers, current, account, place.level]); // eslint-disable-line react-hooks/exhaustive-deps

  // Where papers do not open here, the official sites come first: the student downloads one there.
  const official = <section className={inside ? 'mt-8' : ''}><h3 className="mb-3 text-base font-bold text-slate-900">{t('Official sites')}</h3><Sources api={api} country={place.country} group="papers" level={place.level} /></section>;
  return (
    <div>
      <Heading title={t('Past papers')}>{inside ? t('Official central exams with their marking schemes, opened here with the Study Companion beside them. The list is checked against the official site every month.') : t('The official sites with past papers for this level. Download a paper there, then open it below to study it with the Study Companion.')}</Heading>
      {inside && (
        <>
          {error ? <Problem text={error} retry={() => setAttempt((n) => n + 1)} /> : !papers ? <Loading /> : !subject ? <p className={card}>{t('No papers were found for this level yet.')}</p> : (
            <div>
              <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                <Labelled label={t('Subject')}><SelectBox value={subject.key} onChange={(e) => { setKey(e.target.value); const to = papers.find((p) => p.key === e.target.value); if (to) setPlace({ ...place, subject: subjectOf(to) }); }} className={field}>{papers.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</SelectBox></Labelled>
                <Labelled label={t('Year')}><SelectBox value={shownYear} onChange={(e) => setYear(e.target.value)} className={field}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</SelectBox></Labelled>
              </div>
              <ul className="mt-4 space-y-3" data-testid="paper-sessions">
                {[...new Set(docs.map((d) => d.session))].sort().map((s) => {
                  const all = docs.filter((d) => d.session === s), labels = names(all), first = all.find((d) => d.kind === 'q');
                  return (
                    <li key={s} className={card}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="font-bold text-slate-900">{subject.name} {shownYear} · {session(s)}</h3>
                        {first && <button type="button" onClick={() => show(first.id, subject, all)} className={primary}><BookOpenCheck className="h-4 w-4" aria-hidden />{t('Study this paper')}</button>}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-1">
                        {all.map((d, i) => <button key={d.id} type="button" onClick={() => show(d.id, subject, all)} className={`${btn} px-3 text-[13px] text-indigo-700 hover:bg-indigo-50`}><FileText className="h-4 w-4" aria-hidden />{labels[i]}</button>)}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
      {!inside && official}
      <OwnPaper onOpen={(paper, scheme) => setOpen({
        title: paper.name.replace(/\.pdf$/i, ''), subject: place.subject,
        docs: [{ key: 'own', label: t('Questions'), scheme: false, load: async () => new Uint8Array(await paper.arrayBuffer()) }, ...(scheme ? [{ key: 'own-scheme', label: t('Marking scheme'), scheme: true, load: async () => new Uint8Array(await scheme.arrayBuffer()) }] : [])],
      })} place={place} setPlace={setPlace} />
      {inside && official}
      <h3 className="mb-3 mt-8 text-base font-bold text-slate-900">{t('Shared by students and teachers')}</h3>
      <SharedItems api={api} place={place} setPlace={setPlace} kinds={['paper', 'notes']} section="papers" onRead={(item) => setOpen({ title: item.title, subject: item.subject as StudySubject, docs: [{ key: item.id, label: item.title.slice(0, 40), scheme: false, load: (signal, onPart) => api.itemFile(item.id, signal, onPart) }], source: t('Shared by {name}', { name: item.name }) })} />
      {open && <PaperReader api={api} place={(STUDY_LEVELS[place.country] as readonly string[]).includes(place.level) ? place : { ...place, level: STUDY_LEVELS[place.country][0] }} subject={open.subject} title={open.title} docs={open.docs} first={open.first} source={open.source} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Any paper the student has: it stays on the device; only the text of the question asked about goes to the Study Companion. */
function OwnPaper({ onOpen, place, setPlace }: { onOpen: (paper: File, scheme: File | null) => void; place: PanelProps['place']; setPlace: PanelProps['setPlace'] }) {
  const { t } = useT();
  const [paper, setPaper] = React.useState<File | null>(null);
  const [scheme, setScheme] = React.useState<File | null>(null);
  const [error, setError] = React.useState('');
  const pick = (set: (f: File | null) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setError('');
    if (f && (!/\.pdf$/i.test(f.name) || f.size > MAX_OWN)) { setError(t('Please choose a PDF of at most 60 MB.')); e.target.value = ''; set(null); return; }
    set(f);
  };
  const file = `${field} file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:font-semibold file:text-indigo-800`;
  return (
    <section className={`${card} mt-6`} data-testid="own-paper">
      <h3 className="flex items-center gap-2 font-bold text-slate-900"><FileUp className="h-5 w-5 text-indigo-700" aria-hidden />{t('Open a paper from your device')}</h3>
      <p className="mt-1 text-sm text-slate-600">{t('Have a past paper as a PDF? Open it here and study it with the Study Companion. The file stays on your device; only the text you ask about is sent.')}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Labelled label={t('Paper (PDF)')}><input type="file" accept="application/pdf,.pdf" onChange={pick(setPaper)} className={file} /></Labelled>
        <Labelled label={t('Marking scheme (optional)')}><input type="file" accept="application/pdf,.pdf" onChange={pick(setScheme)} className={file} /></Labelled>
        <Labelled label={t('Subject')}><SubjectBox value={place.subject} onChange={(s) => setPlace({ ...place, subject: s })} /></Labelled>
      </div>
      <Problem text={error} />
      <button type="button" disabled={!paper} onClick={() => paper && onOpen(paper, scheme)} className={`${quiet} mt-3`}><BookOpenCheck className="h-4 w-4" aria-hidden />{t('Open')}</button>
    </section>
  );
}
