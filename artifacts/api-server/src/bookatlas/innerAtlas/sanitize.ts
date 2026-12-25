/**
 * Inner Atlas (TASK-0027): what a reader may save to their account. Everything is checked and trimmed, so a crafted
 * request cannot store more than the page itself would, or anything but the expected shapes.
 */
export const TIERS = ['grounded', 'bridge', 'peak'] as const;
export type Tier = (typeof TIERS)[number];
export interface Rating { day: string; id: string; tier: Tier; score: number }
export interface Entry { day: string; kind: 'action' | 'reflection' | 'win' | 'own'; text: string; id: string }
export interface InnerAtlasData { deck: string; repeat: number; levels: Record<string, Tier>; ratings: Rating[]; entries: Entry[] }

export const MAX_RATINGS = 3000;
export const MAX_ENTRIES = 500;
/** The reader's own statements ("My own" deck), kept apart from the notes so a busy year of notes never pushes them out. */
export const MAX_OWN = 100;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STATEMENT = /^[a-z-]{2,30}:\d{1,3}$/;
const DECK = /^[a-z-]{2,30}$/;
const ENTRY_ID = /^[A-Za-z0-9_-]{1,40}$/;
const isTier = (v: unknown): v is Tier => (TIERS as readonly string[]).includes(String(v));
const text = (v: unknown) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, 500);

export function sanitize(body: unknown): InnerAtlasData {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const deck = typeof b.deck === 'string' && DECK.test(b.deck) ? b.deck : 'calm';
  const r = Math.round(Number(b.repeat));
  const repeat = Number.isFinite(r) ? Math.min(108, Math.max(1, r)) : 7;
  const levels: Record<string, Tier> = {};
  if (b.levels && typeof b.levels === 'object') {
    for (const [k, v] of Object.entries(b.levels as Record<string, unknown>).slice(0, 1000)) if (STATEMENT.test(k) && isTier(v)) levels[k] = v;
  }
  const ratings = (Array.isArray(b.ratings) ? b.ratings : []).slice(-MAX_RATINGS).flatMap((x): Rating[] => {
    const o = (x ?? {}) as Record<string, unknown>;
    const score = Math.round(Number(o.score));
    return typeof o.day === 'string' && DAY.test(o.day) && typeof o.id === 'string' && STATEMENT.test(o.id) && isTier(o.tier) && score >= 1 && score <= 5
      ? [{ day: o.day, id: o.id, tier: o.tier, score }] : [];
  });
  const all = (Array.isArray(b.entries) ? b.entries : []).slice(-(MAX_ENTRIES + MAX_OWN) * 2).flatMap((x): Entry[] => {
    const o = (x ?? {}) as Record<string, unknown>;
    const t = text(o.text);
    return typeof o.day === 'string' && DAY.test(o.day) && ['action', 'reflection', 'win', 'own'].includes(String(o.kind)) && t && typeof o.id === 'string' && ENTRY_ID.test(o.id)
      ? [{ day: o.day, kind: o.kind as Entry['kind'], text: t, id: o.id }] : [];
  });
  const entries = [...all.filter((e) => e.kind === 'own').slice(-MAX_OWN), ...all.filter((e) => e.kind !== 'own').slice(-MAX_ENTRIES)];
  return { deck, repeat, levels, ratings, entries };
}
