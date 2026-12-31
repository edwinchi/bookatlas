import { PAPER_LEVELS, STUDY_SOURCES } from '@workspace/bookatlas-catalog/study';
import { logger } from '../../lib/logger.js';
import { bookatlasDb } from '../db/supabaseClient.js';
import { EXAM_SITE, areasOn, readPaperPage, subjectUrl, subjectsOn, type FoundDoc } from './examenblad.js';
import { checks, forgetPaperFile, forgetPapers, knownPages, paperRowId, type CheckRow } from './papers.js';
import { NOT_YET, StudyError, orNothing } from './store.js';

/**
 * Keeps Study Together current by itself (owner request 2026-12-31). A small step runs every day with the daily
 * schedule: every official site, list of subjects and paper page is looked at once every four weeks, this year's exams
 * every few days in the exam season, and anything that failed again the next day. New subjects, years, papers and
 * corrected files appear without a new release. A page that suddenly shows nothing keeps its last good copy and is
 * reported to the administrator.
 */
const DAY = 86_400_000;
const MONTH = 28 * DAY;
const FIRST_YEAR = 2021;
const AT_ONCE = 3;
type Fetch = (url: string) => Promise<{ status: number; html: string }>;

const read: Fetch = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; StudyLinkCheck/1.0)', accept: 'text/html' } });
  return { status: res.status, html: await res.text() };
};

interface Job { id: string; kind: CheckRow['kind']; every: number; row: CheckRow | null; seen: string | null; run(fetchPage: Fetch): Promise<{ ok: boolean; http: number; data?: CheckRow['data']; changed?: boolean; more?: CheckRow[] }> }

/** The site refuses robots but opens for people: that is not a broken link. */
const opens = (status: number) => status < 400 || [401, 403, 429].includes(status);
const sameDocs = (a: FoundDoc[], b: FoundDoc[]) => JSON.stringify(a.map((d) => [d.id, d.kind, d.size ?? ''])) === JSON.stringify(b.map((d) => [d.id, d.kind, d.size ?? '']));
const blank = (id: string, kind: CheckRow['kind'], data: CheckRow['data'], now: number): CheckRow => ({ id, kind, ok: true, fails: 0, http: null, checked_at: null, changed_at: null, data, created_at: new Date(now).toISOString() });

async function jobs(now: number): Promise<Job[]> {
  const [sources, lists, pages] = await Promise.all([checks.all({ kind: 'source' }), checks.all({ kind: 'index' }), knownPages()]);
  const rows = new Map([...sources, ...lists].map((r) => [r.id, r]));
  const year = new Date(now).getUTCFullYear(), month = new Date(now).getUTCMonth() + 1;
  // Exams are in May and June, with a third session in the summer.
  const often = (y: number) => (y === year && month >= 5 && month <= 8 ? 3 * DAY : MONTH);
  const list: Job[] = STUDY_SOURCES.map((s) => {
    const id = `source:${s.id}`, row = rows.get(id) ?? null;
    return { id, kind: 'source', every: MONTH, row, seen: row?.checked_at ?? null, async run(get) { const r = await get(s.url); return { ok: opens(r.status), http: r.status }; } };
  });
  for (let y = FIRST_YEAR; y <= year; y += 1) for (const level of PAPER_LEVELS) {
    const id = `index:${y}:${level}`, row = rows.get(id) ?? null;
    list.push({ id, kind: 'index', every: often(y), row, seen: row?.checked_at ?? null, async run(get) {
      const front = await get(`${EXAM_SITE}/${y}/${level}/vakken`);
      const areas = areasOn(front.html, y, level);
      if (front.status !== 200 || !areas.length) return { ok: false, http: front.status };
      const more: CheckRow[] = [];
      for (const area of areas) for (const s of subjectsOn((await get(EXAM_SITE + area)).html, area)) {
        const pageId = paperRowId(y, level, s.key);
        if (!pages.has(pageId)) more.push(blank(pageId, 'paper', { name: s.name, docs: [] }, now));
      }
      return { ok: true, http: 200, more: [...new Map(more.map((m) => [m.id, m])).values()] };
    } });
  }
  for (const [id, p] of pages) list.push({ id, kind: 'paper', every: often(p.year), row: p.row, seen: p.seen, async run(get) {
    const r = await get(subjectUrl(p.year, p.level, p.key));
    const docs = r.status === 200 ? readPaperPage(r.html, p.year, p.level) : [];
    // Never throw away papers because a page is down or was built differently: keep them and say so.
    if (r.status !== 200 || (!docs.length && p.docs.length)) return { ok: false, http: r.status, data: { name: p.name, docs: p.docs } };
    const changed = !sameDocs(docs, p.docs);
    // A corrected file keeps its address but not its size: the kept copy is fetched again when someone opens it.
    if (changed) for (const d of docs) { const old = p.docs.find((x) => x.id === d.id); if (old?.size && old.size !== d.size) await forgetPaperFile(d.id); }
    return { ok: true, http: 200, data: { name: p.name, docs }, changed };
  } });
  return list;
}

const dueSince = (j: Job, now: number) => {
  if (!j.seen) return Number.MAX_SAFE_INTEGER;
  return now - Date.parse(j.seen) - (j.row && !j.row.ok ? DAY - 60 * 60_000 : j.every);
};

/** One step of the daily schedule (twice a day): what is due longest first, until the time is up. Returns what it did. */
export async function runStudyChecks({ budgetMs = 25_000, now = Date.now(), fetchPage }: { budgetMs?: number; now?: number; fetchPage?: Fetch } = {}) {
  const started = Date.now();
  // Without a database there is nothing to keep: local runs and tests never visit the real sites by themselves.
  if (!fetchPage && !bookatlasDb) return { checked: 0, failed: 0, changed: 0, waiting: 0 };
  const visit = fetchPage ?? read;
  let all: Job[];
  try { all = await jobs(now); } catch (err) {
    if (err instanceof StudyError && err.message === NOT_YET) { logger.warn({ event: 'study.checks_off' }, 'Official sources are not checked yet; has migrations-2026-12-31-study-together.sql run?'); return { checked: 0, failed: 0, changed: 0, waiting: 0 }; }
    throw err;
  }
  // What is due, and each time a twentieth of everything that was looked at longest ago: the work is spread over the month
  // instead of all pages falling due on one day.
  const seenAt = (j: Job) => (j.seen ? Date.parse(j.seen) : 0);
  const early = new Set([...all].sort((a, b) => seenAt(a) - seenAt(b)).slice(0, Math.ceil(all.length / 20)).filter((j) => now - seenAt(j) > 3 * DAY));
  const due = all.filter((j) => dueSince(j, now) > 0 || early.has(j)).sort((a, b) => dueSince(b, now) - dueSince(a, now));
  const total = due.length, result = { checked: 0, failed: 0, changed: 0, waiting: 0 };
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let j: Job | undefined; Date.now() - started < budgetMs && (j = due.shift());) {
      let done: Awaited<ReturnType<Job['run']>>;
      try { done = await j.run(visit); } catch { done = { ok: false, http: 0 }; }
      const at = new Date(now).toISOString(), before = j.row ?? blank(j.id, j.kind, done.data ?? {}, now);
      const fails = done.ok ? 0 : before.fails + 1;
      try {
        await checks.addNew(done.more ?? []);
        await checks.put([{ ...before, ok: done.ok, fails, http: done.http || null, checked_at: at, changed_at: done.changed || done.more?.length ? at : before.changed_at, data: done.data ?? before.data }]);
      } catch (err) { logger.warn({ err, event: 'study.check_not_saved', id: j.id }, 'A check could not be saved'); continue; } // One row never stops the rest.
      result.checked += 1; if (!done.ok) result.failed += 1; if (done.changed || done.more?.length) result.changed += 1;
      if (fails === 2) logger.error({ event: 'study.source_down', id: j.id, http: done.http }, 'An official source failed twice');
    }
  }));
  result.waiting = total - result.checked;
  if (result.changed) forgetPapers();
  logger.info({ event: 'study.checked', ...result }, 'Official study sources checked');
  return result;
}

/** For the page: when each official site was last seen, and whether it answered. Down means twice in a row. */
export async function sourceState() {
  const rows = await orNothing(checks.find({ is: { kind: 'source' }, newest: false, limit: 1000 }), []);
  return STUDY_SOURCES.map((s) => { const r = rows.find((x) => x.id === `source:${s.id}`); return { id: s.id, checkedAt: r?.checked_at ?? null, down: !!r && r.fails >= 2 }; });
}

/** For the administrator: totals and everything that failed. */
export async function checkReport() {
  const rows = (await Promise.all((['source', 'index', 'paper'] as const).map((kind) => orNothing(checks.all({ kind }), [])))).flat().filter((r) => r.checked_at);
  const failing = rows.filter((r) => !r.ok);
  return { checked: rows.length, failed: failing.length, last: rows.map((r) => r.checked_at!).sort().at(-1) ?? null, failing: failing.map((r) => ({ id: r.id, http: r.http, fails: r.fails, checkedAt: r.checked_at })).slice(0, 50) };
}
