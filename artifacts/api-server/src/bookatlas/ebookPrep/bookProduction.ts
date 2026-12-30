/**
 * Book production and retail readiness, front cover to back cover (owner checklist 2026-12-30): front cover, front
 * matter, main body, back matter, back cover, and the files and metadata for Amazon KDP, Lulu, Google Play Books and
 * BooksAtlas. Every item is checked from the prepared file and the book details, or listed for the author to check by
 * eye. What is missing is drafted from what the author already wrote. Nothing is invented: no quotes, no reviews, no
 * biography. A draft that needs a fact only the author knows is left out and the item says what to supply.
 *
 * Store figures, read on the official pages on 2026-12-30:
 * KDP printing cost kdp.amazon.com/help/topic/G201834340, KDP royalty G201834330, KDP description G201189630,
 * Google Play files support.google.com/books/partner/answer/3424254.
 */
import type { Chapter } from '@workspace/bookatlas-catalog/types';
import { isValidIsbn, normaliseIsbn, printCoverSpec, TRIM_SIZES, type PrintCoverSpec, type SubmissionIntake } from '@workspace/bookatlas-catalog/publishing';
import { translator, type ServerLang, type Translate } from '@workspace/bookatlas-catalog/server-text';
import type { PrepReport } from './engine.js';
import type { ChecklistItem, Check } from './readiness.js';

export type SectionId = 'frontCover' | 'frontMatter' | 'body' | 'backMatter' | 'backCover' | 'distribution';
export interface ProductionSection { id: SectionId; title: string; items: ChecklistItem[] }
export interface PriceRow { market: string; currency: string; ebook: number; ebookRoyalty: number; print?: { cost: number; minimum: number; suggested: number; royalty: number } }
export interface ProductionDraft { id: string; title: string; text: string }
export interface BookProduction {
  sections: ProductionSection[];
  googlePlay: ChecklistItem[];
  booksAtlas: ChecklistItem[];
  drafts: ProductionDraft[];
  pricing: PriceRow[];
  done: number;
  total: number;
}

// --- Reading the book's parts --------------------------------------------------------------------

const FRONT = /^(?:cover|omslag|couverture|half.?title|title page|titelpagina|page de titre|copyright|colofon|mentions légales|contents|table of contents|inhoud|sommaire|dedication|opdracht|dédicace|epigraph|foreword|voorwoord|avant-propos|preface|préface|introduction|inleiding|author['’]s note|note|disclaimer|content warning|about the author|over de auteur|à propos)/i;
const HAS = {

  copyright: /©|\bcopyright\b/i,
  rights: /all rights reserved|alle rechten voorbehouden|tous droits réservés/i,
  website: /https?:\/\/|www\.|\b[\w-]+\.(?:app|com|org|net|shop|nl|fr|io)\b/i,
  email: /[\w.+-]+@[\w-]+\.[\w.]+/,
  isbn: /(?:97[89][\s-]?)(?:\d[\s-]?){9}\d/g,
  edition: /\b(?:first|second|third|revised|\d+(?:st|nd|rd|th))\s+(?:edition|printing)|\b(?:eerste|tweede|herziene)\s+druk|\b(?:première|deuxième|nouvelle)\s+édition/i,
  disclaimer: /disclaim|not (?:constitute|a substitute|intended)|no liability|medical|geen (?:medisch|aansprakelijk)|ne (?:constitue|remplace)/i,
  credits: /(?:cover|interior|book|omslag|couverture)\s*(?:design|art|illustration|ontwerp|formatting)|(?:edited|translated|designed|vertaald|traduit) (?:by|door|par)/i,
  dedication: /\bdedicat(?:ion|ed)\b|\bopgedragen\b|\bdédi(?:cace|é)/i,
  conclusion: /^(?:conclusion|epilogue|afterword|closing|conclusie|epiloog|nawoord|slot|épilogue|postface)/i,
  review: /\b(?:leave|write|post) (?:[\w,]+\s){1,4}review|\breview (?:it|this book)|laat een (?:recensie|beoordeling)|laissez (?:un|votre) (?:avis|commentaire)/i,
  also: /\balso by\b|\bother (?:books|titles) by\b|\bvan dezelfde (?:auteur|schrijver)\b|\bdu même auteur\b/i,
  thanks: /acknowledg|\bgratitude\b|\bthanks to\b|dankwoord|remerciements/i,
  about: /about the author|over de auteur|à propos de l['’]auteur/i,
  sources: /^(?:glossary|appendix|appendices|notes|notes and sources|bibliography|references|sources|begrippenlijst|bronnen|bibliografie|glossaire|annexe|bibliographie)/i,
};
const plain = (s: string) => s.normalize('NFKD').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const size = (c: Chapter) => c.content.reduce((n, p) => n + words(p), 0);

interface Parts { front: Chapter[]; main: Chapter[]; back: Chapter[]; frontText: string; backText: string; firstPages: string }
export function bookParts(chapters: Chapter[], title: string): Parts {
  const isFront = (c: Chapter) => FRONT.test(c.title.trim()) || plain(c.title) === plain(title);
  let first = chapters.findIndex((c, i) => i > 0 && !isFront(c) && size(c) > 400);
  if (first < 0) first = chapters.findIndex((c) => !isFront(c));
  if (first < 0) first = 0;
  const tail = Math.max(first + 1, chapters.length - Math.max(3, Math.ceil(chapters.length * 0.1)));
  const text = (cs: Chapter[]) => cs.map((c) => [c.title, ...c.content].join('\n')).join('\n');
  const front = chapters.slice(0, first), back = chapters.slice(tail);
  return { front, main: chapters.slice(first, tail), back, frontText: text(front), backText: text(back), firstPages: text(chapters.slice(0, 1)) };
}

// --- Prices and royalties --------------------------------------------------------------------------

const MARKETS = [
  { market: 'Amazon.com', currency: 'USD', fixed: 1, page: 0.012, largePage: 0.017, flat: 2.3, largeFlat: 2.84, sixty: 9.99, ebookMin70: 2.99, delivery: 0.15, factor: 1 },
  { market: 'Amazon.de, .fr, .nl, .es, .it', currency: 'EUR', fixed: 0.75, page: 0.012, largePage: 0.016, flat: 2.05, largeFlat: 2.48, sixty: 9.99, ebookMin70: 2.69, delivery: 0.12, factor: 1 },
  { market: 'Amazon.co.uk', currency: 'GBP', fixed: 0.85, page: 0.01, largePage: 0.012, flat: 1.93, largeFlat: 2.15, sixty: 7.99, ebookMin70: 1.77, delivery: 0.1, factor: 0.86 },
] as const;
const cents = (n: number) => Math.round(n * 100) / 100;
const upTo99 = (n: number) => Math.ceil(n + 0.01) - 0.01;

/** Black-ink paperback cost, minimum price, a suggested price and the royalty, per Amazon currency. */
export function priceTable(intake: SubmissionIntake, megabytes = 1): PriceRow[] {
  const trim = TRIM_SIZES.find((t) => t.id === intake.trimSize);
  const large = !!trim && (trim.width > 6.12 || trim.height > 9);
  const pages = intake.pageCount ?? 0;
  const blackInk = intake.wantsPrint && !!trim && pages >= 24 && pages <= 828 && intake.paper !== 'color' && intake.binding !== 'hardcover';
  return MARKETS.map((m) => {
    const ebook = intake.price > 0 ? (m.factor === 1 ? intake.price : cents(upTo99(intake.price * m.factor))) : 0;
    const seventy = ebook >= m.ebookMin70 && ebook <= 9.99;
    const row: PriceRow = { market: m.market, currency: m.currency, ebook, ebookRoyalty: cents(Math.max(0.35 * ebook, seventy ? 0.7 * (ebook - megabytes * m.delivery) : 0)) };
    if (!blackInk) return row;
    const cost = cents(pages <= 110 ? (large ? m.largeFlat : m.flat) : m.fixed + pages * (large ? m.largePage : m.page));
    const rate = (price: number) => (price >= m.sixty ? 0.6 : 0.5);
    const minimum = cost / 0.5 < m.sixty ? cost / 0.5 : Math.max(m.sixty, cost / 0.6);
    // A price that leaves the author about a fifth of the list price.
    const suggested = cents(Math.max(m.sixty, upTo99(cost / 0.4)));
    return { ...row, print: { cost, minimum: cents(Math.ceil(minimum * 100 - 1e-9) / 100), suggested, royalty: cents(rate(suggested) * suggested - cost) } };
  });
}

// --- Drafts ------------------------------------------------------------------------------------------

const bookLang = (language: string): ServerLang => (language === 'Dutch' ? 'nl' : language === 'French' ? 'fr' : 'en');
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** A sentence ends at punctuation followed by a space, not inside 9.99, booksatlas.app, Dr. or U.S. */
const sentences = (s: string) => (s.replace(/\s+/g, ' ').match(/\S.*?(?<!\b(?:Dr|Mr|Mrs|Ms|Prof|St|Jr|Sr|vs|No|U\.S|U\.K|e\.g|i\.e|dhr|mevr|bijv|M|Mme))[.!?]+["”’»)]*(?=\s|$)|\S.*$/g) ?? []).map((x) => x.trim()).filter(Boolean);

/** Words stores reject or ignore in keywords. */
const KEYWORD_BANNED = /\b(?:free|gratis|gratuit|best ?sell(?:er|ing)|on sale|kindle|amazon|e-?book|kdp|kindle unlimited)\b/i;
export function keywordProblems(keywords: string[], intake: Pick<SubmissionIntake, 'title' | 'author'>) {
  const own = [plain(intake.title), plain(intake.author)];
  return keywords.filter((k) => k.length > 50 || KEYWORD_BANNED.test(k) || own.includes(plain(k)));
}

/** The words that set this book apart: terms its chapter titles and description keep coming back to. */
function keywordIdeas(intake: SubmissionIntake, subjects: string[]) {
  const have = new Set((intake.keywords ?? []).map(plain));
  const ideas = subjects.flatMap((s) => {
    const parts = s.split(' > ').map((p) => p.replace(/\(.*?\)/g, '').trim()).filter((p) => !/^general$/i.test(p));
    return [parts.slice(-1)[0], parts.slice(-2).join(' ')].filter(Boolean) as string[];
  }).map((k) => k.replace(/[&,]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase());
  return [...new Set(ideas)].filter((k) => k.length <= 50 && k.length > 3 && !have.has(plain(k)) && !keywordProblems([k], intake).length);
}

/** The description as KDP takes it: bold opening line, paragraphs, a list when the author wrote one. Supported tags only. */
export function descriptionHtml(description: string) {
  const blocks = description.trim().split(/\n\s*\n|\n(?=[•\-*]\s)/).map((b) => b.trim()).filter(Boolean);
  const out: string[] = [];
  let list: string[] = [];
  const close = () => { if (list.length) { out.push(`<ul>${list.join('')}</ul>`); list = []; } };
  blocks.forEach((block, i) => {
    if (/^[•\-*]\s/.test(block)) { list.push(`<li>${html(block.replace(/^[•\-*]\s+/, ''))}</li>`); return; }
    close();
    if (i > 0) { out.push(`<p>${html(block).replace(/\n/g, '<br>')}</p>`); return; }
    const [hook, ...rest] = sentences(block);
    out.push(`<p><b>${html(hook ?? block)}</b></p>`);
    if (rest.length) out.push(`<p>${html(rest.join(' '))}</p>`);
  });
  close();
  return out.join('\n');
}

/** Back-cover text of 150 to 200 words from the author's own description; bullets from the author's list. */
export function backCoverText(intake: SubmissionIntake) {
  const source = (intake.backCoverBlurb?.trim() || intake.description.trim()).replace(/<[^>]+>/g, ' ');
  const lines = source.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^[•\-*]\s/.test(l)).map((l) => l.replace(/^[•\-*]\s+/, '')).slice(0, 5);
  const [headline = '', ...rest] = sentences(lines.filter((l) => !/^[•\-*]\s/.test(l)).join(' '));
  const blurb: string[] = [];
  for (const s of rest) { if (words([...blurb, s].join(' ')) > 200) break; blurb.push(s); }
  return { headline, blurb: blurb.join(' '), bullets, words: words([headline, ...blurb].join(' ')) };
}

// --- The audit ----------------------------------------------------------------------------------------

export interface ProductionOptions { subjects: string[]; copyright: string; otherBooks?: string[]; lang?: ServerLang }

export function bookProduction(intake: SubmissionIntake, report: PrepReport | null, chapters: Chapter[], options: ProductionOptions): BookProduction {
  const t: Translate = translator(options.lang ?? 'en');
  const { front, main, back, frontText, backText, firstPages } = bookParts(chapters, intake.title);
  const all = chapters.flatMap((c) => c.content);
  const item = (label: string, status: Check, detail: string): ChecklistItem => ({ label, status, detail });
  const yes = (found: boolean, missing: Check = 'review'): Check => (found ? 'ok' : missing);
  const found = t('Found.');
  const fullTitle = [intake.title, intake.subtitle].filter(Boolean).join(': ');

  const spec: PrintCoverSpec | null = intake.wantsPrint && intake.trimSize && intake.paper && intake.pageCount
    ? printCoverSpec(intake.trimSize, intake.paper, intake.pageCount, intake.binding) : null;
  const trim = TRIM_SIZES.find((x) => x.id === intake.trimSize);
  const noPrint = (label: string) => item(label, 'n/a', t('Print edition not requested.'));
  const needSize = (label: string) => item(label, 'fix', t('Needs trim, paper and page count.'));
  const cover = report?.cover ?? null;

  // 1. Front cover
  const titleInBook = plain(frontText || firstPages).includes(plain(intake.title));
  const subtitleInBook = !intake.subtitle || plain(frontText || firstPages).includes(plain(intake.subtitle));
  const authorInBook = plain(frontText || firstPages).includes(plain(intake.author));
  const ratio = cover ? cover.height / cover.width : 0;
  const dpi = cover && trim ? Math.round(Math.min(cover.width / (trim.width + 0.125), cover.height / (trim.height + 0.25))) : 0;
  const frontCover = [
    item(t('Title and subtitle the same everywhere'), titleInBook && subtitleInBook ? 'manual' : 'fix', titleInBook && subtitleInBook
      ? t('“{title}” is the same in the book and in the store details. Compare it with the cover by eye, letter for letter.', { title: fullTitle })
      : t('The title pages do not contain “{title}” exactly as in the store details. Amazon and Lulu reject a mismatch.', { title: fullTitle })),
    item(t('Author name the same everywhere'), authorInBook ? 'manual' : 'fix', authorInBook ? t('“{author}” is in the book. Compare it with the cover.', { author: intake.author }) : t('“{author}” is not on the title or copyright page.', { author: intake.author })),
    item(t('eBook cover: 1600 × 2560 pixels, 1.6 to 1'), !cover ? 'fix' : cover.width < 1600 || cover.height < 2560 ? 'review' : ratio < 1.5 || ratio > 1.7 ? 'review' : 'ok',
      cover ? t('{width} × {height}, {ratio} to 1.', { width: cover.width, height: cover.height, ratio: ratio.toFixed(2) }) : t('No cover found.')),
    !intake.wantsPrint ? noPrint(t('Print cover at 300 DPI')) : !trim || !cover ? needSize(t('Print cover at 300 DPI')) : item(t('Print cover at 300 DPI'), dpi >= 300 ? 'ok' : 'fix',
      dpi >= 300 ? t('The front image gives {dpi} DPI at this trim size.', { dpi }) : t('The front image gives only {dpi} DPI at this trim size; make it at least {width} × {height} pixels.', { dpi, width: Math.ceil((trim.width + 0.125) * 300), height: Math.ceil((trim.height + 0.25) * 300) })),
    !intake.wantsPrint ? noPrint(t('Full wrap: back, spine and front with bleed')) : !spec ? needSize(t('Full wrap: back, spine and front with bleed')) : item(t('Full wrap: back, spine and front with bleed'), 'manual',
      t('One PDF of {width} × {height} in ({widthPx} × {heightPx} pixels at 300 DPI), with 0.125 in bleed on every outer edge, in CMYK.', { width: spec.widthIn, height: spec.heightIn, widthPx: spec.widthPx, heightPx: spec.heightPx })),
    !intake.wantsPrint ? noPrint(t('Spine')) : !spec ? needSize(t('Spine')) : item(t('Spine'), 'ok', spec.spineTextAllowed
      ? t('{spine} in for {pages} pages; text allowed, 0.0625 in clear of each edge. It changes with every change in page count.', { spine: spec.spineIn, pages: intake.pageCount ?? 0 })
      : t('{spine} in for {pages} pages; too thin for text (from 80 pages).', { spine: spec.spineIn, pages: intake.pageCount ?? 0 })),
  ];

  // 2. Front matter
  const own = normaliseIsbn(intake.ebookIsbn ?? ''), ownPrint = normaliseIsbn(intake.printIsbn ?? '');
  const isbns = [...new Set((frontText.match(HAS.isbn) ?? []).map(normaliseIsbn))];
  const badIsbn = isbns.filter((i) => !isValidIsbn(i));
  const titlePage = (front[0]?.content ?? chapters[0]?.content ?? []).slice(0, 6).concat(front[0]?.title ?? '').some((p) => plain(p).startsWith(plain(intake.title)) && words(p) <= words(fullTitle) + 4);
  const order = front.map((c) => (/^(?:foreword|voorwoord|préface)/i.test(c.title) ? 1 : /^(?:preface|avant-propos)/i.test(c.title) ? 2 : /^(?:introduction|inleiding)/i.test(c.title) ? 3 : 0)).filter(Boolean);
  const inOrder = order.every((n, i) => !i || n >= order[i - 1]!);
  const aboutInFront = front.some((c) => HAS.about.test(c.title));
  const gluedDedication = front.some((c) => !/dedicat|opdracht|dédicace/i.test(c.title) && c.content.some((p) => /^(?:dedication|opdracht|dédicace)\b/i.test(p)));
  const frontMatter = [
    item(t('Title page'), yes(titlePage, 'fix'), titlePage ? found : t('No page with the full title and author at the start; use the draft.')),
    item(t('Copyright notice'), yes(HAS.copyright.test(frontText) && HAS.rights.test(frontText), 'fix'), HAS.copyright.test(frontText) && HAS.rights.test(frontText) ? found : t('Needs © year, holder and “All rights reserved”; use the draft.')),
    item(t('Publisher, website and email'), yes(HAS.website.test(frontText) && HAS.email.test(frontText)), HAS.website.test(frontText) && HAS.email.test(frontText) ? t('Found. Open the website and send a test email; a dead address is printed in every copy.') : t('Add the publisher’s place, website and email to the copyright page.')),
    item(t('A separate ISBN for each format'), badIsbn.length ? 'fix' : isbns.length === 1 && intake.wantsPrint ? 'fix' : isbns.length ? 'review' : 'review',
      badIsbn.length ? t('Not a valid ISBN: {isbn}.', { isbn: badIsbn.join(', ') })
        : isbns.length === 1 && intake.wantsPrint ? t('Only {isbn} is in the book. The eBook, paperback and hardcover each need their own; print only the one of that edition, named by format.', { isbn: isbns[0]! })
          : isbns.length ? (own || ownPrint) && !isbns.some((i) => i === own || i === ownPrint) ? t('The book shows {isbn}, which is not in the store details.', { isbn: isbns.join(', ') }) : t('The book shows {isbn}. Check that each is named by format (eBook, paperback, hardcover).', { isbn: isbns.join(', ') })
            : t('No ISBN in the book. Optional for a KDP eBook, needed for print.')),
    item(t('Edition line'), yes(HAS.edition.test(frontText)), HAS.edition.test(frontText) ? found : t('Add, for example, “First edition, {year}”.', { year: intake.copyrightYear })),
    item(t('Disclaimer'), yes(HAS.disclaimer.test(frontText)), HAS.disclaimer.test(frontText) ? found : t('Books on health, money, law or belief need one; use the draft.')),
    item(t('Credits'), yes(HAS.credits.test(frontText)), HAS.credits.test(frontText) ? found : t('Name who made the cover, the interior, the editing and the translation.')),
    item(t('Dedication (optional)'), gluedDedication ? 'review' : HAS.dedication.test(frontText) ? 'ok' : 'n/a', gluedDedication ? t('The dedication sits inside another section; give it its own page.') : HAS.dedication.test(frontText) ? found : t('None.')),
    item(t('Table of contents'), report ? yes(!report.findings.some((f) => f.rule === 'toc' && f.severity === 'error'), 'fix') : 'fix', t('eBook: linked, built from the chapters. Print: refresh the page numbers after the last layout change.')),
    item(t('Foreword, preface and introduction in order'), order.length < 2 ? 'n/a' : inOrder ? 'ok' : 'review', inOrder ? t('Foreword, then preface, then introduction.') : t('Usual order: foreword, preface, introduction.')),
  ];

  // 3. Main body
  const left = (rules: string[]) => (report?.findings ?? []).filter((f) => rules.includes(f.rule));
  const fixed = (rules: string[]) => (report?.rounds ?? []).flatMap((r) => r.changes).filter((c) => rules.includes(c.rule)).length;
  const textItem = (label: string, rules: string[]): ChecklistItem => {
    if (!report) return item(label, 'fix', t('The EPUB has not been prepared and checked yet.'));
    const open = left(rules).length, done = fixed(rules);
    return item(label, open ? 'review' : 'ok', [done ? t('{n} kinds of slips corrected automatically.', { n: done }) : '', open ? t('{n} points to look at in the preparation report.', { n: open }) : t('Nothing left to correct.')].filter(Boolean).join(' '));
  };
  const noHeadings = main.filter((c) => size(c) > 3000 && !(c.headings ?? []).length);
  const numerals = main.filter((c) => /^(?:chapter|hoofdstuk|chapitre)\s+[\divxlc]+/i.test(c.title)).length;
  const caps = main.filter((c) => c.title.length > 6 && c.title === c.title.toUpperCase()).length;
  const mixedTitles = (numerals > 0 && numerals < main.length * 0.8 && numerals > main.length * 0.2) || (caps > 0 && caps < main.length && caps > main.length * 0.1);
  const pageNumbers = all.filter((p) => /^(?:page|pagina)?\s*\d{1,4}$/i.test(p.trim())).length;
  const longest = main.reduce((m, c) => Math.max(m, size(c)), 0);
  const body = [
    textItem(t('Broken sentences, steps and hyphens'), ['split-paragraphs', 'glued-steps', 'step-numbering', 'broken-hyphens', 'glued-words', 'unfinished-sentences']),
    textItem(t('Repeated paragraphs and sentences'), ['repeated-paragraphs', 'repeated-sentences']),
    textItem(t('Leftover notes, chat lines and formatting marks'), ['editor-notes', 'chat-leftovers', 'markdown-leftovers', 'outside-references', 'orphan-credits']),
    textItem(t('Quotation marks, dashes and ellipses'), ['typography']),
    textItem(t('Headings on their own line'), ['glued-headings']),
    textItem(t('Bible references and web addresses'), ['verse-references', 'broken-links']),
    item(t('Same chapter style throughout'), mixedTitles ? 'review' : 'ok', mixedTitles ? t('Chapter titles are styled in different ways (capitals, or numbered and not numbered). Choose one.') : t('Chapter titles follow one style.')),
    item(t('Heading levels'), noHeadings.length ? 'review' : 'ok', noHeadings.length ? t('{n} long chapters have no headings, for example “{title}”.', { n: noHeadings.length, title: noHeadings[0]!.title }) : t('Long chapters are divided by headings.')),
    item(t('No page numbers inside the text'), pageNumbers > 2 ? 'fix' : 'ok', pageNumbers > 2 ? t('{n} loose page numbers are left from a PDF.', { n: pageNumbers }) : t('None found.')),
    item(t('Facts, quotations and named people'), 'manual', t('Check every date, figure and quotation at the source. Say who claims what, and mark your own opinion as yours. Remove what cannot be sourced.')),
    ...(intake.wantsPrint ? [
      item(t('Print layout'), 'manual', t('Chapters start on a right-hand page; no single lines at the top or bottom of a page; no running header on blank, front-matter or chapter-opening pages.')),
      spec ? item(t('Margins and gutter'), 'manual', t('Inside margin at least {gutter} in for {pages} pages, outside at least 0.5 in.', { gutter: spec.gutterIn, pages: intake.pageCount ?? 0 })) : needSize(t('Margins and gutter')),
      item(t('Type'), 'manual', t('A readable font at 10 to 11.5 points, line spacing 1.25 to 1.4, every font embedded, images at 300 DPI.')),
    ] : [noPrint(t('Print layout'))]),
  ];

  // 4. Back matter
  const others = (options.otherBooks ?? []).filter((b) => plain(b) !== plain(intake.title));
  const sources = chapters.some((c) => HAS.sources.test(c.title) || (c.headings ?? []).some((h) => HAS.sources.test(c.content[h] ?? '')));
  const hasEnd = back.some((c) => HAS.conclusion.test(c.title)), hasAbout = back.some((c) => HAS.about.test(c.title));
  const backMatter = [
    item(t('Conclusion, epilogue or afterword'), yes(hasEnd), hasEnd ? found : t('The book ends without one.')),
    item(t('Invitation to review and stay in touch'), yes(HAS.review.test(backText)), HAS.review.test(backText) ? found : t('Missing; use the draft on the page after the last chapter. In print, add a QR code to the same address.')),
    item(t('Also by this author'), HAS.also.test(backText) ? 'ok' : others.length ? 'review' : 'n/a', HAS.also.test(backText) ? found : others.length ? t('Missing; the draft lists {n} of your other books.', { n: others.length }) : t('No other books known.')),
    item(t('Acknowledgements'), HAS.thanks.test(backText) ? 'ok' : HAS.thanks.test(frontText) ? 'review' : 'n/a', HAS.thanks.test(backText) ? found : HAS.thanks.test(frontText) ? t('They are in the front matter; give them their own page at the back.') : t('None (optional).')),
    item(t('About the author'), hasAbout ? 'ok' : 'review', hasAbout ? found : aboutInFront ? t('It opens the book; readers expect it at the back, and the store sample should start with the book itself.') : t('Missing; add a short biography, a photo and your website.')),
    item(t('Glossary, notes and sources'), sources ? 'ok' : 'review', sources ? found : t('Add them if the book uses its own terms, quotations or facts.')),
  ];

  // 5. Back cover
  const bc = backCoverText(intake);
  const box = spec?.barcode;
  const backCover = [
    item(t('Headline and sales text of 150 to 200 words'), bc.words >= 100 && bc.words <= 200 ? 'ok' : 'review', t('{n} words in the draft. Sell the change the reader will feel, not the summary.', { n: bc.words })),
    item(t('Bullet points or endorsements (optional)'), bc.bullets.length ? 'ok' : 'n/a', bc.bullets.length ? t('{n} bullet points.', { n: bc.bullets.length }) : t('Use only quotes you have permission for, with the name.')),
    item(t('Short biography'), intake.authorBio?.trim() ? 'ok' : 'review', intake.authorBio?.trim() ? t('From the book details.') : t('Add two to four sentences in the book details.')),
    item(t('Every word on the cover'), 'manual', t('Zoom in and read front, spine and back aloud. Image tools garble words, names, web addresses and ISBNs, and leave their own small mark in a corner. Set the text in a design program instead.')),
    intake.wantsPrint ? item(t('Same ISBN in the book, the barcode and the store'), 'manual', t('Leave the box empty and let KDP or Lulu print the barcode, or check all 13 digits. A free Lulu ISBN cannot be used on KDP, nor the other way round.')) : noPrint(t('Same ISBN in the book, the barcode and the store')),
    item(t('Publisher logo and website'), 'manual', t('Place them lower left, clear of the barcode.')),
    !intake.wantsPrint ? noPrint(t('Barcode zone')) : !box ? needSize(t('Barcode zone')) : item(t('Barcode zone'), 'manual',
      t('Leave a white box of {width} × {height} in, {x} in from the left edge of the wrap and {y} in from the bottom.', { width: box.width, height: box.height, x: box.x, y: box.y })),
  ];

  // 6. Files and metadata
  const keywords = intake.keywords ?? [], badKeywords = keywordProblems(keywords, intake);
  const ideas = keywordIdeas(intake, options.subjects);
  const descHtml = descriptionHtml(intake.description);
  const errors = report?.summary.errors ?? 1;
  const megabytes = report ? Math.max(0.1, report.bytes.after / 1024 / 1024) : 1;
  const pricing = priceTable(intake, megabytes);
  const distribution = [
    intake.wantsPrint ? item(t('Print PDF'), 'manual', t('Final page count, fonts embedded, flattened; PDF/X-1a if your program offers it.')) : noPrint(t('Print PDF')),
    item(t('EPUB passes EPUBCheck'), errors ? 'fix' : 'ok', errors ? t('{n} error(s) in the preparation report.', { n: errors }) : t('No errors in the preparation report.')),
    item(t('Description in HTML for Amazon'), descHtml.length > 4000 ? 'fix' : 'ok', t('{n} of 4,000 characters, tags included. Uses only the tags KDP accepts.', { n: descHtml.length })),
    item(t('7 search phrases of up to 50 characters'), badKeywords.length ? 'fix' : keywords.length >= 7 ? 'ok' : 'review', badKeywords.length
      ? t('Replace {examples}: no title, author, store names or words such as “free” and “bestseller”.', { examples: badKeywords.map((k) => `“${k}”`).join(', ') })
      : keywords.length >= 7 ? keywords.join(', ') : t('{n} of 7. The draft suggests phrases to fill the rest.', { n: keywords.length })),
    item(t('2 or 3 exact categories'), options.subjects.length >= 2 ? 'ok' : 'review', options.subjects.join('; ')),
    item(t('Prices and royalties'), pricing.some((p) => p.print) || !intake.wantsPrint ? 'ok' : 'review', t('See the price table. Amounts are before VAT and tax; Amazon’s calculator has the last word.')),
    item(t('Age range'), 'n/a', t('Only for children’s and young adult books.')),
  ];
  const googlePlay = [
    item(t('EPUB with the front cover inside'), errors || !cover ? 'fix' : 'ok', t('Download “Prepared EPUB”.')),
    item(t('Cover from 640 to 7,200 pixels'), !cover ? 'fix' : Math.min(cover.width, cover.height) >= 640 && Math.max(cover.width, cover.height) <= 7200 ? 'ok' : 'fix', cover ? `${cover.width} × ${cover.height}.` : t('No cover found.')),
    item(t('File name'), 'manual', intake.ebookIsbn ? t('Name the files {isbn}.epub and {isbn}.jpg.', { isbn: normaliseIsbn(intake.ebookIsbn) }) : t('Without an eBook ISBN, Google gives the book its own number; use that as the file name.')),
    item(t('Price in each currency'), 'manual', t('Google may lower its price to match other stores, and Amazon may follow. Keep the price the same everywhere.')),
  ];
  const booksAtlas = [
    item(t('Ready to sell on BooksAtlas'), errors ? 'fix' : 'ok', errors ? t('{n} error(s) in the preparation report.', { n: errors }) : t('You keep 81% of the price without VAT.')),
    item(t('KDP Select'), 'manual', t('Do not enrol the eBook in KDP Select (Kindle Unlimited): it forbids selling it here, on Google Play or anywhere else.')),
  ];

  // Drafts, in the language of the book.
  const drafts = ((): ProductionDraft[] => {
    const name = t;
    return ((t: Translate) => {
      const out: ProductionDraft[] = [];
      const add = (id: string, title: string, text: string) => { if (text.trim()) out.push({ id, title, text: text.trim() }); };
      const holder = intake.copyrightHolder.trim() || intake.author.trim();
      if (!titlePage) add('title-page', name('Title page'), [intake.title, intake.subtitle, '', intake.author, '', '', holder].filter((x) => x !== undefined).join('\n'));
      add('copyright', name('Copyright page'), [options.copyright, ...(HAS.edition.test(options.copyright) ? [] : ['', t('First edition, {year}', { year: intake.copyrightYear })])].join('\n'));
      if (!HAS.review.test(backText)) add('invitation', name('Page after the last chapter'), [t('Thank you for reading'), '', t('If this book gave you something, please leave a short, honest review where you bought it. It is how other readers find it.'), '', t('Read, listen and find more books by {author} at https://booksatlas.app', { author: intake.author })].join('\n'));
      if (!HAS.also.test(backText) && others.length) add('also-by', name('Also by this author'), [t('Also by {author}', { author: intake.author }), '', ...others].join('\n'));
      if (!hasAbout && intake.authorBio?.trim()) add('about', name('About the author'), [t('About the author'), '', intake.authorBio.trim()].join('\n'));
      add('back-cover', name('Back cover'), [bc.headline, '', bc.blurb, ...(bc.bullets.length ? ['', t('Inside you will discover:'), ...bc.bullets.map((b) => `• ${b}`)] : []), ...(intake.authorBio?.trim() ? ['', intake.authorBio.trim()] : []), '', 'https://booksatlas.app'].join('\n'));
      add('description-html', name('Amazon description in HTML'), descHtml);
      add('keywords', name('7 search phrases'), [...keywords.filter((k) => !badKeywords.includes(k)), ...ideas].slice(0, 7).join('\n'));
      return out;
    })(translator(bookLang(intake.language)));
  })();

  const sections: ProductionSection[] = [
    { id: 'frontCover', title: t('1. Front cover'), items: frontCover },
    { id: 'frontMatter', title: t('2. Front matter'), items: frontMatter },
    { id: 'body', title: t('3. Main body'), items: body },
    { id: 'backMatter', title: t('4. Back matter'), items: backMatter },
    { id: 'backCover', title: t('5. Back cover'), items: backCover },
    { id: 'distribution', title: t('6. Files and metadata'), items: distribution },
  ];
  const counted = sections.flatMap((s) => s.items).filter((i) => i.status !== 'n/a');
  return { sections, googlePlay, booksAtlas, drafts, pricing, done: counted.filter((i) => i.status === 'ok').length, total: counted.length };
}

/** The production part of the downloadable package. */
export function productionMarkdown(p: BookProduction, t: Translate, mark: (c: Check) => string) {
  const list = (items: ChecklistItem[]) => items.map((i) => `- [${i.status === 'ok' ? 'x' : ' '}] **${i.label}** — ${mark(i.status)}. ${i.detail}`).join('\n');
  const money = (n: number, currency: string) => `${n.toFixed(2)} ${currency}`;
  return [
    `# ${t('Front Cover to Back Cover')}`, '', t('{done} of {total} points are in order.', { done: p.done, total: p.total }), '',
    ...p.sections.flatMap((s) => [`## ${s.title}`, '', list(s.items), '']),
    `## ${t('Google Play Books')}`, '', list(p.googlePlay), '', '## BooksAtlas', '', list(p.booksAtlas), '',
    `# ${t('Prices and Royalties')}`, '',
    `| ${[t('Store'), t('eBook'), t('You earn'), t('Print cost'), t('Lowest print price'), t('Suggested print price'), t('You earn')].join(' | ')} |`, '|---|---|---|---|---|---|---|',
    ...p.pricing.map((r) => `| ${r.market} | ${money(r.ebook, r.currency)} | ${money(r.ebookRoyalty, r.currency)} | ${r.print ? [r.print.cost, r.print.minimum, r.print.suggested, r.print.royalty].map((n) => money(n, r.currency)).join(' | ') : '— | — | — | —'} |`), '',
    `# ${t('Drafts for What Is Missing')}`, '', ...p.drafts.flatMap((d) => [`## ${d.title}`, '', d.id === 'description-html' ? `\`\`\`html\n${d.text}\n\`\`\`` : d.text.replace(/\n(?!\n)/g, '  \n'), '']),
  ].join('\n');
}
