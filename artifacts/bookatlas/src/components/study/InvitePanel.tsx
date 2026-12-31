import React from 'react';
import { CalendarHeart, Check, Copy, Gift, Share2 } from 'lucide-react';
import { INVITE, SHARE_MONTH } from '@workspace/bookatlas-catalog/study';
import { useAccount } from '../../auth/AuthContext';
import { useT } from '../../i18n';
import { Heading, Labelled, Loading, Problem, SignInBox, card, field, message, primary, quiet, useStudySignIn, type PanelProps } from './parts';
import type { InviteView } from './useStudyApi';

const KEY = 'bookatlas:invite-code';
/** The code from an invite link is kept until the friend has an account. */
export const inviteCode = {
  get: () => { try { const c = localStorage.getItem(KEY) ?? ''; return /^[A-Z2-9]{8}$/.test(c) ? c : ''; } catch { return ''; } },
  set: (code: string) => { try { if (/^[A-Z2-9]{8}$/.test(code)) localStorage.setItem(KEY, code); } catch { /* storage blocked: the code can be typed */ } },
  clear: () => { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } },
};

export function InvitePanel({ api, onShare }: Pick<PanelProps, 'api'> & { onShare: () => void }) {
  const { t, tn, formatDate } = useT();
  const { account } = useStudySignIn('invite');
  const { refresh } = useAccount();
  const [view, setView] = React.useState<InviteView | null>(null);
  const [code, setCode] = React.useState(inviteCode.get);
  const [error, setError] = React.useState('');
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const load = React.useCallback(() => { setError(''); api.invite().then(setView).catch((e) => setError(message(e))); }, [api]);
  React.useEffect(() => { if (account) load(); }, [load, account?.id]);
  const act = async (fn: () => Promise<InviteView>, done: string) => { setBusy(true); setError(''); setNote(''); try { setView(await fn()); setNote(done); return true; } catch (e) { setError(message(e)); return false; } finally { setBusy(false); } };
  const intro = (
    <>
      <Heading title={t('Invite friends')}>{t('You and your friend both get {days} days of Plus Unlimited: every audiobook, and more Study Companion answers.', { days: INVITE.days })}</Heading>
      <ol className="mb-5 grid gap-3 sm:grid-cols-3">
        {[t('Share your link with a friend who has no account yet.'), t('Your friend makes a free account and studies or reads on {days} days, {minutes} minutes in all.', { days: INVITE.studyDays, minutes: INVITE.studyMinutes }), t('You both get {days} free days. Start them when it suits you.', { days: INVITE.days })].map((line, i) => <li key={i} className={`${card} flex gap-3 text-sm leading-relaxed text-slate-700`}><b className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-900">{i + 1}</b>{line}</li>)}
      </ol>
    </>
  );
  if (!account) return <div>{intro}{code && <p className="mb-3 text-sm font-semibold text-emerald-800">{t('You are invited with code {code}.', { code })}</p>}<p className="mb-3 flex items-start gap-2 text-sm font-semibold text-slate-800"><CalendarHeart className="h-5 w-5 shrink-0 text-amber-700" aria-hidden />{t('Share {files} files, invite {friends} friends and get a month of free access', { files: SHARE_MONTH.files, friends: SHARE_MONTH.friends })}</p><SignInBox section="invite">{code ? t('Create a free account to use your invite.') : t('Sign in or create a free account to get your own link.')}</SignInBox></div>;
  const link = view ? `${window.location.origin}${window.location.pathname}?invite=${view.code}` : '';
  const text = t('Study with me on BooksAtlas: past papers, study groups and books. We both get free days of Plus Unlimited.');
  return (
    <div data-testid="invite">
      {intro}
      <Problem text={error} retry={view ? undefined : load} />
      {note && <p role="status" className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{note}</p>}
      {!view ? !error && <Loading /> : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {view.goal && <ShareMonth goal={view.goal} onShare={onShare} />}
          <section className={card}>
            <h3 className="font-bold text-slate-900">{t('Your link')}</h3>
            <p className="mt-2 break-all rounded-xl bg-slate-50 p-3 font-mono text-[13px] text-slate-800">{link}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={primary} onClick={() => { void navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }); }}>{copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}<span aria-live="polite">{copied ? t('Copied') : t('Copy link')}</span></button>
              {typeof navigator.share === 'function' && <button type="button" className={quiet} onClick={() => { void navigator.share({ title: 'BooksAtlas', text, url: link }).catch(() => undefined); }}><Share2 className="h-4 w-4" aria-hidden />{t('Share')}</button>}
              <a className={quiet} href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`} target="_blank" rel="noreferrer">WhatsApp</a>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600">{t('For at most {n} friends a year. You see a friend’s first name, never what they study.', { n: INVITE.friendsAYear })}</p>
          </section>
          <section className={card}>
            <h3 className="flex items-center gap-2 font-bold text-slate-900"><Gift className="h-5 w-5 text-amber-700" aria-hidden />{tn(view.balance, '{n} free day saved', '{n} free days saved')}</h3>
            {view.plusUntil && <p className="mt-1 text-sm font-semibold text-emerald-800">{t('Plus Unlimited is on until {date}.', { date: formatDate(view.plusUntil, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) })}</p>}
            {view.subscribed ? <p className="mt-2 text-sm text-slate-600">{t('You already have Plus Unlimited. Your free days stay saved.')}</p>
              : <button type="button" disabled={busy || view.balance < 1} onClick={() => void act(api.startDays, t('Your free days have started. Enjoy!')).then((ok) => { if (ok) refresh(); })} className={`${primary} mt-3`}>{t('Start my free days')}</button>}
            {view.joined && !view.joined.rewarded && (
              <div className="mt-4 text-sm text-slate-700">
                <p>{t('You joined with an invite. {days} of {needDays} days and {minutes} of {needMinutes} minutes done.', { days: Math.min(view.joined.days, INVITE.studyDays), needDays: INVITE.studyDays, minutes: Math.min(view.joined.minutes, INVITE.studyMinutes), needMinutes: INVITE.studyMinutes })}</p>
                <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, ((Math.min(view.joined.days, INVITE.studyDays) / INVITE.studyDays + Math.min(view.joined.minutes, INVITE.studyMinutes) / INVITE.studyMinutes) / 2) * 100)}%` }} /></div>
              </div>
            )}
            {!view.joined && (
              <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void act(() => api.claimInvite(code.trim()), t('Your invite is saved.')).then((ok) => { if (ok) { inviteCode.clear(); setCode(''); } }); }}>
                <div className="min-w-0 flex-1 basis-40"><Labelled label={t('Were you invited? Type the code')}><input value={code} maxLength={8} autoComplete="off" onChange={(e) => setCode(e.target.value.toUpperCase())} className={`${field} font-mono tracking-wider`} /></Labelled></div>
                <button type="submit" disabled={busy || code.trim().length !== 8} className={quiet}>{t('Use code')}</button>
              </form>
            )}
          </section>
          {view.friends.length > 0 && (
            <section className={`${card} lg:col-span-2`}>
              <h3 className="font-bold text-slate-900">{t('Friends who joined')}</h3>
              <ul className="mt-2 divide-y divide-slate-100">{view.friends.map((f, i) => <li key={i} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span>{f.name}</span><span className={f.rewarded ? 'font-semibold text-emerald-800' : 'text-slate-600'}>{f.rewarded ? t('Free days given') : t('Getting started')}</span></li>)}</ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/** How far a member is with the free month. */
function ShareMonth({ goal, onShare }: { goal: NonNullable<InviteView['goal']>; onShare: () => void }) {
  const { t } = useT();
  const bar = (name: string, n: number, of: number) => (
    <div className="min-w-0 flex-1 basis-56">
      <p className="flex justify-between gap-2 text-sm font-semibold text-slate-800"><span>{name}</span><span>{t('{n} of {total}', { n, total: of })}</span></p>
      <div role="progressbar" aria-label={name} aria-valuenow={n} aria-valuemin={0} aria-valuemax={of} className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-amber-100"><div className="h-full rounded-full bg-amber-500" style={{ width: `${(n / of) * 100}%` }} /></div>
    </div>
  );
  return (
    <section className={`${card} lg:col-span-2`} data-testid="share-month">
      <h3 className="flex items-center gap-2 font-bold text-slate-900"><CalendarHeart className="h-5 w-5 shrink-0 text-amber-700" aria-hidden />{t('Share {files} files, invite {friends} friends and get a month of free access', { files: SHARE_MONTH.files, friends: SHARE_MONTH.friends })}</h3>
      {goal.done ? <p className="mt-2 text-sm font-semibold text-emerald-800">{t('Well done! Your free month has been added to your saved days.')}</p> : (
        <>
          <div className="mt-3 flex flex-wrap gap-x-8 gap-y-4">{bar(t('Files shared'), goal.files, SHARE_MONTH.files)}{bar(t('Friends invited'), goal.friends, SHARE_MONTH.friends)}</div>
          <p className="mt-3 text-xs leading-relaxed text-slate-600">{t('A file or link counts once we have checked and placed it. A friend counts after studying or reading on {days} days, {minutes} minutes in all. You can get this month once.', { days: INVITE.studyDays, minutes: INVITE.studyMinutes })}</p>
          <button type="button" onClick={onShare} className={`${quiet} mt-3`}>{t('Share a file or link')}</button>
        </>
      )}
    </section>
  );
}
