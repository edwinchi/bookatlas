import { useAuth } from '@clerk/react';
import { useMemo, useRef } from 'react';
import type { CompanionMode, PaperSubject, StudyKind, StudyReportReason, StudyRights, StudySourceId } from '@workspace/bookatlas-catalog/study';
import { t } from '../../i18n/core';
import type { GroupSummary } from '../ebook/ebookApi';

export interface StudyItem {
  id: string; kind: StudyKind; country: string; level: string; subject: string; year: number | null; title: string; description: string; url: string | null; file: string | null; closesOn: string | null;
  name: string; date: string; mine: boolean; status?: 'draft' | 'pending' | 'published' | 'rejected' | 'hidden'; note?: string | null; rights?: StudyRights;
}
export interface StudyQuestion { id: string; name: string; title: string; body: string; date: string; mine: boolean; canDelete: boolean; country: string; level: string; subject: string; solved: boolean; answers: number }
export interface StudyAnswer { id: string; name: string; body: string; date: string; mine: boolean; canDelete: boolean; best: boolean }
export interface QuestionPage extends StudyQuestion { hidden: boolean; list: StudyAnswer[] }
export interface InviteView { goal: { files: number; friends: number; done: boolean } | null; code: string; balance: number; earned: number; plusUntil: string | null; subscribed: boolean; friends: { name: string; joinedAt: string; rewarded: boolean }[]; joined: { rewarded: boolean; days: number; minutes: number } | null }
export interface CheckReport { checked: number; failed: number; last: string | null; failing: { id: string; http: number | null; fails: number; checkedAt: string | null }[] }
export interface ReviewQueue { pending: StudyItem[]; reported: { kind: 'item' | 'post'; id: string; title: string; text: string; url: string | null; file: string | null; name: string; hidden: boolean; reasons: StudyReportReason[] }[]; checks: CheckReport }
export interface NewItem { kind: StudyKind; country: string; level: string; subject: string; year: string; title: string; description: string; url: string; rights: StudyRights; confirmed: boolean; closesOn: string; withFile: boolean }

export class StudyApiError extends Error { constructor(message: string, readonly status: number) { super(message); } }

/** Study Together's own calls (api-server/src/bookatlas/study/routes.ts). */
export function useStudyApi() {
  const { getToken } = useAuth();
  const token = useRef(getToken);
  token.current = getToken;
  return useMemo(() => {
    const request = async (path: string, init: RequestInit = {}) => {
      // A stalled sign-in service must not leave a request hanging; the sign-in cookie still goes along.
      let key: string | null = null;
      try { key = await Promise.race([token.current(), new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000))]); } catch { key = null; }
      let res: Response;
      try { res = await fetch(path, { ...init, credentials: 'include', headers: { ...(init.headers ?? {}), ...(key ? { Authorization: `Bearer ${key}` } : {}) } }); } catch (err) {
        if ((err as Error).name === 'AbortError') throw err;
        throw new StudyApiError(t('No connection. Check your internet and try again.'), 0);
      }
      if (!res.ok) throw new StudyApiError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? t('Something went wrong. Please try again.'), res.status);
      return res;
    };
    const json = async <T,>(path: string, method = 'GET', body?: unknown): Promise<T> => (await request(path, body === undefined ? { method } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    const query = (o: Record<string, string | undefined>) => new URLSearchParams(Object.entries(o).filter((x): x is [string, string] => !!x[1])).toString();
    /** Files come in pieces of 3 MB. */
    const file = async (path: string, signal?: AbortSignal, onPart?: (done: number, of: number) => void) => {
      const pieces: Uint8Array[] = [];
      for (let part = 0, parts = 1; part < parts; part += 1) {
        const res = await request(`${path}${path.includes('?') ? '&' : '?'}part=${part}`, { signal });
        parts = Math.min(20, Number(res.headers.get('X-Parts')) || 1);
        pieces.push(new Uint8Array(await res.arrayBuffer()));
        onPart?.(part + 1, parts);
      }
      const all = new Uint8Array(pieces.reduce((n, p) => n + p.length, 0));
      let at = 0; for (const p of pieces) { all.set(p, at); at += p.length; }
      return all;
    };
    return {
      papers: (level: string) => json<{ subjects: PaperSubject[] }>(`/api/study/papers?${query({ level })}`).then((r) => r.subjects),
      paperFile: (id: string, signal?: AbortSignal, onPart?: (done: number, of: number) => void) => file(`/api/study/papers/file?${query({ id })}`, signal, onPart),
      sources: () => json<{ sources: { id: StudySourceId; checkedAt: string | null; down: boolean }[] }>('/api/study/sources').then((r) => r.sources),
      companion: (body: { mode: CompanionMode; country: string; level: string; subject: string; about?: number; question?: string; passage?: string; pictures?: string[]; scheme?: string }) => json<{ answer: string; left: number }>('/api/study/companion', 'POST', body),
      items: (o: { kinds?: string; country?: string; level?: string; subject?: string; mine?: string }) => json<{ items: StudyItem[] }>(`/api/study/items?${query(o)}`).then((r) => r.items),
      addItem: async (body: NewItem, pdf: File | null) => {
        const made = await json<StudyItem>('/api/study/items', 'POST', body);
        if (!pdf) return made;
        try { return await (await request(`/api/study/items/${made.id}/file?${query({ name: pdf.name })}`, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: pdf })).json() as StudyItem; } catch (err) {
          // Without its file the item is of no use.
          await json(`/api/study/items/${made.id}`, 'DELETE').catch(() => undefined);
          throw err;
        }
      },
      itemFile: (id: string, signal?: AbortSignal, onPart?: (done: number, of: number) => void) => file(`/api/study/items/${id}/file`, signal, onPart),
      removeItem: (id: string) => json<{ ok: true }>(`/api/study/items/${id}`, 'DELETE'),
      report: (kind: 'item' | 'post', id: string, reason: StudyReportReason) => json<{ reported: true }>('/api/study/reports', 'POST', { kind, id, reason }),
      questions: (o: { country?: string; level?: string; subject?: string; q?: string; open?: string; mine?: string }) => json<{ questions: StudyQuestion[] }>(`/api/study/questions?${query(o)}`).then((r) => r.questions),
      question: (id: string) => json<QuestionPage>(`/api/study/questions/${id}`),
      ask: (body: { country: string; level: string; subject: string; title: string; body: string }) => json<StudyQuestion>('/api/study/questions', 'POST', body),
      answer: (id: string, body: string) => json<QuestionPage>(`/api/study/questions/${id}/answers`, 'POST', { body }),
      best: (id: string, answerId: string | null) => json<QuestionPage>(`/api/study/questions/${id}/best`, 'POST', { answerId }),
      removePost: (id: string) => json<{ ok: true }>(`/api/study/posts/${id}`, 'DELETE'),
      groups: () => json<{ groups: GroupSummary[] }>('/api/study/groups').then((r) => r.groups),
      createGroup: (body: { country: string; level: string; subject: string; name: string }) => json<GroupSummary>('/api/study/groups', 'POST', body),
      invite: () => json<InviteView>('/api/invite'),
      claimInvite: (code: string) => json<InviteView>('/api/invite/claim', 'POST', { code }),
      startDays: () => json<InviteView>('/api/invite/start-days', 'POST', {}),
      review: () => json<ReviewQueue>('/api/manager/study'),
      decide: (kind: 'item' | 'post', id: string, action: 'publish' | 'reject', note = '') => json<{ ok: true }>(`/api/manager/study/${kind}/${id}`, 'PUT', { action, note }),
      checkNow: () => json<{ result: { checked: number; failed: number; changed: number; waiting: number }; checks: CheckReport }>('/api/manager/study-check', 'POST', {}),
    };
  }, []);
}
export type StudyApi = ReturnType<typeof useStudyApi>;
