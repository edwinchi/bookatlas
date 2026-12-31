import { PAPERS, PAPERS_SEEN, byName, seedDocs } from '@workspace/bookatlas-catalog/papers';
import { hasPapers, type PaperSubject } from '@workspace/bookatlas-catalog/study';
import { logger } from '../../lib/logger.js';
import { EXAM_SITE, paperUrl, type FoundDoc } from './examenblad.js';
import { files } from './items.js';
import { StudyError, orNothing, studyTable } from './store.js';

/**
 * The official Dutch exam papers inside BooksAtlas (owner request 2026-12-31). The index starts from paperSeed.ts and is
 * kept current by sources.ts. A paper itself is fetched from the official site the first time someone opens it and then
 * kept in our private storage, unchanged, so the store holds only what students use.
 */
export interface CheckRow {
  id: string; kind: 'source' | 'index' | 'paper'; ok: boolean; fails: number; http: number | null;
  checked_at: string | null; changed_at: string | null; data: { name?: string; docs?: FoundDoc[] }; created_at: string;
}
export const checks = studyTable<CheckRow>('study_checks', ['id']);
export const paperRowId = (year: string | number, level: string, key: string) => `paper:${year}:${level}:${key}`;

type Pages = Map<string, { level: string; key: string; year: number; name: string; docs: FoundDoc[]; row: CheckRow | null; seen: string | null }>;
/** The list that comes with the site. */
function seedPages(): Pages {
  const pages: Pages = new Map();
  for (const [level, subjects] of Object.entries(PAPERS)) for (const [key, [name, years]] of Object.entries(subjects)) for (const [year, packed] of Object.entries(years)) {
    pages.set(paperRowId(year, level, key), { level, key, year: Number(year), name, docs: seedDocs(level, year, packed), row: null, seen: PAPERS_SEEN });
  }
  return pages;
}

/** Every known subject page and year: the seed, with newer copies from the automatic check over it. */
export async function knownPages(): Promise<Pages> {
  const pages = seedPages();
  for (const row of await orNothing(checks.all({ kind: 'paper' }), [])) {
    const [, year, level, key] = row.id.split(':') as [string, string, string, string];
    const known = pages.get(row.id);
    pages.set(row.id, { level, key, year: Number(year), name: known?.name ?? row.data.name ?? key, docs: row.data.docs?.length ? row.data.docs : known?.docs ?? [], row, seen: row.checked_at ?? known?.seen ?? null });
  }
  return pages;
}

let index: { at: number; levels: Map<string, PaperSubject[]>; ids: Set<string> } | null = null;
export const forgetPapers = () => { index = null; };
const KEEP = 10 * 60_000, SOON = 60_000;
/** A student never waits for a slow database: after this the last list, or the one that comes with the site, is used. */
export const INDEX_WAIT_MS = 1_500;
async function paperIndex() {
  if (index && Date.now() - index.at < KEEP) return index;
  const levels = new Map<string, Map<string, PaperSubject>>(), ids = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fresh = await Promise.race([knownPages(), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('the database is slow')), INDEX_WAIT_MS); })])
    .catch((err) => { logger.warn({ err, event: 'study.index_from_seed' }, 'The exam list came from the site itself'); return null; }).finally(() => clearTimeout(timer));
  const at = fresh ? Date.now() : Date.now() - KEEP + SOON; // looks again in a minute
  if (!fresh && index) { index.at = at; return index; }
  const pages = fresh ?? seedPages();
  for (const p of pages.values()) {
    if (!p.docs.length) continue;
    const subjects = levels.get(p.level) ?? levels.set(p.level, new Map()).get(p.level)!;
    const subject = subjects.get(p.key) ?? subjects.set(p.key, { key: p.key, name: p.name, years: {} }).get(p.key)!;
    subject.years[p.year] = p.docs;
    for (const d of p.docs) ids.add(d.id);
  }
  index = { at, ids, levels: new Map([...levels].map(([l, s]) => [l, [...s.values()].sort(byName)])) };
  return index;
}

export async function papersOf(level: unknown): Promise<PaperSubject[]> {
  if (typeof level !== 'string' || !hasPapers(level)) throw new StudyError('Choose a level.');
  return (await paperIndex()).levels.get(level) ?? [];
}

// ---- the files ----

export const PART_BYTES = 3 * 1024 * 1024;
const MAX_PAPER = 30 * 1024 * 1024;
export const paperFileKey = (id: string) => `papers/${id}.pdf`;
const recent = new Map<string, Buffer>();
const opening = new Map<string, Promise<Buffer>>();
let fetcher: typeof fetch = (...args) => fetch(...args);
export function setPaperFetch(next: typeof fetch | null) { fetcher = next ?? ((...args) => fetch(...args)); recent.clear(); opening.clear(); }
export const forgetPaperFile = async (id: string) => { recent.delete(id); await files.remove(paperFileKey(id)).catch((err) => logger.warn({ err, event: 'study.old_paper_kept', id }, 'An old copy of a paper could not be removed')); };

/** A few appendices with pictures are far larger (one of 2026 is 69 MB): the reader then links to the official site. */
const tooLarge = () => new StudyError('This file is too large to open here. You can open it on the official site. The Study Companion cannot see this file.', 413);

async function officialCopy(id: string): Promise<Buffer> {
  const res = await fetcher(paperUrl(id), { signal: AbortSignal.timeout(25_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; StudyLinkCheck/1.0)' } });
  const from = res.url || paperUrl(id);
  if (!res.ok || !from.startsWith(`${EXAM_SITE}/`)) throw new Error(`official copy: ${res.status}`);
  if (Number(res.headers.get('content-length') ?? 0) > MAX_PAPER) { await res.body?.cancel().catch(() => undefined); throw tooLarge(); }
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('official copy: not a PDF');
  if (bytes.length > MAX_PAPER) throw tooLarge();
  return bytes;
}

async function paperBytes(id: string): Promise<Buffer> {
  const near = recent.get(id);
  if (near) return near;
  let work = opening.get(id);
  if (!work) {
    work = (async () => {
      const stored = await files.get(paperFileKey(id)).catch(() => null);
      const bytes = stored ?? await officialCopy(id);
      // Not being able to keep a copy never stops the student.
      if (!stored) await files.put(paperFileKey(id), bytes).catch((err) => logger.warn({ err, event: 'study.paper_not_kept', id }, 'An exam paper could not be kept'));
      recent.set(id, bytes);
      while (recent.size > 4) recent.delete(recent.keys().next().value!);
      return bytes;
    })().finally(() => opening.delete(id));
    opening.set(id, work);
  }
  return work;
}

/** A piece of a paper (hosting limits an answer to 4.5 MB). Only papers in the index are ever fetched. */
export async function paperPart(id: unknown, part: unknown) {
  if (typeof id !== 'string' || !(await paperIndex()).ids.has(id)) throw new StudyError('This paper was not found.', 404);
  const n = Number(part ?? 0);
  let bytes: Buffer;
  try { bytes = await paperBytes(id); } catch (err) {
    if (err instanceof StudyError) { logger.info({ event: 'study.paper_too_large', id }, 'An exam paper is too large to open here'); throw err; }
    logger.warn({ err, event: 'study.paper_unavailable', id }, 'An exam paper could not be fetched');
    throw new StudyError('The official site does not answer right now. Please try again in a few minutes.', 503);
  }
  return partOf(bytes, n);
}
export function partOf(bytes: Buffer, n: number) {
  const parts = Math.max(1, Math.ceil(bytes.length / PART_BYTES));
  if (!Number.isInteger(n) || n < 0 || n >= parts) throw new StudyError('This was not found.', 404);
  return { bytes: bytes.subarray(n * PART_BYTES, (n + 1) * PART_BYTES), parts };
}
