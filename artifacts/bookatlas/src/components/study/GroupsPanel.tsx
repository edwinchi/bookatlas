import React from 'react';
import { ArrowLeft, Check, Copy, LogOut, Send, Trash2, Users } from 'lucide-react';
import type { StudyLevel, StudySubject } from '@workspace/bookatlas-catalog/study';
import { useT } from '../../i18n';
import { useEbookApi, type GroupDetail, type GroupSummary } from '../ebook/ebookApi';
import { useConfirm } from '../ui/confirm';
import { Heading, Labelled, LevelBox, Loading, Problem, SignInBox, SubjectBox, btn, card, field, message, primary, quiet, useStudySignIn, type PanelProps } from './parts';
import { LEVEL_NAME, SUBJECT_NAME } from './studyData';

/** "study.havo.biology" → "Havo · Biology". */
const useTopic = () => { const { t } = useT(); return (id: string) => { const [, level, subject] = id.split('.'); return `${t(LEVEL_NAME[level as StudyLevel] ?? level ?? '')} · ${t(SUBJECT_NAME[subject as StudySubject] ?? subject ?? '')}`; }; };

export function GroupsPanel({ api, place, setPlace, join, onJoined }: PanelProps & { join: string | null; onJoined: () => void }) {
  const { t, tn } = useT();
  const topic = useTopic();
  const { account } = useStudySignIn('groups');
  const reader = useEbookApi();
  const [groups, setGroups] = React.useState<GroupSummary[] | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  const [name, setName] = React.useState('');
  const [code, setCode] = React.useState(join ?? '');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const load = React.useCallback(() => { if (account) api.groups().then(setGroups).catch((e) => { setGroups([]); setError(message(e)); }); }, [api, account?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(load, [load]);
  const act = async (fn: () => Promise<void>) => { setBusy(true); setError(''); try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  // A group link fills in the code; the student chooses to join.
  React.useEffect(() => { if (join) setCode(join); }, [join]);
  const intro = <Heading title={t('Study groups')}>{t('Prepare together with friends or classmates. A group is private: only people with its invite link can join.')}</Heading>;
  if (!account) return <div>{intro}<SignInBox section={join ? `groups&join=${join}` : 'groups'}>{join ? t('You are invited to a study group. Sign in or create a free account to join.') : t('Sign in or create a free account to start or join a study group.')}</SignInBox></div>;
  if (open) return <Group id={open} onBack={() => { setOpen(null); load(); }} />;
  return (
    <div>
      {intro}
      <Problem text={error} />
      {groups === null ? <Loading /> : groups.length > 0 && <ul className="mb-6 grid gap-3 sm:grid-cols-2">{groups.map((g) => <li key={g.id}><button type="button" onClick={() => setOpen(g.id)} className={`${card} flex w-full cursor-pointer items-center justify-between gap-3 text-left hover:ring-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}><span className="min-w-0"><span className="block truncate font-bold text-slate-900">{g.name}</span><span className="text-xs text-slate-600">{topic(g.bookId)} · {tn(g.members, '{n} member', '{n} members')}</span></span><Users className="h-5 w-5 shrink-0 text-indigo-600" aria-hidden /></button></li>)}</ul>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <form className={`${card} space-y-4`} onSubmit={(e) => { e.preventDefault(); void act(async () => { const g = await api.createGroup({ country: place.country, level: place.level, subject: place.subject, name }); setName(''); setOpen(g.id); }); }}>
          <h3 className="font-bold text-slate-900">{t('Start a group')}</h3>
          <Labelled label={t('Name of the group')}><input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={field} /></Labelled>
          <div className="grid gap-3 sm:grid-cols-2"><Labelled label={t('Level')}><LevelBox place={place} onChange={(level) => setPlace({ ...place, level })} /></Labelled><Labelled label={t('Subject')}><SubjectBox value={place.subject} onChange={(subject) => setPlace({ ...place, subject })} /></Labelled></div>
          <button type="submit" disabled={busy} className={primary}>{t('Create')}</button>
        </form>
        <form className={`${card} space-y-4`} onSubmit={(e) => { e.preventDefault(); void act(async () => { const g = await reader.joinGroup(code.trim()); setCode(''); onJoined(); if (g.bookId.startsWith('study.')) setOpen(g.id); else setError(t('This code is for a reading group. You find it with its book.')); }); }}>
          <h3 className="font-bold text-slate-900">{t('Join a group')}</h3>
          <Labelled label={t('Invite code')}><input required maxLength={10} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" className={`${field} font-mono tracking-wider`} /></Labelled>
          <button type="submit" disabled={busy || code.trim().length !== 10} className={primary}>{t('Join')}</button>
        </form>
      </div>
    </div>
  );
}

function Group({ id, onBack }: { id: string; onBack: () => void }) {
  const { t, formatDate } = useT();
  const topic = useTopic();
  const reader = useEbookApi();
  const api = React.useRef(reader);
  api.current = reader;
  const { confirm, dialog } = useConfirm();
  const [group, setGroup] = React.useState<GroupDetail | null>(null);
  const [text, setText] = React.useState('');
  const [error, setError] = React.useState('');
  const [offline, setOffline] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [reported, setReported] = React.useState<string[]>([]);
  const load = React.useCallback(async () => { try { setGroup(await api.current.readingGroup(id)); setOffline(''); } catch (e) { setOffline(message(e)); } }, [id]);
  React.useEffect(() => {
    void load();
    // New messages come in while the group is open and visible.
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30_000);
    return () => clearInterval(timer);
  }, [load]);
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  const link = group ? `${window.location.origin}${window.location.pathname}?part=groups&join=${group.inviteCode}` : '';
  const small = 'inline-flex min-h-11 cursor-pointer items-center gap-1 text-xs font-semibold text-slate-600 hover:text-rose-700';
  return (
    <div>
      {dialog}
      <button type="button" onClick={onBack} className={`${btn} -ml-3 px-3 text-indigo-700 hover:bg-indigo-50`}><ArrowLeft className="h-4 w-4" aria-hidden />{t('Study groups')}</button>
      <Problem text={error || offline} retry={offline ? () => void load() : undefined} />
      {!group ? !offline && <Loading /> : (
        <>
          <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="font-serif text-2xl font-bold text-slate-900">{group.name}</h2><p className="mt-1 text-sm text-slate-600">{topic(group.bookId)}</p><p className="mt-1 text-sm text-slate-600">{group.memberNames.map((m) => (m.me ? t('You') : m.name)).join(', ')}</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={quiet} onClick={() => { void navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }); }}>{copied ? <Check className="h-4 w-4 text-emerald-700" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}<span aria-live="polite">{copied ? t('Copied') : t('Copy invite link')}</span></button>
              <button type="button" className={quiet} disabled={busy} onClick={() => void confirm({ title: group.role === 'owner' ? t('Delete this group for everyone?') : t('Leave this group?'), action: group.role === 'owner' ? t('Delete') : t('Leave'), destructive: true }).then((ok) => { if (ok) void act(async () => { await reader.leaveGroup(id); onBack(); }); })}><LogOut className="h-4 w-4" aria-hidden />{group.role === 'owner' ? t('Delete group') : t('Leave')}</button>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-600">{t('Invite code: {code}', { code: group.inviteCode })}</p>
          <form className="mt-5 space-y-2" onSubmit={(e) => { e.preventDefault(); void act(async () => { await reader.postToGroup(id, text, null); setText(''); await load(); }); }}>
            <Labelled label={t('Write to the group')}><textarea required rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} className={field} /></Labelled>
            <button type="submit" disabled={busy || !text.trim()} className={primary}><Send className="h-4 w-4" aria-hidden />{t('Send')}</button>
          </form>
          <ul className="mt-5 space-y-3">
            {group.posts.map((p) => (
              <li key={p.id} className={card}>
                <p className="text-xs text-slate-600"><b className="text-slate-900">{p.mine ? t('You') : p.name}</b> · {formatDate(p.date, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-800">{p.body}</p>
                {p.hidden && <p className="mt-1 text-xs font-semibold text-amber-800">{t('Hidden after a report. We are checking it.')}</p>}
                <div className="flex gap-4">
                  {p.canDelete && <button type="button" className={small} onClick={() => void act(async () => { await reader.deleteGroupPost(id, p.id); await load(); })}><Trash2 className="h-3.5 w-3.5" aria-hidden />{t('Delete')}</button>}
                  {!p.mine && (reported.includes(p.id) ? <span className="py-3 text-xs text-slate-600">{t('Reported, thank you')}</span> : <button type="button" className={small} onClick={() => void confirm({ title: t('Report this message?'), action: t('Report'), destructive: true }).then((ok) => { if (ok) void act(async () => { await reader.report('post', p.id); setReported((all) => [...all, p.id]); }); })}>{t('Report')}</button>)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
