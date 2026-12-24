/**
 * Fast Read (Reading Intelligence, owner request 2026-11-25): the text shown one word, or a small group of words,
 * at a time at a chosen speed; word starts in bold; and a timed reading-speed check. Pure functions, tested in
 * fastRead.test.ts.
 */

export const MIN_WPM = 100;
/** 1,500 words a minute at most (master build plan M1, specification SR-001). */
export const MAX_WPM = 1500;
export const MIN_GROUP = 2;
export const MAX_GROUP = 8;
export const clampWpm = (w: number) => Math.round(Math.min(MAX_WPM, Math.max(MIN_WPM, Number.isFinite(w) ? w : 300)) / 10) * 10;
export const clampGroup = (n: number) => Math.min(MAX_GROUP, Math.max(MIN_GROUP, Math.round(Number.isFinite(n) ? n : 3)));

/** One step on screen: the words shown together, where they came from, and how long they stay. */
export interface FastStep { text: string; paragraph: number; words: number; ms: number }

/** The words of a paragraph (a dash or slash between words stays with the word, as it is printed). */
export const wordsOf = (text: string) => text.split(/\s+/).map((w) => w.trim()).filter(Boolean);

/**
 * How long a step stays on screen at `wpm`: the base time per word, longer after the end of a sentence or a comma
 * and for long words, so the meaning keeps up with the eyes.
 */
export function stepMs(words: string[], wpm: number) {
  const base = 60_000 / clampWpm(wpm);
  let ms = base * words.length;
  const last = words[words.length - 1] ?? '';
  if (/[.!?…。！？]["'”’)]*$/.test(last)) ms += base * 1.2;
  else if (/[,;:—–]["'”’)]*$/.test(last)) ms += base * 0.5;
  for (const w of words) if (w.replace(/[^\p{L}\p{N}]/gu, '').length > 8) ms += base * 0.3;
  return Math.round(ms);
}

/**
 * The steps for a run of paragraphs: one word at a time (`group` 1) or groups of 2 to 8 words. A group never
 * runs past the end of a sentence or a paragraph, so each one reads as a phrase.
 */
export function buildSteps(paragraphs: string[], group: number, wpm: number, firstParagraph = 0): FastStep[] {
  const size = group <= 1 ? 1 : clampGroup(group);
  const steps: FastStep[] = [];
  paragraphs.forEach((text, i) => {
    const words = wordsOf(text);
    let at = 0;
    while (at < words.length) {
      const chunk: string[] = [];
      while (at < words.length && chunk.length < size) {
        const w = words[at++]!;
        chunk.push(w);
        if (size > 1 && /[.!?…;:。！？]["'”’)]*$/.test(w)) break;
      }
      steps.push({ text: chunk.join(' '), paragraph: firstParagraph + i, words: chunk.length, ms: stepMs(chunk, wpm) });
    }
  });
  return steps;
}

/**
 * The letter the eye should rest on in a single word (a little left of the middle), so every word lines up on
 * the same point on screen. Leading quotes and brackets are skipped.
 */
export function focusIndex(word: string) {
  const lead = word.match(/^[^\p{L}\p{N}]*/u)?.[0].length ?? 0;
  const core = word.slice(lead).replace(/[^\p{L}\p{N}]+$/u, '').length;
  const offset = core <= 1 ? 0 : core <= 5 ? 1 : core <= 9 ? 2 : core <= 13 ? 3 : 4;
  return Math.min(word.length - 1, lead + offset);
}

/** Strength levels for bold word starts (master build plan M2, specification SR-003): the share of each word in bold. */
export const BOLD_STRENGTHS = [0.25, 0.4, 0.5, 0.6] as const;
export const DEFAULT_BOLD_STRENGTH = 0.4;
export const cleanBoldStrength = (v: unknown) => (BOLD_STRENGTHS as readonly number[]).includes(Number(v)) ? Number(v) : DEFAULT_BOLD_STRENGTH;
/** Letters in bold at the start of a word: at least one, then the strength's share, rounded up. */
export const boldLength = (length: number, strength = DEFAULT_BOLD_STRENGTH) => Math.min(length, Math.max(1, Math.ceil(length * strength)));

/**
 * Bold starts: splits a paragraph into pieces; in a `bold` piece the eye finds the start of a word quickly.
 * Joined together the pieces are exactly the original text (the read-along highlight depends on that).
 */
export function boldStartPieces(text: string, strength = DEFAULT_BOLD_STRENGTH): { text: string; bold: boolean }[] {
  const out: { text: string; bold: boolean }[] = [];
  const push = (t: string, bold: boolean) => {
    if (!t) return;
    const last = out[out.length - 1];
    if (last && last.bold === bold) last.text += t; else out.push({ text: t, bold });
  };
  for (const part of text.split(/(\s+)/)) {
    const m = /^([^\p{L}\p{N}]*)([\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*)(.*)$/su.exec(part);
    if (!m || /^\s+$/.test(part)) { push(part, false); continue; }
    const [, lead, word, tail] = m as unknown as [string, string, string, string];
    const n = boldLength([...word].length, strength);
    const chars = [...word];
    push(lead, false); push(chars.slice(0, n).join(''), true); push(chars.slice(n).join('') + tail, false);
  }
  return out;
}

/** Words per minute from a timed read; null below 5 seconds or 20 words, which says nothing. */
export function measuredWpm(words: number, seconds: number) {
  if (!Number.isFinite(words) || !Number.isFinite(seconds) || seconds < 5 || words < 20) return null;
  return Math.round(words / (seconds / 60));
}

/** A reading-speed check result, kept with the reader's settings (and on this device when signed out). */
export interface SpeedTest { at: string; wpm: number; words: number; seconds: number; source: 'book' | 'sample' }

export interface SpeedSummary { latest: number | null; average: number | null; best: number | null; count: number; change: number | null }
/** Latest, average and best words per minute, and the change since the first check. */
export function summarizeTests(tests: SpeedTest[]): SpeedSummary {
  const list = [...tests].filter((t) => Number.isFinite(t.wpm) && t.wpm > 0).sort((a, b) => a.at.localeCompare(b.at));
  if (!list.length) return { latest: null, average: null, best: null, count: 0, change: null };
  const wpm = list.map((t) => t.wpm);
  return {
    latest: wpm[wpm.length - 1]!,
    average: Math.round(wpm.reduce((a, b) => a + b, 0) / wpm.length),
    best: Math.max(...wpm),
    count: wpm.length,
    change: wpm.length > 1 ? wpm[wpm.length - 1]! - wpm[0]! : null,
  };
}

/**
 * A plan towards a target speed: about 10% faster each week with 15 minutes a day, which is a pace most readers
 * keep without losing the thread.
 */
export function speedPlan(current: number, target: number) {
  if (!(current > 0) || !(target > current)) return { weeks: 0, minutesPerDay: 15, steps: [] as number[] };
  const steps: number[] = [];
  let w = current;
  while (w < target && steps.length < 52) { w = Math.min(target, Math.round(w * 1.1)); steps.push(w); }
  return { weeks: steps.length, minutesPerDay: 15, steps };
}

const LOCAL = 'bookatlas:speed-tests:v1';
export function readLocalTests(): SpeedTest[] {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL) || '[]');
    return Array.isArray(v) ? v.filter((t) => t && typeof t.wpm === 'number' && typeof t.at === 'string').slice(-30) : [];
  } catch { return []; }
}
export function saveLocalTests(tests: SpeedTest[]) {
  try { localStorage.setItem(LOCAL, JSON.stringify(tests.slice(-30))); } catch { /* works without storage */ }
}

/**
 * A short passage for the speed check on the Reading Intelligence page (written for BooksAtlas), so anyone can
 * measure their speed without opening a book.
 */
export const SAMPLE_PASSAGE = [
  'The harbour town woke slowly that spring. Fishing boats came back before sunrise, their decks wet and silver, and the bakers opened their shutters to the smell of salt and warm bread.',
  'Amara had lived above the bookshop for three years. Every morning she carried a chair onto the narrow balcony, set a cup of tea on the railing and read one chapter before the street filled with voices. It was the only hour of the day that belonged to nobody else.',
  'That morning a letter lay on the doormat. The envelope was thick and the handwriting old-fashioned, with long loops on every letter. Inside was a map of the coast, drawn by hand, and a single line: the last chapter is buried where the lighthouse once stood.',
  'She read the line twice, then a third time. The lighthouse had fallen into the sea before she was born. Yet the map showed it standing, its beam drawn in faded yellow ink across the water, pointing at a cove she had never heard of.',
  'By noon she had closed the shop, packed a torch, a notebook and a spare jumper, and walked to the end of the harbour wall. The tide was going out. If the map was right, she had four hours before it came back.',
].join('\n\n');

/** The same passage written in Dutch and French, so the speed check reads in the visitor's language. */
const SAMPLE_PASSAGES: Record<string, string> = {
  en: SAMPLE_PASSAGE,
  nl: [
    'Het havenstadje werd die lente langzaam wakker. Vissersboten kwamen voor zonsopgang terug, hun dekken nat en zilverig, en de bakkers openden hun luiken voor de geur van zout en warm brood.',
    'Amara woonde al drie jaar boven de boekwinkel. Elke ochtend zette ze een stoel op het smalle balkon en een kop thee op de reling, en las ze één hoofdstuk voordat de straat zich met stemmen vulde. Het was het enige uur van de dag dat van niemand anders was.',
    'Die ochtend lag er een brief op de deurmat. De envelop was dik en het handschrift ouderwets, met lange lussen aan elke letter. Erin zat een met de hand getekende kaart van de kust, en één regel: het laatste hoofdstuk ligt begraven waar ooit de vuurtoren stond.',
    'Ze las de regel twee keer, en toen nog een derde keer. De vuurtoren was in zee gestort voordat zij geboren was. Toch stond hij op de kaart overeind, zijn lichtbundel in verbleekte gele inkt over het water getekend, gericht op een baai waar ze nog nooit van had gehoord.',
    'Tegen de middag had ze de winkel gesloten, een zaklamp, een notitieboekje en een extra trui ingepakt en was ze naar het eind van de havenmuur gelopen. Het was eb. Als de kaart klopte, had ze vier uur voordat het water terugkwam.',
  ].join('\n\n'),
  fr: [
    'Ce printemps-là, la petite ville portuaire s’éveillait lentement. Les bateaux de pêche rentraient avant l’aube, le pont mouillé et argenté, et les boulangers ouvraient leurs volets sur l’odeur du sel et du pain chaud.',
    'Amara vivait au-dessus de la librairie depuis trois ans. Chaque matin, elle installait une chaise sur l’étroit balcon, posait une tasse de thé sur la rambarde et lisait un chapitre avant que la rue ne se remplisse de voix. C’était la seule heure de la journée qui n’appartenait à personne d’autre.',
    'Ce matin-là, une lettre attendait sur le paillasson. L’enveloppe était épaisse et l’écriture démodée, chaque lettre ornée de longues boucles. À l’intérieur se trouvaient une carte de la côte, dessinée à la main, et une seule ligne : le dernier chapitre est enterré là où se dressait autrefois le phare.',
    'Elle relut la ligne deux fois, puis une troisième. Le phare s’était effondré dans la mer avant sa naissance. Pourtant, sur la carte, il se dressait encore, son faisceau tracé à l’encre jaune pâlie au-dessus de l’eau, pointé vers une crique dont elle n’avait jamais entendu parler.',
    'À midi, elle avait fermé la boutique, emporté une lampe torche, un carnet et un pull de rechange, et marché jusqu’au bout de la digue. La marée descendait. Si la carte disait vrai, elle avait quatre heures avant son retour.',
  ].join('\n\n'),
};

/** The speed-check passage in `lang`, English when there is no version in that language. */
export const samplePassage = (lang: string) => SAMPLE_PASSAGES[lang] ?? SAMPLE_PASSAGE;
