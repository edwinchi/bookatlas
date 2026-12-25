/**
 * Inner Atlas, phase 1 (owner request 2026-12-25): the rules behind the page, kept pure so they are tested.
 * Everything is saved on this device (localStorage); account sync is phase 2.
 */
import { TIERS, type DeckId, type Tier } from './decks';
import type { ScriptId } from './decks/scripts';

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
export interface Entry { day: string; kind: 'action' | 'reflection' | 'win' | 'own'; text: string; id: string }
/** The reader's own statements form one more deck, next to the built-in ones. */
export const OWN_DECK = 'mine' as const;
export type DeckChoice = DeckId | typeof OWN_DECK | ScriptId;
export interface Saved {
  deck: DeckChoice;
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
  // The reader's own statements stay until they remove them; notes are kept for a year.
  const own = s.entries.filter((e) => e.kind === 'own').slice(-MAX_OWN);
  const notes = s.entries.filter((e) => e.kind !== 'own' && e.day >= cutoff).slice(-500);
  return { ...s, ratings: s.ratings.filter((r) => r.day >= cutoff), entries: [...own, ...notes] };
}

/** Proof from your own words: the latest wins and reflections, newest first. */
export const proof = (entries: Entry[], max = 3) => entries.filter((e) => e.kind === 'reflection' || e.kind === 'win').slice(-max).reverse();

// ---- Your own statements (owner request 2026-12-25) ----

export const MAX_OWN = 100;
export const MAX_OWN_LENGTH = 300;
const ownNumber = (e: Entry) => Number(e.id.slice(4)) || 0;
/** The reader's own statements, in the order they were added. */
export const ownStatements = (entries: Entry[]) => entries.filter((e) => e.kind === 'own').sort((a, b) => ownNumber(a) - ownNumber(b));
/** The id ratings use for one of the reader's own statements, like the built-in decks' "deck:index". */
export const ownId = (e: Entry) => `${OWN_DECK}:${ownNumber(e)}`;

/** One statement per line; list marks ("-", "•", "1.") and blank lines are left out. */
export const parseLines = (text: string) =>
  text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•–]|\d{1,3}[.)])\s+/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);

/**
 * Adds new statements (no duplicates, at most MAX_OWN, each up to MAX_OWN_LENGTH characters). Numbers are never reused,
 * not even after a removal, so an old rating never attaches to a new statement.
 */
export function addOwn(s: Saved, lines: string[], day: string): Entry[] {
  const own = ownStatements(s.entries);
  const seen = new Set(own.map((e) => e.text.toLowerCase()));
  let n = Math.max(0, ...own.map(ownNumber), ...s.ratings.filter((r) => r.id.startsWith(`${OWN_DECK}:`)).map((r) => Number(r.id.split(':')[1]) || 0));
  const added: Entry[] = [];
  for (const line of lines) {
    const text = line.slice(0, MAX_OWN_LENGTH).trim();
    if (!text || seen.has(text.toLowerCase())) continue;
    if (own.length + added.length >= MAX_OWN || n >= 999) break;
    seen.add(text.toLowerCase());
    added.push({ day, kind: 'own', text, id: `own-${++n}` });
  }
  return [...s.entries, ...added];
}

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

// ---- Phase 2: account sync, resonance over time ----

const tierRank = (t: Tier) => TIERS.indexOf(t);

/**
 * Combines this device's save with the account's: every rating and note from both (this device wins a tie for the
 * same statement, tier and day), and each statement at the higher of its two tiers. A fresh device takes the account's
 * deck and repeat count; otherwise this device's choices stay.
 */
export function merge(local: Saved, remote: Saved | null): Saved {
  if (!remote) return local;
  const fresh = !local.ratings.length && !local.entries.length && !Object.keys(local.levels).length;
  const ratings = new Map<string, Rating>();
  for (const r of [...remote.ratings, ...local.ratings]) ratings.set(`${r.id}|${r.tier}|${r.day}`, r);
  const entries = new Map<string, Entry>();
  for (const e of [...remote.entries, ...local.entries]) entries.set(e.id, e);
  const levels: Record<string, Tier> = { ...remote.levels };
  for (const [id, t] of Object.entries(local.levels)) if (!levels[id] || tierRank(t) > tierRank(levels[id]!)) levels[id] = t;
  return {
    deck: fresh ? remote.deck : local.deck,
    repeat: clampRepeat(fresh ? remote.repeat : local.repeat),
    levels,
    ratings: [...ratings.values()].sort((a, b) => a.day.localeCompare(b.day)),
    entries: [...entries.values()].sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id)),
  };
}

/** The last `days` days (oldest first) with the average "how true" score that day, or null when not rated. */
export function dailyResonance(ratings: Rating[], days: number, today: string): { day: string; avg: number | null }[] {
  const sum = new Map<string, [number, number]>();
  for (const r of ratings) { const s = sum.get(r.day) ?? [0, 0]; sum.set(r.day, [s[0] + r.score, s[1] + 1]); }
  const end = Date.parse(`${today}T12:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    const s = sum.get(day);
    return { day, avg: s ? Math.round((s[0] / s[1]) * 10) / 10 : null };
  });
}

/** Decks by how true their statements have felt since `since` (highest first), with how often they were rated. */
export function deckResonance(ratings: Rating[], since: string): { deck: string; avg: number; n: number }[] {
  const by = new Map<string, [number, number]>();
  for (const r of ratings) {
    if (r.day < since) continue;
    const deck = r.id.split(':')[0]!;
    const s = by.get(deck) ?? [0, 0];
    by.set(deck, [s[0] + r.score, s[1] + 1]);
  }
  return [...by.entries()].map(([deck, [t, n]]) => ({ deck, avg: Math.round((t / n) * 10) / 10, n })).sort((a, b) => b.avg - a.avg || b.n - a.n);
}
