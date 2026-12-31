import { randomUUID } from 'node:crypto';
import type { Identity } from '../../auth/policy.js';
import { publicName } from '../reviews/service.js';
import { placeOf, posts, reports, type PostRow } from './items.js';
import { StudyError, clean, noContact } from './store.js';

/** Questions and answers by level and subject (TASK-0034). Everyone may read; writing needs an account. */
export const POSTS_A_DAY = 30;
const UUID = /^[0-9a-f-]{36}$/;
const LIST = 60;

const view = (p: PostRow, who?: Identity) => ({ id: p.id, name: p.display_name, body: p.body, date: p.created_at, mine: !!who && p.user_id === who.id, canDelete: !!who && (p.user_id === who.id || who.role === 'admin') });
const question = (p: PostRow, answers: number, who?: Identity) => ({ ...view(p, who), title: p.title, country: p.country, level: p.level, subject: p.subject, solved: !!p.best_answer, answers });

async function limit(who: Identity) {
  if (who.role === 'admin') return;
  const recent = await posts.find({ is: { user_id: who.id }, since: ['created_at', new Date(Date.now() - 86_400_000).toISOString()] });
  if (recent.length >= POSTS_A_DAY) throw new StudyError('You have written a lot today. Please continue tomorrow.', 429);
}

export async function listQuestions(who: Identity | undefined, query: Record<string, unknown>) {
  const is: Partial<PostRow> = { parent_id: null, status: 'published' };
  for (const key of ['country', 'level', 'subject'] as const) if (typeof query[key] === 'string' && query[key]) is[key] = query[key] as string;
  if (query.mine === '1') { if (!who) return []; is.user_id = who.id; }
  const words = clean(query.q, 80);
  // "Without an answer": nobody chose a best answer, and nobody answered.
  const open = query.open === '1';
  if (open) is.best_answer = null;
  const found = await posts.find({ is, limit: open ? 150 : LIST, ...(words ? { words: [['title', 'body'], words] as [('title' | 'body')[], string] } : {}) });
  const answers = await posts.find({ is: { status: 'published' }, in: ['parent_id', found.map((p) => p.id)], limit: 1000 });
  return found.map((p) => question(p, answers.filter((a) => a.parent_id === p.id).length, who)).filter((q) => !open || !q.answers).slice(0, LIST);
}

const questionOf = async (id: unknown, who?: Identity) => {
  const p = typeof id === 'string' && UUID.test(id) ? await posts.one({ id }) : null;
  if (!p || p.parent_id || (p.status !== 'published' && p.user_id !== who?.id && who?.role !== 'admin')) throw new StudyError('This question was not found.', 404);
  return p;
};

export async function questionPage(who: Identity | undefined, id: string) {
  const q = await questionOf(id, who);
  const answers = (await posts.find({ is: { parent_id: q.id, status: 'published' }, limit: 300 })).sort((a, b) => a.created_at.localeCompare(b.created_at));
  // The best answer first, then in the order they were given.
  answers.sort((a, b) => Number(b.id === q.best_answer) - Number(a.id === q.best_answer));
  return { ...question(q, answers.length, who), hidden: q.status === 'hidden', list: answers.map((a) => ({ ...view(a, who), best: a.id === q.best_answer })) };
}

export async function ask(who: Identity, body: Record<string, unknown>) {
  const place = placeOf(body);
  const title = clean(body.title, 160), text = clean(body.body, 4000);
  if (title.length < 10) throw new StudyError('Write your question in at least 10 characters.');
  noContact(title, text);
  await limit(who);
  const row = await posts.add({ id: randomUUID(), parent_id: null, user_id: who.id, display_name: publicName(who.name || ''), ...place, title, body: text || title, best_answer: null, status: 'published', created_at: new Date().toISOString() });
  return question(row, 0, who);
}

export async function answer(who: Identity, id: string, body: Record<string, unknown>) {
  const q = await questionOf(id, who);
  const text = clean(body.body, 4000);
  if (text.length < 2) throw new StudyError('Write an answer first.');
  noContact(text);
  await limit(who);
  await posts.add({ id: randomUUID(), parent_id: q.id, user_id: who.id, display_name: publicName(who.name || ''), country: q.country, level: q.level, subject: q.subject, title: '', body: text, best_answer: null, status: 'published', created_at: new Date().toISOString() });
  return questionPage(who, q.id);
}

/** The person who asked marks the answer that helped, or takes the mark away. */
export async function markBest(who: Identity, id: string, answerId: unknown) {
  const q = await questionOf(id, who);
  if (q.user_id !== who.id && who.role !== 'admin') throw new StudyError('Only the person who asked can choose the best answer.', 403);
  const best = answerId === null ? null : typeof answerId === 'string' && UUID.test(answerId) ? await posts.one({ id: answerId, parent_id: q.id }) : undefined;
  if (best === undefined || (answerId !== null && !best)) throw new StudyError('This answer was not found.', 404);
  await posts.change({ id: q.id }, { best_answer: best?.id ?? null });
  return questionPage(who, q.id);
}

export async function removePost(who: Identity, id: string) {
  const p = UUID.test(id) ? await posts.one({ id }) : null;
  if (!p || (p.user_id !== who.id && who.role !== 'admin')) throw new StudyError('This was not found.', 404);
  if (p.parent_id) { const q = await posts.one({ id: p.parent_id }); if (q?.best_answer === p.id) await posts.change({ id: q.id }, { best_answer: null }); }
  await posts.remove({ parent_id: p.id });
  await posts.remove({ id: p.id });
  await reports.remove({ target_id: p.id });
}
