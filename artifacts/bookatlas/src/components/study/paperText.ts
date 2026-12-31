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
/** "4p 12 Bereken …" (Dutch exams), "Question 12" or "12. …". */
const questionStart = (l: string) => { const m = /^\d{1,2}p\s+(\d{1,3})\b/.exec(l) ?? /^(?:question|vraag|exercice)\s+(\d{1,3})\b/i.exec(l) ?? /^(\d{1,3})\.\s+\S/.exec(l); return m ? Number(m[1]) : null; };
const schemeStart = (l: string) => { const m = /^(\d{1,3})\s+maximumscore\b/i.exec(l); return m ? Number(m[1]) : null; };

export const questionNumbers = (lines: string[]) => [...new Set(lines.map(questionStart).filter((n): n is number => n !== null))].sort((a, b) => a - b);
export const questionText = (lines: string[], n: number) => between(lines, questionStart, n, 3000);
export const schemeText = (lines: string[], n: number) => between(lines, schemeStart, n, 5000);
/** Multiple-choice schemes list "12 B" lines. */
export const shortScheme = (lines: string[], n: number) => lines.find((l) => new RegExp(`^${n}\\s+[A-H]\\b`).test(l)) ?? '';

/** What the Study Companion gets for one question: the text just before it (most questions need it) and the question. */
export function questionWithContext(lines: string[], n: number, before = 3200) {
  const text = questionText(lines, n);
  if (!text) return '';
  const at = lines.findIndex((l) => questionStart(l) === n);
  const context = lines.slice(0, Math.max(0, at)).join('\n').slice(-before);
  return `${context ? `TEXT BEFORE THE QUESTION:\n${context}\n\n` : ''}QUESTION ${n}:\n${text}`;
}
export const schemeFor = (lines: string[], n: number) => schemeText(lines, n) || shortScheme(lines, n);
