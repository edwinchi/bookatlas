import { ReaderError } from '../reader/service.js';
import { bookatlasDb, readAllPages } from '../db/supabaseClient.js';
import type { BookatlasTable } from '../db/tables.js';

/** Errors a visitor may see; routes.ts sends them in the visitor's language. */
export class StudyError extends ReaderError {}

type Row = object;
type Find<T> = { is?: Partial<T>; in?: [keyof T & string, readonly (string | null)[]]; since?: [keyof T & string, string]; words?: [readonly (keyof T & string)[], string]; newest?: boolean; limit?: number };

const memory = new Map<string, Row[]>();
export const resetStudyMemory = () => memory.clear();

const missing = (code?: string) => code === '42P01' || code === 'PGRST205';
export const NOT_YET = 'This part of Study Together opens shortly.';
function done<T>(r: { data: T; error: { code?: string; message?: string } | null }): T {
  if (!r.error) return r.data;
  if (missing(r.error.code)) throw new StudyError(NOT_YET, 503);
  if (r.error.code === '23505') throw new StudyError('This is already there.', 409);
  throw new Error(`[study] ${r.error.message ?? 'database error'}`);
}

/** One table, in Supabase or (local runs and tests) in memory. */
export function studyTable<T extends Row>(name: Extract<BookatlasTable, 'study_items' | 'study_posts' | 'study_reports' | 'study_checks' | 'study_usage' | 'invites' | 'referrals'>, key: readonly (keyof T & string)[]) {
  const rows = () => { let r = memory.get(name); if (!r) memory.set(name, r = []); return r as T[]; };
  const fits = (row: T, is: Partial<T>) => Object.entries(is).every(([k, v]) => (row as Record<string, unknown>)[k] === v);
  const eq = <Q extends { eq(c: string, v: never): Q; is(c: string, v: null): Q }>(q: Q, is: Partial<T>) => Object.entries(is).reduce((x, [k, v]) => (v === null ? x.is(k, null) : x.eq(k, v as never)), q);
  return {
    async find({ is = {}, in: among, since, words, newest = true, limit = 200 }: Find<T>): Promise<T[]> {
      if (among && !among[1].length) return [];
      if (!bookatlasDb) {
        const text = words?.[1].toLowerCase();
        const found = rows().filter((r) => fits(r, is) && (!among || among[1].includes(r[among[0]] as string)) && (!since || String(r[since[0]]) >= since[1]) && (!text || words![0].some((c) => String(r[c]).toLowerCase().includes(text))));
        const at = (r: T) => String((r as { created_at?: string }).created_at ?? '');
        return (newest ? [...found].reverse().sort((a, b) => at(b).localeCompare(at(a))) : found).slice(0, limit).map((r) => ({ ...r }));
      }
      let q = eq(bookatlasDb.from(name).select('*') as never, is) as ReturnType<ReturnType<typeof bookatlasDb.from>['select']>;
      if (among) q = q.in(among[0], among[1] as never);
      if (since) q = q.gte(since[0], since[1]);
      // Only letters, digits and spaces reach the filter, so a search cannot change it.
      const safe = words?.[1].replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
      if (words && safe) q = q.or(words[0].map((c) => `${c}.ilike.%${safe}%`).join(','));
      if (newest) q = q.order('created_at', { ascending: false });
      return done(await q.limit(limit)) as unknown as T[];
    },
    /** Every row that matches: the database answers at most 1,000 at a time. */
    async all(is: Partial<T>): Promise<T[]> {
      if (!bookatlasDb) return rows().filter((r) => fits(r, is)).map((r) => ({ ...r }));
      return done(await readAllPages<T>((from, to) => (eq(bookatlasDb!.from(name).select('*') as never, is) as unknown as { order(c: string): { range(a: number, b: number): PromiseLike<{ data: T[] | null; error: unknown }> } }).order(key[0]!).range(from, to)) as { data: T[]; error: { code?: string; message?: string } | null });
    },
    /** Adds the rows that are not there yet and leaves the others as they are. */
    async addNew(list: T[]): Promise<void> {
      if (!list.length) return;
      if (!bookatlasDb) { for (const row of list) if (!rows().some((r) => key.every((k) => r[k] === row[k]))) rows().push({ ...row }); return; }
      done(await bookatlasDb.from(name).upsert(list as never, { onConflict: key.join(','), ignoreDuplicates: true }));
    },
    async one(is: Partial<T>): Promise<T | null> { return (await this.find({ is, newest: false, limit: 1 }))[0] ?? null; },
    async add(row: T): Promise<T> {
      if (!bookatlasDb) {
        if (rows().some((r) => key.every((k) => r[k] === row[k]))) throw new StudyError('This is already there.', 409);
        rows().push({ ...row }); return row;
      }
      done(await bookatlasDb.from(name).insert(row as never)); return row;
    },
    async put(list: T[]): Promise<void> {
      if (!list.length) return;
      if (!bookatlasDb) { for (const row of list) { const i = rows().findIndex((r) => key.every((k) => r[k] === row[k])); if (i < 0) rows().push({ ...row }); else rows()[i] = { ...row }; } return; }
      done(await bookatlasDb.from(name).upsert(list as never, { onConflict: key.join(',') }));
    },
    /** Changes the rows that match and returns them, so a caller can see whether it was the one that did it. */
    async change(is: Partial<T>, patch: Partial<T>): Promise<T[]> {
      if (!bookatlasDb) { const hit = rows().filter((r) => fits(r, is)); for (const r of hit) Object.assign(r, patch); return hit.map((r) => ({ ...r })); }
      return done(await (eq(bookatlasDb.from(name).update(patch as never) as never, is) as unknown as { select(): Promise<{ data: T[]; error: { code?: string; message?: string } | null }> }).select());
    },
    async remove(is: Partial<T>): Promise<void> {
      if (!Object.keys(is).length) throw new Error('[study] refusing to empty a table');
      if (!bookatlasDb) { memory.set(name, rows().filter((r) => !fits(r, is))); return; }
      done(await (eq(bookatlasDb.from(name).delete() as never, is) as unknown as Promise<{ data: null; error: { code?: string; message?: string } | null }>));
    },
  };
}

/** For account pages: a table that does not exist yet simply holds nothing. */
export const orNothing = async <T>(work: Promise<T>, nothing: T): Promise<T> => work.catch((err) => { if (err instanceof StudyError && err.message === NOT_YET) return nothing; throw err; });

/** Plain text: the page shows it as text, so "a < b > c" stays exactly as a student wrote it. */
export const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max) : '');

const EMAIL = /[\w.+-]+@[\w-]+\.[a-z]{2,}/i;
/**
 * International numbers (+237 …), Dutch mobiles (06 …) and Cameroonian ones (6xx xx xx xx, 6xx xxx xxx). Sums of money
 * and measurements must pass: "650 000 000 FCFA", "602214076", "2500+1250000000".
 */
const ALONE = String.raw`(?<![\d.,+*/=-]|\d\s)`, END = String.raw`(?![\d]|[.,\s]\d|\s*(?:f?cfa|xaf|frs?\b|€|eur|\$|usd|%|k?m\b|k?g\b|j\b|units?|people|students))`;
const PHONE = new RegExp([String.raw`(?<![^\s(:])(?:\+|00)[1-9]\d{1,2}(?:[\s.-]?\d){7,10}(?!\d)`, String.raw`${ALONE}0[\s-]?6(?:[\s-]?\d){8}${END}`, String.raw`${ALONE}6[25-9]\d(?:[\s.-]?\d\d){3}(?<!000)${END}`, String.raw`${ALONE}6[25-9]\d[\s.-]\d{3}[\s.-]\d{3}(?<!000)${END}`].join('|'), 'i');
/** Public texts carry no phone numbers or email addresses: many readers here are young. */
export const hasContact = (...texts: string[]) => texts.some((x) => EMAIL.test(x) || PHONE.test(x));
export function noContact(...texts: string[]) {
  if (hasContact(...texts)) throw new StudyError('Please leave out phone numbers and email addresses. This page is public.');
}
