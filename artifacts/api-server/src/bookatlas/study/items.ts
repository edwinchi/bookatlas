import { randomUUID } from 'node:crypto';
import { MAX_STUDY_FILE, STUDY_KINDS, STUDY_REPORT_REASONS, STUDY_RIGHTS, STUDY_SUBJECTS, isStudyLevel, type StudyKind, type StudyReportReason, type StudyRights } from '@workspace/bookatlas-catalog/study';
import type { Identity } from '../../auth/policy.js';
import { logger } from '../../lib/logger.js';
import { supabase } from '../db/supabaseClient.js';
import { publicName } from '../reviews/service.js';
import { StudyError, clean, noContact, orNothing, studyTable } from './store.js';

/** Files, links, jobs and scholarships shared by members (TASK-0034). An administrator looks before anyone sees them. */
export interface ItemRow {
  id: string; user_id: string; display_name: string; kind: StudyKind; country: string; level: string; subject: string; year: number | null;
  title: string; description: string; url: string | null; file_name: string | null; rights: StudyRights; closes_on: string | null;
  status: 'draft' | 'pending' | 'published' | 'rejected' | 'hidden'; review_note: string | null; created_at: string; reviewed_at: string | null;
}
export interface PostRow {
  id: string; parent_id: string | null; user_id: string; display_name: string; country: string; level: string; subject: string;
  title: string; body: string; best_answer: string | null; status: 'published' | 'hidden'; created_at: string;
}
export interface ReportRow { target_id: string; kind: 'item' | 'post'; reporter_id: string; reason: StudyReportReason; created_at: string }

export const items = studyTable<ItemRow>('study_items', ['id']);
export const posts = studyTable<PostRow>('study_posts', ['id']);
export const reports = studyTable<ReportRow>('study_reports', ['target_id', 'reporter_id']);

export const ITEMS_A_DAY = 10;
export const REPORTS_TO_HIDE = 3;
const UUID = /^[0-9a-f-]{36}$/;
const DAY = 86_400_000;
export const today = () => new Date().toISOString().slice(0, 10);

/** The country, level and subject something is about; all three come from the shared lists. */
export function placeOf(body: Record<string, unknown>) {
  const { country, level, subject } = body;
  if (!isStudyLevel(country, level) || !(STUDY_SUBJECTS as readonly unknown[]).includes(subject)) throw new StudyError('Choose a country, a level and a subject.');
  return { country: country as string, level: level as string, subject: subject as string };
}

// ---- files: a private bucket; memory in local runs and tests ----

const BUCKET = 'bookatlas-study';
const fileMemory = new Map<string, Buffer>();
let bucketReady: Promise<void> | null = null;
export function ensureBucket() {
  return bucketReady ??= (async () => {
    if ((await supabase!.storage.getBucket(BUCKET)).data) return;
    const made = await supabase!.storage.createBucket(BUCKET, { public: false });
    if (made.error && !/already exists/i.test(made.error.message)) { bucketReady = null; throw new StudyError('Files cannot be saved right now. Please try again later.', 503); }
  })();
}
export const files = {
  async put(key: string, bytes: Buffer) {
    if (!supabase) { fileMemory.set(key, bytes); return; }
    await ensureBucket();
    const r = await supabase.storage.from(BUCKET).upload(key, bytes, { contentType: 'application/pdf', upsert: true });
    if (r.error) throw new StudyError('Files cannot be saved right now. Please try again later.', 503);
  },
  async get(key: string): Promise<Buffer | null> {
    if (!supabase) return fileMemory.get(key) ?? null;
    const r = await supabase.storage.from(BUCKET).download(key);
    return r.error || !r.data ? null : Buffer.from(await r.data.arrayBuffer());
  },
  async remove(key: string) {
    if (!supabase) { fileMemory.delete(key); return; }
    const r = await supabase.storage.from(BUCKET).remove([key]);
    if (r.error) { logger.warn({ event: 'study.file_not_removed', key }, 'A shared file could not be removed'); throw new StudyError('The file could not be removed. Please try again in a minute.', 503); }
  },
};
const fileKey = (id: string) => `items/${id}.pdf`;

const view = (r: ItemRow, who?: Identity) => ({
  id: r.id, kind: r.kind, country: r.country, level: r.level, subject: r.subject, year: r.year, title: r.title, description: r.description, url: r.url,
  file: r.file_name, closesOn: r.closes_on, name: r.display_name, date: r.created_at, mine: !!who && r.user_id === who.id,
  ...(who && (who.role === 'admin' || r.user_id === who.id) ? { status: r.status, note: r.review_note, rights: r.rights } : {}),
});

export async function listItems(who: Identity | undefined, query: Record<string, unknown>) {
  if (query.mine === '1') return who ? (await items.find({ is: { user_id: who.id } })).map((r) => view(r, who)) : [];
  const kinds = String(query.kinds ?? '').split(',').filter((k): k is StudyKind => (STUDY_KINDS as readonly string[]).includes(k));
  const is: Partial<ItemRow> = { status: 'published' };
  if (typeof query.country === 'string' && query.country) is.country = query.country;
  if (typeof query.level === 'string' && query.level) is.level = query.level;
  if (typeof query.subject === 'string' && query.subject) is.subject = query.subject;
  const found = await items.find({ is, ...(kinds.length ? { in: ['kind', kinds] as [keyof ItemRow & string, string[]] } : {}), limit: 100 });
  return found.filter((r) => !r.closes_on || r.closes_on >= today()).map((r) => view(r, who));
}

export async function addItem(who: Identity, body: Record<string, unknown>) {
  const place = placeOf(body);
  const kind = body.kind as StudyKind;
  if (!STUDY_KINDS.includes(kind)) throw new StudyError('Choose what you are sharing.');
  const title = clean(body.title, 140), description = clean(body.description, 2000);
  if (title.length < 5) throw new StudyError('Give it a clear title of at least 5 characters.');
  noContact(title, description);
  if (!STUDY_RIGHTS.includes(body.rights as StudyRights) || body.confirmed !== true) throw new StudyError('Please confirm that you may share this.');
  const year = body.year === null || body.year === undefined || body.year === '' ? null : Number(body.year);
  if (year !== null && (!Number.isInteger(year) || year < 1950 || year > new Date().getUTCFullYear() + 1)) throw new StudyError('Check the year.');
  const closes = typeof body.closesOn === 'string' && body.closesOn ? body.closesOn : null;
  if (closes && (!/^\d{4}-\d{2}-\d{2}$/.test(closes) || Number.isNaN(Date.parse(closes)) || closes < today())) throw new StudyError('Choose a closing date that has not passed.');
  const withFile = body.withFile === true;
  let url: string | null = null;
  if (!withFile) {
    try { const u = new URL(String(body.url ?? '').trim()); if (u.protocol === 'https:' && !u.username && u.href.length <= 500) url = u.href; } catch { /* checked below */ }
    if (!url) throw new StudyError('Add a link that starts with https://, or a PDF file.');
  } else if (kind === 'vacancy' || kind === 'scholarship') throw new StudyError('Add a link to the official page of this job or scholarship.');
  if (who.role !== 'admin' && (await items.find({ is: { user_id: who.id }, since: ['created_at', new Date(Date.now() - DAY).toISOString()] })).length >= ITEMS_A_DAY) throw new StudyError('You have shared a lot today. Please continue tomorrow.', 429);
  const now = new Date().toISOString();
  const row: ItemRow = {
    id: randomUUID(), user_id: who.id, display_name: publicName(who.name || ''), kind, ...place, year, title, description, url, file_name: null, rights: body.rights as StudyRights,
    closes_on: closes, status: withFile ? 'draft' : who.role === 'admin' ? 'published' : 'pending', review_note: null, created_at: now, reviewed_at: null,
  };
  return view(await items.add(row), who);
}

const itemOf = async (id: unknown) => { const r = typeof id === 'string' && UUID.test(id) ? await items.one({ id }) : null; if (!r) throw new StudyError('This was not found.', 404); return r; };

/** The PDF of an item that was just added. */
export async function attachFile(who: Identity, id: string, bytes: unknown, name: unknown) {
  const row = await itemOf(id);
  if (row.user_id !== who.id || row.status !== 'draft') throw new StudyError('This was not found.', 404);
  if (!Buffer.isBuffer(bytes) || bytes.length < 100 || bytes.subarray(0, 5).toString('latin1') !== '%PDF-') throw new StudyError('Please choose a PDF file.');
  if (bytes.length > MAX_STUDY_FILE) throw new StudyError('The PDF may be 4 MB at most.', 413);
  await files.put(fileKey(row.id), bytes);
  const file_name = clean(String(name ?? ''), 110).replace(/[^\p{L}\p{N} ._()-]/gu, '') || 'file.pdf';
  const [next] = await items.change({ id: row.id, status: 'draft' }, { file_name, status: who.role === 'admin' ? 'published' : 'pending' });
  // Removed while the file was on its way: nothing may stay behind.
  if (!next) { await files.remove(fileKey(row.id)); throw new StudyError('This was not found.', 404); }
  return view(next, who);
}

/** The bytes of a shared PDF: for signed-in readers once published, for its sender and administrators before that. */
export async function itemFile(who: Identity, id: string) {
  const row = await itemOf(id);
  if (!row.file_name || (row.status !== 'published' && row.user_id !== who.id && who.role !== 'admin')) throw new StudyError('This was not found.', 404);
  const bytes = await files.get(fileKey(row.id));
  if (!bytes) throw new StudyError('This was not found.', 404);
  return bytes;
}

export async function removeItem(who: Identity, id: string) {
  const row = await itemOf(id);
  if (row.user_id !== who.id && who.role !== 'admin') throw new StudyError('This was not found.', 404);
  // The file first: if that fails, the item stays and can be removed again.
  await files.remove(fileKey(row.id));
  await items.remove({ id: row.id });
  await reports.remove({ target_id: row.id });
}

// ---- reports and the administrator's check ----

export async function reportStudy(who: Identity, body: Record<string, unknown>) {
  const kind = body.kind === 'item' ? 'item' as const : body.kind === 'post' ? 'post' as const : null;
  const id = String(body.id ?? '');
  const reason = (STUDY_REPORT_REASONS as readonly unknown[]).includes(body.reason) ? body.reason as StudyReportReason : 'wrong';
  if (!kind || !UUID.test(id)) throw new StudyError('This was not found.', 404);
  const table = kind === 'item' ? items : posts;
  if (!(await (table as typeof posts).one({ id, status: 'published' }))) throw new StudyError('This was not found.', 404);
  await reports.put([{ target_id: id, kind, reporter_id: who.id, reason, created_at: new Date().toISOString() }]);
  const count = (await reports.find({ is: { target_id: id } })).length;
  if (count >= REPORTS_TO_HIDE) await (table as typeof posts).change({ id }, { status: 'hidden' });
  logger.warn({ event: 'study.reported', kind, id, reason, count }, 'Study Together: something was reported');
  return { reported: true };
}

export async function reviewQueue(admin: Identity) {
  const [pending, all] = await Promise.all([items.find({ is: { status: 'pending' }, limit: 200 }), reports.find({ limit: 1000 })]);
  const by = new Map<string, ReportRow[]>();
  for (const r of all) by.set(r.target_id, [...(by.get(r.target_id) ?? []), r]);
  const ids = (kind: string) => [...by].filter(([, list]) => list[0]!.kind === kind).map(([id]) => id);
  const [badItems, badPosts] = await Promise.all([items.find({ in: ['id', ids('item')] }), posts.find({ in: ['id', ids('post')] })]);
  const reasons = (id: string) => by.get(id)!.map((r) => r.reason);
  return {
    pending: pending.map((r) => view(r, admin)),
    reported: [
      ...badItems.map((r) => ({ kind: 'item' as const, id: r.id, title: r.title, text: r.description, url: r.url, file: r.file_name, name: r.display_name, hidden: r.status !== 'published', reasons: reasons(r.id) })),
      ...badPosts.map((r) => ({ kind: 'post' as const, id: r.id, title: r.title, text: r.body, url: null, file: null, name: r.display_name, hidden: r.status !== 'published', reasons: reasons(r.id) })),
    ].sort((a, b) => Number(b.reasons.includes('copyright')) - Number(a.reasons.includes('copyright')) || b.reasons.length - a.reasons.length),
  };
}

/** Publish, refuse, or hide. Publishing something that was reported settles its reports. */
export async function decide(kind: string, id: string, body: Record<string, unknown>) {
  if (!UUID.test(id)) throw new StudyError('This was not found.', 404);
  const action = body.action;
  let changed = 0;
  if (kind === 'item' && (action === 'publish' || action === 'reject')) {
    changed = (await items.change({ id }, { status: action === 'publish' ? 'published' : 'rejected', review_note: clean(body.note, 500) || null, reviewed_at: new Date().toISOString() })).length;
  } else if (kind === 'post' && (action === 'publish' || action === 'reject')) {
    changed = (await posts.change({ id }, { status: action === 'publish' ? 'published' : 'hidden' })).length;
  }
  if (!changed) throw new StudyError('This was not found.', 404);
  await reports.remove({ target_id: id });
  return { ok: true };
}

// ---- the reader's own data ----

export async function studyDataOf(userId: string) {
  const [shared, written] = await Promise.all([orNothing(items.find({ is: { user_id: userId }, limit: 1000 }), []), orNothing(posts.find({ is: { user_id: userId }, limit: 1000 }), [])]);
  return { shared: shared.map(({ user_id: _u, ...r }) => r), posts: written.map(({ user_id: _u, ...r }) => r) };
}
export async function eraseStudyData(userId: string) {
  for (const r of await orNothing(items.find({ is: { user_id: userId }, limit: 1000 }), [])) if (r.file_name || r.status === 'draft') await files.remove(fileKey(r.id));
  await orNothing(items.remove({ user_id: userId }), undefined);
  // In memory the answers to a removed question go with it, as the database does by itself.
  for (const p of await orNothing(posts.find({ is: { user_id: userId, parent_id: null }, limit: 1000 }), [])) await posts.remove({ parent_id: p.id });
  await orNothing(posts.remove({ user_id: userId }), undefined);
  await orNothing(reports.remove({ reporter_id: userId }), undefined);
}
