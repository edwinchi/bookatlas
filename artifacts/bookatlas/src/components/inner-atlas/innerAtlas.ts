/**
 * Inner Atlas, phase 1 (owner request 2026-12-25): the rules behind the page, kept pure so they are tested.
 * Everything is saved on this device (localStorage); account sync is phase 2.
 */
import { TIERS, type DeckId, type Tier } from './decks';

export const STATES = ['grounded', 'tense', 'scattered', 'flow'] as const;
export type MindState = (typeof STATES)[number];
export type BreathId = 'box' | '478' | 'long-out';

/** What the check-in suggests: a calmer deck and slower breathing when tense or scattered; the stretch tier in flow. */
export function suggestion(state: MindState, energy: number): { deck: DeckId | null; tier: Tier; breath: BreathId } {
  if (state === 'tense') return { deck: 'calm', tier: 'grounded', breath: '478' };
  if (state === 'scattered') return { deck: 'calm', tier: 'grounded', breath: 'box' };
  if (state === 'flow') return { deck: null, tier: energy >= 4 ? 'peak' : 'bridge', breath: 'long-out' };
  return { deck: null, tier: energy <= 2 ? 'grounded' : 'bridge', breath: 'box' };
}

/** The look of the page by local time: warm mornings, clear days, deep indigo evenings. */
export type Phase = 'morning' | 'day' | 'evening';
export const phaseOf = (hour: number): Phase => (hour >= 5 && hour < 11 ? 'morning' : hour >= 11 && hour < 18 ? 'day' : 'evening');

/** How many times to repeat: any whole number from 1 to 108 (a traditional count), 7 when unsure. */
export const REPEAT_PRESETS = [1, 3, 7, 11, 21, 33] as const;
export const MAX_REPEAT = 108;
export const clampRepeat = (n: unknown) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(MAX_REPEAT, Math.max(1, v)) : 7;
};

export interface Rating { day: string; id: string; tier: Tier; score: number }
export interface Entry { day: string; kind: 'action' | 'reflection' | 'win'; text: string; id: string }
export interface Saved {
  deck: DeckId;
  repeat: number;
  /** The tier each statement has reached, by statement id. */
  levels: Record<string, Tier>;
  ratings: Rating[];
  entries: Entry[];
}

export const EMPTY: Saved = { deck: 'calm', repeat: 7, levels: {}, ratings: [], entries: [] };

/** Days a statement needs to feel true (4 or 5 out of 5) at its tier before the next tier is offered. */
export const PROMOTE_AFTER_DAYS = 3;

/** The next tier, when this statement has felt true on enough different days at the current one. */
export function readyFor(ratings: Rating[], id: string, tier: Tier): Tier | null {
  const next = TIERS[TIERS.indexOf(tier) + 1];
  if (!next) return null;
  const days = new Set(ratings.filter((r) => r.id === id && r.tier === tier && r.score >= 4).map((r) => r.day));
  return days.size >= PROMOTE_AFTER_DAYS ? next : null;
}

/** One rating per statement, tier and day: a new score that day replaces the earlier one. */
export function rate(ratings: Rating[], r: Rating): Rating[] {
  return [...ratings.filter((x) => !(x.id === r.id && x.tier === r.tier && x.day === r.day)), r];
}

/** Keeps the saved history to a year, so storage stays small. */
export function prune(s: Saved, today: string): Saved {
  const cutoff = new Date(Date.parse(today) - 365 * 86_400_000).toISOString().slice(0, 10);
  return { ...s, ratings: s.ratings.filter((r) => r.day >= cutoff), entries: s.entries.filter((e) => e.day >= cutoff).slice(-500) };
}

/** Proof from your own words: the latest wins and reflections, newest first. */
export const proof = (entries: Entry[], max = 3) => entries.filter((e) => e.kind !== 'action').slice(-max).reverse();

export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const KEY = 'bookatlas:inner-atlas';
export function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    return v ? { ...EMPTY, ...v, repeat: clampRepeat(v.repeat) } : EMPTY;
  } catch { return EMPTY; }
}
export function store(s: Saved) {
  try { localStorage.setItem(KEY, JSON.stringify(prune(s, localDay()))); } catch { /* storage full or blocked */ }
}
