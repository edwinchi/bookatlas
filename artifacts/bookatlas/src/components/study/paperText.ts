/** Text of an exam paper, for the Study Companion: the lines of a page, one question, and its part of the marking scheme. */
type Item = { str: string; hasEOL?: boolean; transform: number[] };

/** pdf.js text pieces as lines; pieces at another height start a new line. */
export function pageLines(items: readonly unknown[]): string[] {
  const lines: string[] = [];
  let y: number | null = null, line = '';
  for (const raw of items) {
    const item = raw as Partial<Item>;
    if (typeof item.str !== 'string' || !item.transform) continue;
    const at = item.transform[5] ?? 0;
    if (y !== null && Math.abs(at - y) > 4) { lines.push(line); line = ''; }
    y = at; line += item.str + (item.hasEOL ? ' ' : '');
  }
  lines.push(line);
  return lines.map((l) => l.replace(/[\u0000-\u001f\ue000-\uf8ff]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
}

const between = (lines: string[], start: (l: string) => number | null, n: number, max: number) => {
  const from = lines.findIndex((l) => start(l) === n);
  if (from < 0) return '';
  let to = lines.findIndex((l, i) => i > from && (start(l) ?? 0) > n);
  if (to < 0) to = lines.length;
  return lines.slice(from, to).join('\n').slice(0, max);
};
/** "4p 12 Bereken …" (Dutch exams; Arabic ones have no space). */
const withPoints = (l: string) => { const m = /^\d{1,2}p\s*(\d{1,3})(?!\d)/.exec(l); return m ? Number(m[1]) : null; };
/** "Question 12" or "12. …". */
const numbered = (l: string) => { const m = /^(?:question|vraag|exercice)\s+(\d{1,3})\b/i.exec(l) ?? /^(\d{1,3})\.\s+\S/.exec(l); return m ? Number(m[1]) : null; };
/** A paper that gives points per question has its numbered lists left alone. */
const startIn = (lines: string[]) => (lines.some((l) => withPoints(l) !== null) ? withPoints : numbered);
const schemeStart = (l: string) => { const m = /^(?:vraag\s+)?(\d{1,3})\s+maximumscore\b/i.exec(l); return m ? Number(m[1]) : null; };

export const questionNumbers = (lines: string[]) => [...new Set(lines.map(startIn(lines)).filter((n): n is number => n !== null))].sort((a, b) => a - b);
export const questionText = (lines: string[], n: number) => between(lines, startIn(lines), n, 3000);
export const schemeText = (lines: string[], n: number) => between(lines, schemeStart, n, 5000);
/** Multiple-choice schemes list "12 B" lines. */
export const shortScheme = (lines: string[], n: number) => lines.find((l) => new RegExp(`^(?:vraag\\s+)?${n}\\s+[A-H]\\b`, 'i').test(l)) ?? '';

/** What the Study Companion gets for one question: the text just before it (most questions need it) and the question. */
export function questionWithContext(lines: string[], n: number, before = 3200) {
  const text = questionText(lines, n);
  if (!text) return '';
  const start = startIn(lines), at = lines.findIndex((l) => start(l) === n);
  const context = lines.slice(0, Math.max(0, at)).join('\n').slice(-before);
  return `${context ? `TEXT BEFORE THE QUESTION:\n${context}\n\n` : ''}QUESTION ${n}:\n${text}`;
}
/** The questions of a paper without readable text (scans, sheet music), from its marking scheme: 1, 2, 3 … until one is missing. */
export function schemeNumbers(lines: string[]): number[] {
  const all: number[] = [];
  while (all.length < 100 && schemeFor(lines, all.length + 1)) all.push(all.length + 1);
  return all;
}

/** The questions that start on each page. */
export function questionsByPage(pages: string[][]): number[][] {
  const start = startIn(pages.flat());
  return pages.map((lines) => lines.map(start).filter((n): n is number => n !== null));
}

/** The pages a question needs, from 1: its own, the one before (most questions belong to a longer text) and the next one when it runs on. */
export function pagesOfQuestion(pages: string[][], n: number): number[] {
  const start = startIn(pages.flat()), found = questionsByPage(pages), at = found.findIndex((all) => all.includes(n));
  if (at < 0) return [];
  const runsOn = found[at]!.at(-1) === n && !!pages[at + 1]?.length && start(pages[at + 1]![0]!) === null;
  return [...(at > 0 ? [at] : []), at + 1, ...(runsOn ? [at + 2] : [])];
}
export const schemeFor = (lines: string[], n: number) => schemeText(lines, n) || shortScheme(lines, n);

// What a question is about is often elsewhere: "Tekst 6" or "bron 3" in a separate booklet or some pages back.
const NAMES: [string, string][] = [['text', "teksten|tekst|textes|texte|texts|text|textos|texto"], ['source', 'informatiebronnen|informatiebron|bronnen|bron|sources|source'], ['figure', 'figuren|figuur|figures|figure|fig\\.'], ['picture', 'afbeeldingen|afbeelding|images|image'],
  ['table', 'tabellen|tabel|tables|table|tableau'], ['map', 'kaarten|kaart|maps|map|carte'], ['photo', "foto[’']s|foto|photos|photo"], ['fragment', 'fragmenten|fragment|extracts|extract|extrait'], ['document', 'documenten|documents|document']];
interface Ref { kind: string; n: number }
const JOIN = '\\s*(?:,|en|and|et|&|tot en met|t\\/m|to|-|–)\\s*';
const REFS = NAMES.map(([kind, words]) => [kind, new RegExp(`(?<![\\p{L}])(?:${words})\\s+(\\d{1,2}(?!\\d)(?:${JOIN}\\d{1,2}(?!\\d))*)`, 'giu')] as const);
const HEADS = NAMES.map(([kind, words]) => [kind, new RegExp(`^(?:${words})\\s+(\\d{1,2})(?!\\d)`, 'iu')] as const);
const headOf = (line: string): Ref | null => { for (const [kind, re] of HEADS) { const m = re.exec(line); if (m) return { kind, n: Number(m[1]) }; } return null; };
/** "de bronnen 3 tot en met 5" is 3, 4 and 5. */
function refsIn(text: string): Ref[] {
  const all: Ref[] = [];
  for (const [kind, re] of REFS) for (const m of text.matchAll(re)) {
    const numbers = [...m[1]!.matchAll(/(tot en met|t\/m|to|-|–)?\s*(\d{1,2})/gi)];
    numbers.forEach((x, i) => { const to = Number(x[2]), from = x[1] && i ? Number(numbers[i - 1]![2]) + 1 : to; for (let n = Math.max(from, to - 8); n <= to; n++) if (!all.some((r) => r.kind === kind && r.n === n)) all.push({ kind, n }); });
  }
  return all;
}
/** The texts, sources and figures a question is about: the ones it names, and otherwise the text or exercise it stands under. */
export function refsOf(lines: string[], n: number): Ref[] {
  const start = startIn(lines), at = lines.findIndex((l) => start(l) === n);
  if (at < 0) return [];
  let own = questionText(lines, n).split('\n');
  // The heading of the next exercise or text comes after the last question of this one.
  const next = own.findIndex((l, i) => i > 0 && /^(?:opgave|exercise|section)\s+\d/i.test(l));
  if (next > 0) own = own.slice(0, next);
  const before = lines.slice(0, at), under = before.map(headOf).findLast((h) => h?.kind === 'text') ?? null;
  own = own.filter((l, i) => { const h = i > 0 ? headOf(l) : null; return !(h?.kind === 'text' && h.n > (under?.n ?? 0)); });
  // "Gebruik bron 3." often stands above the question, so after the text of the one before.
  const above = before.slice(before.findLastIndex((l) => start(l) !== null) + 1).slice(-6).filter((l) => /^(?:gebruik|bekijk|lees|zie|use|look at|read|study|observez|lisez)\b/i.test(l));
  const tail = own.length > 1 && above.length ? own.findLastIndex((l) => /^(?:gebruik|bekijk|lees|use|look at|read)\b.{0,60}$/i.test(l)) : -1;
  if (tail > 0 && own.slice(tail + 1).every((l) => l.length < 60 && !/[.?]$/.test(l))) own = own.slice(0, tail);
  const named = refsIn([...above, ...own].join('\n'));
  if (named.length) return under && !named.some((r) => r.kind === 'text' || r.kind === 'source') ? [...named, under] : named;
  if (under) return [under];
  const opening = before.findLastIndex((l) => /^(?:opgave|exercise|section)\s+\d/i.test(l));
  return opening < 0 ? [] : refsIn(before.slice(opening, opening + 6).join('\n'));
}
export const isWorksheet = (pages: string[][]) => (pages[0] ?? []).slice(0, 8).some((l) => /uitwerkbijlage|answer sheet/i.test(l));

/** Where the sources of these questions are, with their text. `doc` is the place in `booklets`, or -1 for the paper itself. */
export function sourcesOf(paper: string[][], booklets: string[][][], questions: number[], max = 8000): { text: string; at: { doc: number; page: number }[] } {
  const lines = paper.flat(), at: { doc: number; page: number }[] = [], texts: string[] = [];
  const add = (doc: number, page: number) => { if (!at.some((p) => p.doc === doc && p.page === page)) at.push({ doc, page }); };
  const refs: Ref[] = [];
  for (const n of questions) for (const r of refsOf(lines, n)) if (!refs.some((x) => x.kind === r.kind && x.n === r.n)) refs.push(r);
  let room = max;
  for (const ref of refs) {
    for (const doc of [...booklets.keys(), -1]) {
      const pages = doc < 0 ? paper : booklets[doc]!;
      if (doc >= 0 && isWorksheet(pages)) continue;
      const all = pages.flatMap((p, i) => p.map((line) => ({ line, page: i + 1 })));
      const from = all.findIndex(({ line }) => { const h = headOf(line); return h?.kind === ref.kind && h.n === ref.n; });
      if (from < 0) continue;
      // It ends at the next one; a figure can stand inside a text, so that does not end a text.
      const whole = (kind: string) => kind === 'text' || kind === 'source';
      let to = all.findIndex(({ line }, i) => { const h = i > from ? headOf(line) : null; return !!h && (h.kind !== ref.kind || h.n !== ref.n) && (whole(h.kind) || !whole(ref.kind)); });
      if (to < 0) to = all.length;
      // In the paper itself the questions follow the text.
      if (doc < 0) { const start = startIn(lines), ask = all.findIndex(({ line }, i) => i > from && start(line) !== null); if (ask > 0 && ask < to) to = ask; }
      const piece = all.slice(from, to), text = piece.map((l) => l.line).join('\n').slice(0, room);
      if (text.length > 20) { texts.push(text); room -= text.length; }
      for (const page of new Set(piece.slice(0, -1).concat(piece[0]!).map((l) => l.page))) if (page < piece[0]!.page + 3) add(doc, page);
      break;
    }
  }
  // The worksheet page with the drawing or table to complete.
  for (const n of questions) if (/uitwerkbijlage|answer sheet/i.test(questionText(lines, n))) for (const [doc, pages] of booklets.entries()) {
    const page = isWorksheet(pages) ? pages.findIndex((p) => p.some((l) => new RegExp(`^(?:vraag\\s+)?(?:\\d{1,3}(?:,| en)\\s+)*${n}(?!\\s*/|\\d|[.,]\\d)(?:\\s|$)`, 'i').test(l))) : -1;
    if (page >= 0) add(doc, page + 1);
  }
  return { text: texts.join('\n\n'), at };
}
