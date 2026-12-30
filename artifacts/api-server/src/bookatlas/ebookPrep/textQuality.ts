/**
 * Manuscript quality (owner brief 2026-12-29). These are the checks and fixes first done by hand on The Revelation
 * Protocol. They run on every book before it can go live on BooksAtlas or be sent to Amazon KDP, Lulu or any other
 * store, because those all receive the prepared file. The audiobook narration and the reader read the same text.
 * The directives for people and assistants who edit books are in docs/manuscript-quality-rules.md.
 *
 * Only mechanical fixes are made on their own: joining a sentence a PDF split over two paragraphs, removing a copy
 * of a paragraph or sentence printed twice close together, editor's notes, chat lines left by a writing assistant,
 * picture credits with no picture, stray footnote numbers, a numbered list that repeats or skips a number, and web
 * addresses missing "//". Every change is listed in the preparation report, with the words it touched. Anything that
 * needs the author's judgement (a paragraph repeated far away, one that nearly repeats another, a chat question that
 * has to be rewritten) is reported and left as written.
 */
import { st } from '@workspace/bookatlas-catalog/server-text';
import { decodeEntities, escapeXml } from './opf.js';

export interface Block { tag: string; open: string; inner: string; gap: string }
export interface Doc { name: string; blocks: Block[]; tail: string }
export interface Issue { message: string; fixable: boolean }
export interface Outcome { issues: Issue[]; changes: string[] }
export type Lang = 'en' | 'nl' | 'fr' | 'other';

const STEP = /^(\d{1,2})[.)]\s/;
const BLOCK = /<(p|h[1-6]|li)\b([^>]*)>([\s\S]*?)<\/\1>/g;

export function parseDoc(name: string, html: string): Doc {
  const blocks: Block[] = [];
  let last = 0;
  for (const m of html.matchAll(BLOCK)) {
    if (/<(p|h[1-6]|li|div|table)\b/i.test(m[3]!)) continue; // nested blocks: leave this part alone
    blocks.push({ tag: m[1]!, open: `<${m[1]}${m[2]}>`, inner: m[3]!, gap: html.slice(last, m.index) });
    last = m.index! + m[0].length;
  }
  return { name, blocks, tail: html.slice(last) };
}

export function renderDoc(doc: Doc) {
  return doc.blocks.map((b) => `${b.gap}${b.open}${b.inner}</${b.tag}>`).join('') + doc.tail;
}

/** Paragraphs of plain text (the reader's content and the online editor) as blocks. */
export function textDoc(name: string, paragraphs: string[]): Doc {
  return { name, blocks: paragraphs.map((p) => ({ tag: 'p', open: '<p>', inner: escapeXml(p), gap: '' })), tail: '' };
}
export const docParagraphs = (doc: Doc) => doc.blocks.map((b) => decodeEntities(b.inner.replace(/<[^>]*>/g, '')));

const plain = (inner: string) => decodeEntities(inner.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
const cache = new Map<string, string>();
/** The words of a block's markup (cached: the checks read every paragraph many times). */
export function textOf(inner: string) {
  let t = cache.get(inner);
  if (t === undefined) {
    if (cache.size > 50_000) cache.clear();
    t = plain(inner);
    cache.set(inner, t);
  }
  return t;
}
/** Text for comparing: hyphens, quotes and spaces made uniform. */
const norm = (s: string) => s.replace(/[\u2010-\u2012\u00ad]/g, '-').replace(/[“”«»„]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const excerpt = (s: string, n = 80) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

export function languageOf(language: string | undefined): Lang {
  const l = (language ?? '').trim().toLowerCase();
  if (/^(en|english)\b/.test(l)) return 'en';
  if (/^(nl|dutch|nederlands)\b/.test(l)) return 'nl';
  if (/^(fr|french|français|francais)\b/.test(l)) return 'fr';
  return 'other';
}

/** Remove block i, keeping the markup between blocks (it may open or close sections). */
function removeBlock(doc: Doc, i: number) {
  const [gone] = doc.blocks.splice(i, 1);
  if (doc.blocks[i]) doc.blocks[i]!.gap = gone!.gap + doc.blocks[i]!.gap;
  else doc.tail = gone!.gap + doc.tail;
}
const adjacent = (b: Block) => b.gap.trim() === '';
const hasPicture = (s: string) => /<(img|svg|image|figure)\b/i.test(s);

// --- Sentences split over two paragraphs -----------------------------------------------------

const SMALL_WORDS: Record<Lang, string> = {
  en: 'a an the of to and or in on at by for with into from as that than which who whose whom is are be was were can could will would should may might must not no nor but if when where while because so its their your our his her my this these those all any each every both either neither such very more most less least only also just even then there here what how why become becomes onto upon within without between among through across over under above below about against toward towards',
  nl: 'de het een van en of in op met voor naar die dat is zijn te om als bij door uit aan over tot maar niet wordt worden ons onze uw hun zijn haar deze dit',
  fr: 'le la les un une des de du et ou en au aux pour par sur dans avec que qui est sont ce cette ces son sa ses leur leurs mais ne pas plus notre votre nos vos',
  other: '',
};
/** Most longer words capitalised: a title or heading. */
function titleCase(s: string) {
  const words = s.split(' ').filter((w) => /^\p{L}{4,}/u.test(w));
  return words.length >= 2 && words.filter((w) => /^\p{Lu}/u.test(w)).length / words.length >= 0.7;
}
const ENDS_SENTENCE = /[.!?:;"”’)\]…»]$/;

function splitParagraphs(docs: Doc[], lang: Lang, apply: boolean): Outcome {
  const small = new Set((SMALL_WORDS[lang] + ' ' + SMALL_WORDS.en).split(' ').filter(Boolean));
  let joined = 0, footnotes = 0;
  for (const doc of docs) {
    for (let i = 0; i + 1 < doc.blocks.length; i += 1) {
      const a = doc.blocks[i]!, b = doc.blocks[i + 1]!;
      if (a.tag !== 'p' || b.tag !== 'p' || !adjacent(b) || hasPicture(a.inner + b.inner)) continue;
      const ta = textOf(a.inner), tb = textOf(b.inner);
      // A full stop (or ! ? …), even inside closing quotes, ends the paragraph. A colon, semicolon, quote or bracket
      // ends it unless the next paragraph goes on in lower case.
      if (!ta || !tb || /[.!?…]["”’»)\]]*$/.test(ta)) continue;
      const soft = ENDS_SENTENCE.test(ta);
      const footnote = /:$/.test(ta) ? null : /^\d{1,2}\s+(?=\p{Ll})(?!x\s*\d)/u.exec(tb); // not "12 x 12", nor a list after a colon
      const rest = footnote ? tb.slice(footnote[0].length) : tb;
      const lastWord = /[\p{L}’']+$/u.exec(ta)?.[0].toLowerCase();
      const hyphenated = /\p{L}[-\u2010\u2011]$/u.test(ta);
      // A list item, including Word's "o" sub-bullet, starts its own line.
      if (/^(?:[•·▪◦–]|o)\s+\p{Lu}/u.test(rest)) continue;
      // Short lines on both sides are verse or a list, not a page break.
      if (!hyphenated && ta.length < 50) continue;
      const lower = /^["“‘«(]?\p{Ll}/u.test(rest);
      // A byline under a title ("by Ada Writer"), or a title or heading in Title Case, is not a broken sentence.
      if (/^(by|par|door|von|por)\s+\p{Lu}/u.test(rest) && tb.length < 80) continue;
      if (titleCase(ta) && (!lower || tb.length < 40)) continue;
      // Ending on a small word ("the", "in") joins a capitalised next line only after a full-width line, not a heading.
      const smallEnd = !!lastWord && small.has(lastWord) && ta.length >= 80 && !/^(\d+[.)]|[•·▪◦o]\s)/.test(rest);
      // An affirmation or quotation still open at a comma goes on in the next paragraph.
      const openQuote = /,$/.test(ta) && (norm(ta).match(/"/g)?.length ?? 0) % 2 === 1 && /^\p{L}/u.test(rest) && (norm(rest).match(/"/g)?.length ?? 0) % 2 === 1;
      const joins = soft ? lower : openQuote || hyphenated || lower || /^[—–]/.test(rest) || smallEnd;
      if (!joins) continue;
      joined += 1;
      if (footnote) footnotes += 1;
      if (!apply) continue;
      let next = b.inner.trimStart();
      if (footnote) next = next.replace(/^((?:<[^>]+>)*)\d{1,2}\s+/, '$1');
      a.inner = a.inner.trimEnd() + (hyphenated ? '' : ' ') + next;
      removeBlock(doc, i + 1);
      i -= 1; // the joined paragraph may continue into the next one too
    }
  }
  if (!joined) return { issues: [], changes: [] };
  return {
    issues: [{ message: st('{n} sentences are split over two paragraphs, a leftover from a PDF or Word export.', { n: joined }), fixable: true }],
    changes: apply ? [
      st('Joined {n} sentences that were split over two paragraphs (a leftover from a PDF or Word export).', { n: joined }),
      ...(footnotes ? [st('Removed {n} stray footnote numbers left by the PDF.', { n: footnotes })] : []),
    ] : [],
  };
}

// --- Paragraphs and sentences printed twice --------------------------------------------------

const NEAR = 40; // blocks: a copy this close is a slip, not a deliberate refrain
const QUOTED = /^["“«„']/;
/** A numbered step is part of one practice: removing it from a different practice would leave a step out. */
const AUTO_REMOVE = (t: string) => t.length >= 100 && !QUOTED.test(t) && !STEP.test(t);

function shingles(s: string) {
  const w = norm(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').split(' ');
  const out = new Set<string>();
  for (let i = 0; i + 4 < w.length; i += 1) out.add(w.slice(i, i + 5).join(' '));
  return out;
}

function repeatedParagraphs(docs: Doc[], apply: boolean): Outcome {
  const issues: Issue[] = [], changes: string[] = [];
  const seen = new Map<string, number>();
  let near = 0, reported = 0;
  for (const doc of docs) {
    const texts = doc.blocks.map((b) => norm(textOf(b.inner)));
    for (let i = 0; i < doc.blocks.length; i += 1) {
      const t = texts[i]!;
      if (t.length < 60) continue;
      const earlier = texts.slice(Math.max(0, i - NEAR), i).indexOf(t);
      if (earlier >= 0 && AUTO_REMOVE(t)) {
        near += 1;
        if (apply) { changes.push(st('Removed a paragraph printed twice: “{text}”', { text: excerpt(t) })); removeBlock(doc, i); texts.splice(i, 1); i -= 1; }
        continue;
      }
      if (earlier >= 0 && !QUOTED.test(t) && reported < 10) {
        reported += 1;
        issues.push({ message: st('This paragraph appears {n} times in the book; check whether every copy should stay: “{text}”', { n: 2, text: excerpt(t) }), fixable: false });
        continue;
      }
      seen.set(t, (seen.get(t) ?? 0) + 1);
    }
  }
  if (near) issues.push({ message: st('{n} paragraphs are printed twice close together.', { n: near }), fixable: true });
  for (const [t, n] of seen) {
    if (n > 1 && !QUOTED.test(t) && t.length >= 120 && reported < 10) {
      reported += 1;
      issues.push({ message: st('This paragraph appears {n} times in the book; check whether every copy should stay: “{text}”', { n, text: excerpt(t) }), fixable: false });
    }
  }
  // A paragraph that says nearly the same as one shortly before it (rewritten copies): the author decides.
  let similar = 0;
  for (const doc of apply ? [] : docs) {
    if (similar >= 10) break;
    const sets = doc.blocks.map((b) => { const t = textOf(b.inner); return t.length >= 150 && !QUOTED.test(t) ? shingles(t) : null; });
    sets.forEach((s, i) => {
      if (!s || similar >= 10) return;
      for (let j = Math.max(0, i - 12); j < i; j += 1) {
        const o = sets[j];
        if (!o) continue;
        let common = 0;
        for (const x of s) if (o.has(x)) common += 1;
        if (common / Math.min(s.size, o.size) >= 0.6 && common / Math.max(s.size, o.size) < 1) {
          similar += 1;
          issues.push({ message: st('This paragraph nearly repeats one shortly before it; check whether both should stay: “{text}”', { text: excerpt(textOf(doc.blocks[i]!.inner)) }), fixable: false });
          break;
        }
      }
    });
  }
  return { issues, changes };
}

const SENTENCE = /[^.!?]+[.!?]+["”’»)]*(?=\s|$)/g;
/** The sentence as it may be written in the markup: as is, or with its quotes as entities. */
const spellings = (s: string) => [...new Set([s, escapeXml(s), s.replace(/"/g, '&quot;'), s.replace(/'/g, '&#39;'), s.replace(/'/g, '&apos;')])];

function repeatedSentences(docs: Doc[], apply: boolean): Outcome {
  const issues: Issue[] = [], changes: string[] = [];
  let fixable = 0;
  for (const doc of docs) {
    for (const b of doc.blocks) {
      const sentences = (textOf(b.inner).match(SENTENCE) ?? []).map((s) => s.trim()).filter((s) => s.length >= 40);
      const counted = new Set<string>();
      for (const s of sentences) {
        if (counted.has(norm(s))) {
          const raw = spellings(s).find((r) => { const k = b.inner.indexOf(r); return k >= 0 && b.inner.indexOf(r, k + r.length) >= 0; });
          if (!raw) { if (issues.length < 10) issues.push({ message: st('A sentence is printed twice inside one paragraph: “{text}”', { text: excerpt(s) }), fixable: false }); continue; }
          fixable += 1;
          if (apply) {
            const second = b.inner.indexOf(raw, b.inner.indexOf(raw) + raw.length);
            b.inner = b.inner.slice(0, second).replace(/\s+$/, '') + b.inner.slice(second + raw.length);
            changes.push(st('Removed a sentence printed twice in one paragraph: “{text}”', { text: excerpt(s) }));
          }
        }
        counted.add(norm(s));
      }
    }
  }
  if (fixable) issues.unshift({ message: st('{n} sentences are printed twice inside the same paragraph.', { n: fixable }), fixable: true });
  return { issues, changes };
}

// --- Editor's notes, chat leftovers, picture credits ------------------------------------------

const INLINE_NOTE = /\s*\((?:duplicate|recap removed|reprise removed|todo|tk|note to (?:self|editor))\b[^)]{0,300}\)|\s*\[(?:todo|tk)\b[^\]]{0,300}\]|\s*[([][^)\]]{0,200}\bconsider cutting\b[^)\]]{0,200}[)\]]/gi;
const NOTE_BLOCK = /^(?:note|recap|reprise|editor['’]?s note|todo|tk)\b.{0,300}\b(?:consider cutting|cut one|cut this|merge|remove this|delete this)\b|^lorem ipsum\b/i;
// Fill-in blanks such as "[Insert Name of Pattern]" belong to a practice and stay; these are reported, not removed.
const NOTE_LEFT = /\bconsider cutting\b|\bDUPLICATE\b|\bTODO\b|\[TK\]|\[(?:citation needed|placeholder|source)\]|lorem ipsum/i;

function editorNotes(docs: Doc[], apply: boolean): Outcome {
  const issues: Issue[] = [], changes: string[] = [];
  let n = 0;
  for (const doc of docs) {
    for (let i = 0; i < doc.blocks.length; i += 1) {
      const b = doc.blocks[i]!;
      const t = textOf(b.inner);
      if (NOTE_BLOCK.test(t)) {
        n += 1;
        if (apply) { changes.push(st('Removed an editor’s note: “{text}”', { text: excerpt(t) })); removeBlock(doc, i); i -= 1; }
        continue;
      }
      const notes = b.inner.match(INLINE_NOTE);
      if (notes) {
        n += notes.length;
        if (apply) {
          for (const note of notes) changes.push(st('Removed an editor’s note: “{text}”', { text: excerpt(textOf(note)) }));
          b.inner = b.inner.replace(INLINE_NOTE, '');
          if (!textOf(b.inner)) { removeBlock(doc, i); i -= 1; }
        }
        continue;
      }
      if (NOTE_LEFT.test(t) && issues.length < 10) issues.push({ message: st('An editor’s note is left in the text: “{text}”', { text: excerpt(t) }), fixable: false });
    }
  }
  if (n) issues.unshift({ message: st('{n} editor’s notes are left in the text.', { n }), fixable: true });
  return { issues, changes };
}

/** Sentences a writing assistant says to its user, never part of a book. Removed whole. */
const CHAT_LINE = new RegExp([
  String.raw`Let[’']?s dive (?:right )?in!?`, String.raw`Let us dive in!?`, String.raw`I hope (?:this|that) helps[.!]?`,
  String.raw`Let me know if [^.?!<]{0,200}[.?!]`, String.raw`(?:Would|Do) you (?:like|want) me to [^?<]{0,240}\?`,
  String.raw`Shall I [^?<]{0,240}\?`, String.raw`If you['’]d like, I can [^.?!<]{0,240}[.?!]`, String.raw`As an AI(?: language model)?,? [^.?!<]{0,240}[.?!]`,
  String.raw`Wilt u dat ik [^?<]{0,240}\?`, String.raw`Laat (?:me|het me) weten [^.?!<]{0,200}[.?!]`,
  String.raw`(?:Voulez|Souhaitez)-vous que je [^?<]{0,240}\?`, String.raw`Dites-moi si [^.?!<]{0,200}[.?!]`,
].map((p) => `(?:${p})`).join('|'), 'gi');
/** "Are you ready for the Third Trumpet, where …?" → "Next comes the Third Trumpet, where …." */
const READY = /Are you ready (?:for|to (?:move into|move on to|proceed to|hear|explore|dive into|enter|begin)) ([^?<]{3,300})\?/g;
const DOUBLED = /\b(Let (?:us|is) proceed to) to proceed to\b|\bLet is proceed\b|\b(to|the|of|and|for|with|het|een|van|le|des|du) \2\b/gi;
const CHAT_LEFT = /\b(?:are you ready|shall we (?:proceed|continue|begin)|would you like|let me know|I['’]m excited to|I am excited to)\b|\b(?:êtes-vous prêt|bent u er klaar voor)\b/i;

function chatLeftovers(docs: Doc[], apply: boolean): Outcome {
  const issues: Issue[] = [], changes: string[] = [];
  let n = 0;
  for (const doc of docs) {
    for (let i = 0; i < doc.blocks.length; i += 1) {
      const b = doc.blocks[i]!;
      if (/^h/.test(b.tag)) continue;
      const lines = b.inner.match(CHAT_LINE) ?? [], ready = [...b.inner.matchAll(READY)], doubled = b.inner.match(DOUBLED) ?? [];
      n += lines.length + ready.length + doubled.length;
      if (apply) {
        for (const l of lines) changes.push(st('Removed a leftover chat line: “{text}”', { text: excerpt(textOf(l)) }));
        for (const r of ready) changes.push(st('Rewrote a leftover chat question as a plain sentence: “{text}”', { text: excerpt(textOf(r[0])) }));
        for (const d of doubled) changes.push(st('Removed a doubled word: “{text}”', { text: textOf(d) }));
        b.inner = b.inner.replace(CHAT_LINE, '').replace(READY, (_, rest: string) => `Next comes ${rest.trim()}.`)
          .replace(DOUBLED, (m, proceed?: string, word?: string) => (proceed ? proceed.replace(/ is /, ' us ') : word ?? 'Let us proceed'))
          .replace(/\s{2,}/g, ' ').replace(/\s+([.,;:!?])/g, '$1').trim();
        if (!textOf(b.inner)) { removeBlock(doc, i); i -= 1; continue; }
      }
      const t = textOf(b.inner.replace(CHAT_LINE, '').replace(READY, ''));
      if (CHAT_LEFT.test(t) && issues.length < 10) {
        issues.push({ message: st('This reads like a line left over from a chat with a writing assistant; rewrite it as part of the book: “{text}”', { text: excerpt(t, 120) }), fixable: false });
      }
    }
  }
  if (n) issues.unshift({ message: st('{n} lines are left over from a chat with a writing assistant.', { n }), fixable: true });
  return { issues, changes };
}

const CREDIT = /^(?:(?:image|photo|picture|illustration|figure)\s*(?:by|credit|courtesy|source|left|right|above|below|©)\b.{0,200}|(?:©\s*)?(?:shutterstock|getty images|adobe stock|istock|unsplash|pixabay|depositphotos|dreamstime)\b.{0,80})$/i;

function orphanCredits(docs: Doc[], apply: boolean): Outcome {
  const changes: string[] = [];
  let n = 0;
  for (const doc of docs) {
    for (let i = 0; i < doc.blocks.length; i += 1) {
      const b = doc.blocks[i]!;
      const t = textOf(b.inner);
      if (t.length > 220 || !CREDIT.test(t)) continue;
      const around = [doc.blocks[i - 1]?.inner, b.gap, b.inner, doc.blocks[i + 1]?.gap, doc.blocks[i + 1]?.inner].join('');
      if (hasPicture(around)) continue;
      n += 1;
      if (apply) { changes.push(st('Removed a picture credit with no picture: “{text}”', { text: excerpt(t) })); removeBlock(doc, i); i -= 1; }
    }
  }
  return { issues: n ? [{ message: st('{n} picture credits have no picture next to them.', { n }), fixable: true }] : [], changes };
}

// --- Numbered steps and web addresses ----------------------------------------------------------

function stepNumbering(docs: Doc[], apply: boolean): Outcome {
  const changes: string[] = [];
  let n = 0;
  for (const doc of docs) {
    let run: number[] = [];
    const close = () => {
      const nums = run.map((i) => Number(STEP.exec(textOf(doc.blocks[i]!.inner))![1]));
      // 1, 1, 2, 3 or 1, 2, 4: a slip. A number going down (1 … 5, 4) is two lists or a quoted list: left alone.
      if (run.length >= 3 && nums[0] === 1 && nums.some((x, k) => x !== k + 1) && nums.every((x, k) => !k || x >= nums[k - 1]!)) {
        n += 1;
        if (apply) {
          run.forEach((i, k) => { const b = doc.blocks[i]!; b.inner = b.inner.replace(/^((?:\s|<[^>]+>)*)\d{1,2}(?=[.)])/, `$1${k + 1}`); });
          changes.push(st('Renumbered the steps {from} to 1–{n}.', { from: nums.join(', '), n: nums.length }));
        }
      }
      run = [];
    };
    doc.blocks.forEach((b, i) => {
      const m = STEP.exec(textOf(b.inner));
      if (!m) { close(); return; }
      const prev = run.length ? Number(STEP.exec(textOf(doc.blocks[run[run.length - 1]!]!.inner))![1]) : 0;
      if (run.length && Number(m[1]) === 1 && prev !== 1) close(); // a new list starts
      run.push(i);
    });
    close();
  }
  return { issues: n ? [{ message: st('{n} numbered lists skip or repeat a number.', { n }), fixable: true }] : [], changes };
}

const BROKEN_LINK = /\b(https?):\/?(?!\/)(?=[a-z0-9])/gi;

function brokenLinks(docs: Doc[], apply: boolean): Outcome {
  let n = 0;
  for (const doc of docs) for (const b of doc.blocks) {
    const hits = b.inner.match(BROKEN_LINK);
    if (!hits) continue;
    n += hits.length;
    if (apply) b.inner = b.inner.replace(BROKEN_LINK, '$1://');
  }
  if (!n) return { issues: [], changes: [] };
  return {
    issues: [{ message: st('{n} web addresses are missing “//”.', { n }), fixable: true }],
    changes: apply ? [st('Repaired {n} web addresses missing “//”.', { n })] : [],
  };
}

// --- Lessons from the full edit of The Revelation Protocol (owner request 2026-12-30) ------------

/** Applies a change to the words of a block only, never to its tags. */
const inWords = (inner: string, change: (words: string) => string) => inner.split(/(<[^>]+>)/).map((part) => (part.startsWith('<') ? part : change(part))).join('');

/** One mechanical, word-level fix: counted when checking, made and listed when applying. */
function wordFix(docs: Doc[], apply: boolean, change: (words: string, hit: (example: string) => void) => string, issue: (n: number) => string, done: (n: number, examples: string) => string): Outcome {
  const examples: string[] = [];
  let n = 0;
  const hit = (example: string) => { n += 1; if (examples.length < 3 && !examples.includes(example)) examples.push(example); };
  for (const doc of docs) for (const b of doc.blocks) {
    const next = inWords(b.inner, (words) => change(words, hit));
    if (apply) b.inner = next;
  }
  if (!n) return { issues: [], changes: [] };
  return { issues: [{ message: issue(n), fixable: true }], changes: apply ? [done(n, `“${examples.join('”, “')}”`)] : [] };
}

/** "self- judgment" → "self-judgment". Only after "self-": "pre- and post-war", "in- als uitvoer" and "ein- und ausgehen" are correct. */
const HANGING = /(?<![\p{L}-])(self)([-\u2010\u2011]) (?!(?:and|or|to|nor|but|than|then|versus|vs|through|as|so|en|of|et|ou)\b)(\p{Ll}{2,})/gu;
const brokenHyphens = (docs: Doc[], apply: boolean) => wordFix(docs, apply,
  (w, hit) => w.replace(HANGING, (m, a: string, h: string, b: string) => { hit(m); return `${a}${h}${b}`; }),
  (n) => st('{n} hyphenated words have a stray space (“self- judgment”).', { n }),
  (n, examples) => st('Closed the stray space in {n} hyphenated words: {examples}', { n, examples }));

/** English compounds that lose their hyphen when a PDF is converted. */
const GLUED = /(?<![\w.@/#-])(?:(self)(aware(?:ness)?|reflection|sustaining|correcting|identit(?:y|ies)|judge?ment|worth|esteem|control|confidence|discipline|doubt|discovery|mastery|healing|knowledge|governance|sufficien(?:t|cy))|(high|low|higher|lower)(frequency|voltage|vibration(?:al)?|density|dimensional|conductivity|quality))\b(?![\w-]*(?:@|\/|\.\w))/gi;
const gluedWords = (docs: Doc[], lang: Lang, apply: boolean): Outcome => (lang !== 'en' ? { issues: [], changes: [] } : wordFix(docs, apply,
  (w, hit) => w.replace(GLUED, (m, s?: string, s2?: string, h?: string, h2?: string) => { hit(m); return `${s ?? h}-${s2 ?? h2}`; }),
  (n) => st('{n} compound words lost their hyphen (“selfawareness”).', { n }),
  (n, examples) => st('Restored the hyphen in {n} compound words: {examples}', { n, examples })));

/** Markdown left by a writing tool: **bold**, # headings, a stray ">" before a quotation. */
function markdownLeftovers(docs: Doc[], apply: boolean): Outcome {
  let n = 0;
  for (const doc of docs) for (const b of doc.blocks) {
    const next = inWords(b.inner, (w) => w
      .replace(/(?<![\w*])\*\*(?=\S)([^*]{1,300}?\S)\*\*(?![\w*])/g, '<strong>$1</strong>')
      .replace(/(?<![\w*])\*(?=[^\s*])([^*\n]{1,120}?[^\s*])\*(?![\w*])/g, '<em>$1</em>')
      .replace(/^(\s*)#{1,6}\s+(?=[^\s#])/, '$1')
      .replace(/(:\s*)(?:&gt;|>)\s+(?=["“«&])/g, '$1'));
    if (next === b.inner) continue;
    n += 1;
    if (apply) b.inner = next;
  }
  return n ? { issues: [{ message: st('{n} paragraphs contain formatting marks from a writing tool, such as ** or #.', { n }), fixable: true }],
    changes: apply ? [st('Turned the formatting marks (** or #) in {n} paragraphs into real formatting.', { n })] : [] } : { issues: [], changes: [] };
}

/** Straight and curly quotation marks: a printed book uses one kind. English only; other languages have their own marks. */
const ELIDED = /^'(?:em|til|cause|n|tis|twas|bout|round)\b/i;
function curly(inner: string) {
  if (/<(?:code|pre|kbd|samp)\b/i.test(inner)) return inner; // program text keeps its straight marks
  const parts = inner.split(/(<[^>]+>)/).map((p) => (p.startsWith('<') ? p : p.replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")));
  const words = parts.map((p) => (p.startsWith('<') ? '' : p)).join('');
  const inches = (i: number) => /\d/.test(words[i - 1] ?? '') && /^"\s*(?:[x×]\s*\d|(?:wide|tall|thick|by)\b)/.test(words.slice(i));
  const marks = [...words.matchAll(/["“”]/g)].map((m) => m.index!).filter((i) => !inches(i));
  const opensAt = (i: number) => /^$|[\s([—–/‘]/.test(words[i - 1] ?? '');
  // An even number of marks is open, close, open, close. Otherwise the neighbours decide.
  const paired = marks.length % 2 === 0 && marks.every((i, k) => (k % 2 ? !/\s/.test(words[i - 1] ?? ' ') : !/\s/.test(words[i + 1] ?? ' ')));
  let open = false;
  const to = new Map(marks.map((i, k) => {
    // After a dash the mark closes when a quotation is open: “I thought—” she stopped.
    open = paired ? k % 2 === 0 : opensAt(i) && !(open && /[—–]/.test(words[i - 1] ?? ''));
    return [i, open ? '“' : '”'];
  }));
  let at = 0;
  return parts.map((p) => {
    if (p.startsWith('<')) return p;
    const out = [...Array(p.length).keys()].map((k) => {
      const i = at + k, c = p[k]!;
      if (to.has(i)) return to.get(i)!;
      if (c !== "'") return c;
      if (ELIDED.test(words.slice(i, i + 8))) return '’';
      return (opensAt(i) || to.get(i - 1) === '“') && /\p{L}/u.test(words[i + 1] ?? '') ? '‘' : '’';
    }).join('');
    at += p.length;
    return out;
  }).join('');
}
function typography(docs: Doc[], lang: Lang, apply: boolean): Outcome {
  let straight = 0, dots = 0, dashes = 0;
  for (const doc of docs) for (const b of doc.blocks) {
    const t = textOf(b.inner);
    straight += t.match(/"/g)?.length ?? 0;
    dots += t.match(/(?<!\.)\.{3}(?!\.)/g)?.length ?? 0;
    dashes += t.match(/(?<=\p{L}\s?)--(?=\s?\p{L})/gu)?.length ?? 0;
  }
  const quotes = lang === 'en' && straight >= 20;
  if (!quotes && dots + dashes < 3) return { issues: [], changes: [] };
  if (apply) for (const doc of docs) for (const b of doc.blocks) {
    if (quotes) b.inner = curly(b.inner);
    if (dots + dashes >= 3) b.inner = inWords(b.inner, (w) => w.replace(/(?<!\.)\.{3}(?!\.)/g, '…').replace(/(?<=\p{L}\s?)--(?=\s?\p{L})/gu, '—'));
  }
  const n = (quotes ? straight : 0) + (dots + dashes >= 3 ? dots + dashes : 0);
  return {
    issues: [{ message: st('{n} straight quotation marks, loose dots or double hyphens; books use “ ”, … and —.', { n }), fixable: true }],
    changes: apply ? [st('Set {n} quotation marks, ellipses and dashes in book typography (“ ”, …, —).', { n })] : [],
  };
}

/** "2. Audit your habits. 3. Accept the reward: …": two steps printed in one paragraph. */
function gluedSteps(docs: Doc[], apply: boolean): Outcome {
  const changes: string[] = [];
  let n = 0;
  for (const doc of docs) for (let i = 0; i < doc.blocks.length; i += 1) {
    const b = doc.blocks[i]!, step = STEP.exec(textOf(b.inner));
    if (!step || b.tag !== 'p' || b.inner.includes('<')) continue;
    const next = Number(step[1]) + 1;
    const cut = new RegExp(String.raw`[.!?]["”’]?\s+(?=${next}\.\s\p{Lu}[^.:]{2,60}:)`, 'u').exec(b.inner);
    if (!cut) continue;
    n += 1;
    if (!apply) continue;
    const at = cut.index + cut[0].length;
    changes.push(st('Put step {n} on its own line.', { n: next }));
    doc.blocks.splice(i + 1, 0, { ...b, open: b.open.replace(/\sid="[^"]*"/, ''), inner: b.inner.slice(at), gap: '\n' });
    b.inner = b.inner.slice(0, at).trimEnd();
  }
  return { issues: n ? [{ message: st('{n} numbered steps are printed inside the step before them.', { n }), fixable: true }] : [], changes };
}

const HEAD_SMALL = new Set('of the and or a an to in on for with as at by from into vs & — – - is are within through without beyond'.split(' '));
const BODY_START = /^(?:The|This|That|It|When|In|As|You|Your|If|A|An|To|We|Our|My|Every|Each|And|But|So|Now|Here|There|These|Those|What|How|Why|Once|While|After|Before|For|With|Through|Instead|Imagine|Visualize|Notice)$/;
/** Where a title runs straight into its first sentence: "The Great Airing Out What emerges from the abyss…". */
export function gluedHeadingEnd(s: string): number | null {
  if (/^\d/.test(s) || QUOTED.test(s)) return null;
  const words = [...s.matchAll(/\S+/g)];
  let capitals = 0;
  for (let k = 0; k < Math.min(words.length - 3, 18); k += 1) {
    const w = words[k]![0], core = w.replace(/^["“”‘’([]+|[)\]"“”’:,]+$/g, '');
    if (!core) continue;
    if (/["“”]/.test(w) || (/[.!?;]$/.test(w))) return null;
    const capital = /^[\p{Lu}\d]/u.test(core);
    if (!capital && !HEAD_SMALL.has(core.toLowerCase())) return null;
    const after = [words[k + 1]![0], words[k + 2]![0]].map((x) => x.replace(/^["“‘(]/, ''));
    const last = words[k - 1]?.[0] ?? '';
    if (capital && k >= 3 && capitals >= 3 && BODY_START.test(core) && after.every((x) => /^\p{Ll}/u.test(x)) && !/[:,—–-]$/.test(last) && !HEAD_SMALL.has(last.toLowerCase())) return words[k]!.index!;
    if (capital) capitals += 1;
  }
  return null;
}
function gluedHeadings(docs: Doc[]): Outcome {
  const found: string[] = [];
  for (const doc of docs) for (const b of doc.blocks) {
    if (b.tag !== 'p') continue;
    const t = textOf(b.inner), end = gluedHeadingEnd(t);
    if (end) found.push(t.slice(0, end).trim());
  }
  if (!found.length) return { issues: [], changes: [] };
  const examples = `“${found.slice(0, 5).map((f) => excerpt(f, 60)).join('”, “')}”`;
  return { issues: [{ message: st('{n} headings run straight into their first sentence; put each on its own line, for example {examples}', { n: found.length, examples }), fixable: false }], changes: [] };
}

/** Words that point outside the book: to a chat, a transcript, a picture that is not there. */
const OUTSIDE = /\b(?:in your (?:broader )?(?:framework|diagnostic|investigation)|(?:network|topic|subject)s? you (?:researched|asked about|mentioned)|as you requested|within this granular download|(?:the|this) transcript(?:'s|’s)?\b(?! of\b)|(?:the|this) (?:video|podcast) (?:says|explains|notes)|the speaker (?:also )?(?:says|criticizes|claims|notes)|on the day this was documented|identified in the investigation)\b/i;
const PICTURE_REF = /\b(?:as shown in the (?:image|picture|diagram|figure)|the (?:diagram|image|picture|chart|figure) (?:above|below|presented here|shown here))\b/i;
function outsideReferences(docs: Doc[]): Outcome {
  const issues: Issue[] = [];
  for (const doc of docs) doc.blocks.forEach((b, i) => {
    if (issues.length >= 10) return;
    const t = textOf(b.inner);
    const m = OUTSIDE.exec(t);
    if (m) issues.push({ message: st('This refers to something outside the book (a chat, a video, a transcript); rewrite it: “{text}”', { text: excerpt(t.slice(Math.max(0, m.index - 40)), 120) }), fixable: false });
    const p = PICTURE_REF.exec(t);
    if (p && !doc.blocks.slice(Math.max(0, i - 6), i + 7).some((x) => hasPicture(x.gap + x.inner))) {
      issues.push({ message: st('The text points to a picture that is not there: “{text}”', { text: excerpt(t.slice(Math.max(0, p.index - 40)), 120) }), fixable: false });
    }
  });
  return { issues, changes: [] };
}

/** A long paragraph that stops on a comma or a small word: the end of the sentence is missing. */
function unfinishedSentences(docs: Doc[], lang: Lang): Outcome {
  const small = new Set(SMALL_WORDS[lang].split(' ').filter(Boolean));
  const issues: Issue[] = [];
  for (const doc of docs) for (const [i, b] of doc.blocks.entries()) {
    if (b.tag !== 'p' || issues.length >= 10) continue;
    if (/^\p{Ll}/u.test(textOf(doc.blocks[i + 1]?.inner ?? ''))) continue; // split over two paragraphs: joined by splitParagraphs
    const t = textOf(b.inner);
    if (t.length < 120 || titleCase(t)) continue;
    const last = /[\p{L}’']+$/u.exec(t)?.[0].toLowerCase();
    if (/,$/.test(t) || (last && small.has(last))) issues.push({ message: st('This paragraph stops in the middle of a sentence: “{text}”', { text: `…${t.slice(-80)}` }), fixable: false });
  }
  return { issues, changes: [] };
}

/** Verses per chapter of the Book of Revelation: a reference past the last verse is a slip ("Verse 28" of chapter 21). */
const REVELATION_VERSES = [20, 29, 22, 11, 14, 17, 17, 13, 21, 11, 19, 17, 18, 20, 8, 21, 18, 24, 21, 15, 27, 21];
function verseReferences(docs: Doc[]): Outcome {
  const wrong = new Set<string>();
  for (const doc of docs) for (const b of doc.blocks) {
    for (const m of textOf(b.inner).matchAll(/\b(?:Revelation|Rev\.|Openbaring|Apocalypse)\s(\d{1,2})(?::|,?\s(?:verse|vers|verset)\s)(\d{1,3})(?:\s?[–-]\s?(\d{1,3}))?/gi)) {
      const verses = REVELATION_VERSES[Number(m[1]) - 1];
      if (!verses || Number(m[3] ?? m[2]) > verses) wrong.add(m[0]);
    }
  }
  return { issues: wrong.size ? [{ message: st('These Bible references do not exist; check chapter and verse: {examples}', { examples: [...wrong].slice(0, 8).join(', ') }), fixable: false }] : [], changes: [] };
}

/** Each check, in the order the fixes run (joins first, so repeats are compared as whole paragraphs). */
export const TEXT_CHECKS: { id: string; title: string; run(docs: Doc[], lang: Lang, apply: boolean): Outcome }[] = [
  { id: 'split-paragraphs', title: 'Sentences split over two paragraphs', run: (d, l, a) => splitParagraphs(d, l, a) },
  { id: 'glued-steps', title: 'Steps printed in one paragraph', run: (d, _l, a) => gluedSteps(d, a) },
  { id: 'editor-notes', title: 'Editor’s notes left in the text', run: (d, _l, a) => editorNotes(d, a) },
  { id: 'chat-leftovers', title: 'Lines left over from a writing assistant', run: (d, _l, a) => chatLeftovers(d, a) },
  { id: 'repeated-paragraphs', title: 'Paragraphs printed twice', run: (d, _l, a) => repeatedParagraphs(d, a) },
  { id: 'repeated-sentences', title: 'Sentences printed twice', run: (d, _l, a) => repeatedSentences(d, a) },
  { id: 'orphan-credits', title: 'Picture credits without a picture', run: (d, _l, a) => orphanCredits(d, a) },
  { id: 'step-numbering', title: 'Numbered steps', run: (d, _l, a) => stepNumbering(d, a) },
  { id: 'broken-links', title: 'Web addresses', run: (d, _l, a) => brokenLinks(d, a) },
  { id: 'broken-hyphens', title: 'Hyphenated words with a stray space', run: (d, _l, a) => brokenHyphens(d, a) },
  { id: 'glued-words', title: 'Compound words without their hyphen', run: (d, l, a) => gluedWords(d, l, a) },
  { id: 'markdown-leftovers', title: 'Formatting marks from a writing tool', run: (d, _l, a) => markdownLeftovers(d, a) },
  { id: 'typography', title: 'Quotation marks, dashes and ellipses', run: (d, l, a) => typography(d, l, a) },
  { id: 'glued-headings', title: 'Headings glued to their text', run: (d) => gluedHeadings(d) },
  { id: 'outside-references', title: 'References to something outside the book', run: (d) => outsideReferences(d) },
  { id: 'unfinished-sentences', title: 'Unfinished sentences', run: (d, l) => unfinishedSentences(d, l) },
  { id: 'verse-references', title: 'Bible references', run: (d) => verseReferences(d) },
];

/**
 * Cleans plain paragraphs (a chapter in the online editor or the reader's content) with the same fixes.
 * With keepCount, a fix that would join or remove a paragraph is not made but reported, because the editor keeps
 * every paragraph in place (reading positions, notes and the audiobook's highlighting point at them).
 * Returns the cleaned paragraphs, the changes made and what is left for the author.
 */
export function cleanParagraphs(paragraphs: string[], language?: string, options: { keepCount?: boolean } = {}) {
  const doc = textDoc('text', paragraphs);
  const lang = languageOf(language);
  const changes: string[] = [], left: string[] = [];
  for (const check of TEXT_CHECKS) {
    const before = doc.blocks.map((b) => ({ ...b }));
    const issues = check.run([doc], lang, false).issues;
    const done = check.run([doc], lang, true).changes;
    if (options.keepCount && doc.blocks.length !== before.length) {
      doc.blocks.splice(0, doc.blocks.length, ...before);
      left.push(...issues.map((i) => i.message));
      continue;
    }
    changes.push(...done);
    left.push(...check.run([doc], lang, false).issues.filter((i) => !i.fixable).map((i) => i.message));
  }
  return { paragraphs: docParagraphs(doc), changes, left };
}
