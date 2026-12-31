import React from 'react';
import { BookOpenCheck, Download, ExternalLink, Gift, Plus, Trash2 } from 'lucide-react';
import { MAX_STUDY_FILE, SHARE_MONTH, STUDY_RIGHTS, type StudyKind, type StudyLevel, type StudyRights, type StudySubject } from '@workspace/bookatlas-catalog/study';
import { useT } from '../../i18n';
import { CheckBox, SelectBox } from '../ui/select-box';
import { useConfirm } from '../ui/confirm';
import { Labelled, LevelBox, Loading, Problem, ReportButton, SubjectBox, btn, card, field, message, primary, quiet, useStudySignIn, type Place } from './parts';
import { KIND_NAME, LEVEL_NAME, RIGHTS_NAME, SUBJECT_NAME } from './studyData';
import type { StudyApi, StudyItem } from './useStudyApi';

const isChance = (k: StudyKind) => k === 'vacancy' || k === 'scholarship';

/** Files and links shared by members, checked before anyone else sees them; with the form to share one. */
export function SharedItems({ api, place, setPlace, kinds, section, onRead }: { api: StudyApi; place: Place; setPlace: (p: Place) => void; kinds: StudyKind[]; section: string; onRead?: (item: StudyItem) => void }) {
  const { t, formatDate } = useT();
  const { account, signIn } = useStudySignIn(section);
  const { confirm, dialog } = useConfirm();
  const [items, setItems] = React.useState<StudyItem[] | null>(null);
  const [mine, setMine] = React.useState<StudyItem[]>([]);
  const [error, setError] = React.useState('');
  const [sharing, setSharing] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [round, setRound] = React.useState(0);
  // Jobs and scholarships are for the whole country, not for one level or subject.
  const wide = kinds.every(isChance), key = kinds.join(',');
  React.useEffect(() => {
    let live = true;
    setError('');
    api.items({ kinds: key, country: place.country, ...(wide ? {} : { level: place.level, subject: place.subject || undefined }) }).then((i) => { if (live) setItems(i); }).catch((e) => { if (live) { setItems([]); setError(message(e)); } });
    if (account) api.items({ kinds: key, mine: '1' }).then((i) => { if (live) setMine(i.filter((x) => x.status !== 'published')); }).catch(() => undefined); else setMine([]);
    return () => { live = false; };
  }, [api, key, wide, place.country, place.level, place.subject, account?.id, round]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async (item: StudyItem) => {
    if (!(await confirm({ title: t('Remove "{title}"?', { title: item.title }), action: t('Remove'), destructive: true }))) return;
    try { await api.removeItem(item.id); setRound((n) => n + 1); } catch (e) { setError(message(e)); }
  };
  const save = async (item: StudyItem) => {
    try {
      const url = URL.createObjectURL(new Blob([(await api.itemFile(item.id)) as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a'); a.href = url; a.download = item.file ?? 'file.pdf'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { setError(message(e)); }
  };
  const row = (item: StudyItem) => (
    <li key={item.id} className={card}>
      <p className="text-xs font-semibold text-slate-600">{[t(KIND_NAME[item.kind]), ...(isChance(item.kind) ? [] : [t(LEVEL_NAME[item.level as StudyLevel] ?? item.level), t(SUBJECT_NAME[item.subject as StudySubject] ?? item.subject)]), item.year].filter(Boolean).join(' · ')}</p>
      <h4 className="mt-0.5 font-bold text-slate-900">{item.title}</h4>
      {item.description && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-600">{item.description}</p>}
      {item.closesOn && <p className="mt-1 text-sm font-semibold text-slate-800">{t('Apply before {date}', { date: formatDate(`${item.closesOn}T12:00:00Z`, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>}
      {item.status && item.status !== 'published' && <p className="mt-1 text-sm font-semibold text-amber-800">{item.status === 'rejected' ? t('Not placed: {reason}', { reason: item.note || t('it does not fit here') }) : item.status === 'hidden' ? t('Hidden after a report. We are checking it.') : t('We check it first. You see it here once it is placed.')}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        {item.file && onRead && <button type="button" onClick={() => (account ? onRead(item) : signIn())} className={`${btn} -ml-2 px-2 text-indigo-700 hover:bg-indigo-50`}><BookOpenCheck className="h-4 w-4" aria-hidden />{t('Open')}</button>}
        {item.file && <button type="button" onClick={() => (account ? void save(item) : signIn())} className={`${btn} -ml-2 px-2 text-indigo-700 hover:bg-indigo-50`}><Download className="h-4 w-4" aria-hidden />{t('Download')}</button>}
        {item.url && <a href={item.url} target="_blank" rel="noreferrer nofollow ugc" className={`${btn} -ml-2 px-2 text-indigo-700 hover:bg-indigo-50`}><ExternalLink className="h-4 w-4" aria-hidden />{t('Open the link')}</a>}
        <span className="text-xs text-slate-600">{t('Shared by {name}', { name: item.name })} · {formatDate(item.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        {item.mine ? <button type="button" onClick={() => void remove(item)} className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-xs font-semibold text-slate-600 hover:text-rose-700"><Trash2 className="h-3.5 w-3.5" aria-hidden />{t('Remove')}</button> : <ReportButton api={api} kind="item" id={item.id} section={section} />}
      </div>
    </li>
  );
  return (
    <div id={`shared-${section}`} data-testid={`shared-${section}`} className="scroll-mt-20">
      {dialog}
      {items === null ? <Loading /> : (
        <>
          {items.length > 0 ? <ul className="space-y-3">{items.map(row)}</ul> : !error && <p className="text-sm text-slate-600">{t('Nothing has been shared here yet. Be the first.')}</p>}
          {mine.length > 0 && <><h4 className="mb-2 mt-5 text-sm font-bold text-slate-900">{t('Shared by you, not placed yet')}</h4><ul className="space-y-3">{mine.map(row)}</ul></>}
        </>
      )}
      <Problem text={error} retry={() => setRound((n) => n + 1)} />
      {sent && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{t('Thank you. We check it first; after that everyone can see it.')}</p>}
      {sharing
        ? <ShareForm api={api} place={place} setPlace={setPlace} kinds={kinds} onDone={(ok) => { setSharing(false); if (ok) { setSent(true); setRound((n) => n + 1); } }} />
        : <button type="button" onClick={() => { setSent(false); if (account) setSharing(true); else signIn(); }} className={`${quiet} mt-4`}><Plus className="h-4 w-4" aria-hidden />{wide ? t('Share a job or scholarship') : t('Share a file or link')}</button>}
      {!wide && <p className="mt-3 flex items-start gap-2 text-sm text-slate-700"><Gift className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden /><a href="#invite" className="font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-600">{t('Share {files} files, invite {friends} friends and get a month of free access', { files: SHARE_MONTH.files, friends: SHARE_MONTH.friends })}</a></p>}
    </div>
  );
}

function ShareForm({ api, place, setPlace, kinds, onDone }: { api: StudyApi; place: Place; setPlace: (p: Place) => void; kinds: StudyKind[]; onDone: (ok: boolean) => void }) {
  const { t } = useT();
  const [kind, setKind] = React.useState<StudyKind>(kinds[0]!);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [url, setUrl] = React.useState('');
  const [year, setYear] = React.useState('');
  const [closesOn, setClosesOn] = React.useState('');
  const [pdf, setPdf] = React.useState<File | null>(null);
  const [rights, setRights] = React.useState<StudyRights>('own');
  const [agreed, setAgreed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const chance = isChance(kind);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pdf && pdf.size > MAX_STUDY_FILE) { setError(t('The PDF may be 4 MB at most.')); return; }
    setBusy(true); setError('');
    try {
      await api.addItem({ kind, country: place.country, level: place.level, subject: chance ? 'other' : place.subject, year, title, description, url: pdf ? '' : url, rights: chance ? 'free' : rights, confirmed: agreed, closesOn, withFile: !!pdf }, chance ? null : pdf);
      onDone(true);
    } catch (err) { setError(message(err)); setBusy(false); }
  };
  return (
    <form onSubmit={(e) => void send(e)} className={`${card} mt-4 space-y-4`} data-testid="share-form">
      <h4 className="font-bold text-slate-900">{kinds.every(isChance) ? t('Share a job or scholarship') : t('Share a file or link')}</h4>
      <div className="grid gap-4 sm:grid-cols-2">
        <Labelled label={t('What is it?')}><SelectBox value={kind} onChange={(e) => { setKind(e.target.value as StudyKind); setPdf(null); }} className={field}>{kinds.map((k) => <option key={k} value={k}>{t(KIND_NAME[k])}</option>)}</SelectBox></Labelled>
        {!chance && <Labelled label={t('Level')}><LevelBox place={place} onChange={(level) => setPlace({ ...place, level })} /></Labelled>}
        {!chance && <Labelled label={t('Subject')}><SubjectBox value={place.subject} onChange={(subject) => setPlace({ ...place, subject })} /></Labelled>}
        {!chance && <Labelled label={t('Year (optional)')}><input inputMode="numeric" maxLength={4} value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))} className={field} /></Labelled>}
        {chance && <Labelled label={t('Closing date (optional)')}><input type="date" value={closesOn} onChange={(e) => setClosesOn(e.target.value)} className={field} /></Labelled>}
      </div>
      <Labelled label={t('Title')}><input required minLength={5} maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} className={field} /></Labelled>
      <Labelled label={t('Short description (optional)')}><textarea rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} className={field} /></Labelled>
      {!pdf && <Labelled label={chance ? t('Link to the official page') : t('Link')} hint={t('Starts with https://')}><input type="url" required={chance} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" className={field} /></Labelled>}
      {!chance && <Labelled label={t('Or a PDF, 4 MB at most')}><input type="file" accept="application/pdf,.pdf" onChange={(e) => setPdf(e.target.files?.[0] ?? null)} className={`${field} file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:font-semibold file:text-indigo-800`} /></Labelled>}
      {!chance && <Labelled label={t('Why may you share it?')}><SelectBox value={rights} onChange={(e) => setRights(e.target.value as StudyRights)} className={field}>{STUDY_RIGHTS.map((r) => <option key={r} value={r}>{t(RIGHTS_NAME[r])}</option>)}</SelectBox></Labelled>}
      <label className="flex items-start gap-3 text-sm text-slate-800"><CheckBox checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required className="mt-0.5 h-5 w-5 shrink-0" /><span>{chance ? t('This is a real, open opportunity and the link goes to its official page.') : t('I may share this. It has no names, results or contact details of others.')}</span></label>
      <Problem text={error} />
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy || !agreed} className={primary}>{busy ? t('Sending…') : t('Share')}</button><button type="button" onClick={() => onDone(false)} className={quiet}>{t('Cancel')}</button></div>
    </form>
  );
}
