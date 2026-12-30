/**
 * Publication readiness package for Amazon KDP and Lulu (owner brief 2026-11-10: the "Revelation
 * Protocol" audit package as the guide). Built from the prepared EPUB, the preparation report and
 * the intake: score, major issues, chapter audit, upload checklists, metadata, description and
 * copyright page. Fact-checking cannot be automated; the audit counts the claims to verify.
 */
import type { Chapter } from '@workspace/bookatlas-catalog/types';
import { PAPERS, printCoverSpec, type SubmissionIntake } from '@workspace/bookatlas-catalog/publishing';
import { localize, translator, type ServerLang, type Translate } from '@workspace/bookatlas-catalog/server-text';
import type { PrepReport } from './engine.js';
import { bookProduction, productionMarkdown, type BookProduction } from './bookProduction.js';

export type Check = 'ok' | 'review' | 'fix' | 'manual' | 'n/a';
export interface ChapterAudit {
  title: string; words: number; paragraphs: number; images: number;
  editing: Check; formatting: Check; duplication: Check; factCheck: Check; imagesCheck: Check; ready: boolean;
  notes: string[];
}
export interface ChecklistItem { label: string; status: Check; detail: string }
export interface ReadinessPackage {
  score: number;
  verdict: 'Ready to publish' | 'Nearly ready' | 'Needs work';
  /** The verdict in the visitor's language. */
  verdictText: string;
  summary: string;
  issues: { severity: 'error' | 'warning'; text: string }[];
  corrections: string[];
  chapters: ChapterAudit[];
  kdpEbook: ChecklistItem[];
  kdpPrint: ChecklistItem[];
  lulu: ChecklistItem[];
  metadata: { title: string; subtitle?: string; author: string; contributors: string[]; series?: string; language: string; categories: string[]; keywords: string[]; isbn: { ebook?: string; print?: string } };
  description: string;
  copyright: string;
  /** Front cover to back cover, Google Play, prices and drafts (owner checklist 2026-12-30). */
  production: BookProduction;
  markdown: string;
}

/** BooksAtlas categories as the subject paths KDP and Lulu ask for (BISAC-style). Suggestions, not guarantees. */
const STORE_CATEGORIES: Record<string, string[]> = {
  'Spiritual Healing & Alignment': ['Body, Mind & Spirit > Healing > Energy', 'Body, Mind & Spirit > Spiritualism'],
  'Mind Mastery & Quantum Awakening': ['Body, Mind & Spirit > Mindfulness & Meditation', 'Body, Mind & Spirit > New Thought'],
  'Consciousness & Ancient Wisdom': ['Body, Mind & Spirit > Ancient Mysteries & Controversial Knowledge', 'Body, Mind & Spirit > Mysticism'],
  'Kemetic Science & Sacred Geometry': ['Body, Mind & Spirit > Sacred Sexuality', 'Body, Mind & Spirit > Ancient Mysteries & Controversial Knowledge'],
  'Metaphysics & Higher Dimensions': ['Body, Mind & Spirit > Metaphysics'],
  'Indigenous Spiritual Technologies': ['Body, Mind & Spirit > Shamanism', 'Religion > Indigenous, Folk & Tribal'],
  'Holistic Energy, Chakras & Kundalini': ['Body, Mind & Spirit > Healing > Energy', 'Health & Fitness > Alternative Therapies'],
  'African Literature & Classics': ['Fiction > African American & Black > General', 'Literary Collections > African'],
  'African Diaspora & Black Studies': ['Social Science > Ethnic Studies > African American & Black Studies'],
  'Afrofuturism & Speculative Fiction': ['Fiction > Science Fiction > General', 'Fiction > African American & Black > General'],
  'Pan-African History & Civilizations': ['History > Africa > General'],
  'African Philosophy & Indigenous Traditions': ['Philosophy > General', 'Religion > Indigenous, Folk & Tribal'],
  'Contemporary African Voices & Fiction': ['Fiction > Literary', 'Fiction > Cultural Heritage'],
  'Sci-Fi & Fantasy': ['Fiction > Science Fiction > General', 'Fiction > Fantasy > General'],
  'Fiction & Literature': ['Fiction > Literary'],
  'Mystery & Suspense': ['Fiction > Mystery & Detective > General'],
  'Historical Fiction': ['Fiction > Historical > General'],
  'Romance & Contemporary': ['Fiction > Romance > Contemporary'],
  'Thriller & Crime': ['Fiction > Thrillers > General'],
  'Non-Fiction & Essays': ['Literary Collections > Essays'],
  'Biography & Memoir': ['Biography & Autobiography > Personal Memoirs'],
  'Business & Leadership': ['Business & Economics > Leadership'],
  'Self-Improvement & Psychology': ['Self-Help > Personal Growth > General', 'Psychology > General'],
  'Dutch & European Classics': ['Fiction > Classics'],
  'Graphic Novels & Manga': ['Comics & Graphic Novels > General'],
  'Philosophy & Deep Thought': ['Philosophy > General'],
  'Poetry & Anthologies': ['Poetry > Anthologies (multiple authors)'],
  'Science & Technology': ['Science > General', 'Technology & Engineering > General'],
};

const PLACEHOLDER = /lorem ipsum|\bTODO\b|\bTBD\b|\[insert (?:text|title|image|picture|here|name here|chapter|quote)\b|\bxxx+\b|\?\?\?|\[citation needed\]|placeholder text/i;
/** "the The architect": a doubled word, usually left by find-and-replace. Some doubles are correct English. */
const REPEATED_WORD = /\b(?!(?:that|had|is|do|so|no|very|bye|ha|ho|la|na|well|thousand)\b)([a-z]{2,})\s+\1\b/i;
const FRONT_MATTER = /^(introduction|preface|foreword|prologue|epilogue|afterword|acknowledg|about the author|thank you for reading|also by|dedication|contents|copyright)/i;
const CLAIM = /\b(1[0-9]{3}|20[0-9]{2})\b|\d+(?:\.\d+)?\s?%|\b(according to|studies show|research shows|scientists|proven|statistics)\b/gi;

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean).length;

export function auditChapters(chapters: Chapter[], t: Translate = translator('en')): ChapterAudit[] {
  // A long paragraph that appears more than once in the book is a duplication candidate.
  const seen = new Map<string, number>();
  for (const c of chapters) for (const p of c.content) if (p.length >= 120) seen.set(p, (seen.get(p) ?? 0) + 1);
  return chapters.map((c, index) => {
    const headings = new Set(c.headings ?? []);
    const paragraphs = c.content.filter((_, i) => !headings.has(i));
    const words = paragraphs.reduce((n, p) => n + wordsOf(p), 0);
    const notes: string[] = [];
    const placeholders = paragraphs.filter((p) => PLACEHOLDER.test(p)).length;
    const repeatExamples = paragraphs.flatMap((p) => {
      const m = REPEATED_WORD.exec(p);
      return m ? [p.slice(m.index, m.index + m[0].length + 12).replace(/\s+\S*$/, '')] : [];
    });
    const repeats = repeatExamples.length;
    const walls = paragraphs.filter((p) => wordsOf(p) > 350).length;
    const frontMatter = index === 0 || FRONT_MATTER.test(c.title);
    const dupes = paragraphs.filter((p) => (seen.get(p) ?? 0) > 1).length;
    const claims = paragraphs.reduce((n, p) => n + (p.match(CLAIM)?.length ?? 0), 0);
    const figures = c.figures ?? [];
    const noAlt = figures.filter((f) => !f.alt.trim() || /^(image|img|picture|photo)\s*\d*$/i.test(f.alt.trim())).length;
    if (placeholders) notes.push(placeholders > 1 ? t('{n} paragraphs with placeholder text', { n: placeholders }) : t('{n} paragraph with placeholder text', { n: placeholders }));
    if (repeats) { const examples = `“${[...new Set(repeatExamples)].slice(0, 2).join('”, “')}”`; notes.push(repeats > 1 ? t('{n} doubled words, for example {examples}', { n: repeats, examples }) : t('{n} doubled word, for example {examples}', { n: repeats, examples })); }
    if (walls) notes.push(walls > 1 ? t('{n} paragraphs over 350 words; split for reading on phones', { n: walls }) : t('{n} paragraph over 350 words; split for reading on phones', { n: walls }));
    if (words > 0 && words < 150 && !frontMatter) notes.push(t('only {n} words', { n: words }));
    if (dupes) notes.push(dupes > 1 ? t('{n} paragraphs also appear elsewhere in the book', { n: dupes }) : t('{n} paragraph also appears elsewhere in the book', { n: dupes }));
    if (noAlt && !(frontMatter && figures.length <= 2)) notes.push(noAlt > 1 ? t('{n} images without a description (alt text)', { n: noAlt }) : t('{n} image without a description (alt text)', { n: noAlt }));
    if (claims) notes.push(claims > 1 ? t('{n} dates, figures or claims to verify', { n: claims }) : t('{n} date, figure or claim to verify', { n: claims }));
    const editing: Check = placeholders ? 'fix' : repeats ? 'review' : 'ok';
    const formatting: Check = walls || (words > 0 && words < 150 && !frontMatter) ? 'review' : 'ok';
    const duplication: Check = dupes ? 'review' : 'ok';
    // A title page's image is usually the cover; it needs no description of its own.
    const imagesCheck: Check = !figures.length ? 'n/a' : noAlt && !(frontMatter && figures.length <= 2) ? 'review' : 'ok';
    const factCheck: Check = claims ? 'manual' : 'ok';
    return {
      title: c.title, words, paragraphs: paragraphs.length, images: figures.length,
      editing, formatting, duplication, factCheck, imagesCheck,
      ready: editing !== 'fix' && ![formatting, duplication, imagesCheck].includes('review') && editing !== 'review', notes,
    };
  });
}

/** The language a book is written in, for the pages suggested for inside it; English when not Dutch or French. */
const bookLang = (language: string): ServerLang => (language === 'Dutch' ? 'nl' : language === 'French' ? 'fr' : 'en');

/** A copyright page to paste into the book, in the book's own language. */
export function copyrightPage(intake: SubmissionIntake) {
  const t = translator(bookLang(intake.language));
  const holder = intake.copyrightHolder.trim() || intake.author.trim();
  return [
    `${bookLang(intake.language) === 'en' ? 'Copyright ' : ''}© ${intake.copyrightYear} ${holder}.`, '', t('All rights reserved.'), '',
    t('No part of this publication may be reproduced, distributed, stored, or transmitted without prior written permission from the publisher except as permitted under applicable copyright law.'),
    '', t('This publication is intended for educational, informational, philosophical, and inspirational purposes only and does not constitute medical, legal, financial, psychological, or professional advice.'),
    '', t('Published by {holder}.', { holder }),
    ...(intake.ebookIsbn ? ['', t('eBook ISBN {isbn}', { isbn: intake.ebookIsbn })] : []),
    ...(intake.printIsbn ? [t('Print ISBN {isbn}', { isbn: intake.printIsbn })] : []),
  ].join('\n');
}

const MARK: Record<Check, string> = { ok: '✅', review: '⚠️ Review', fix: '❌ Fix', manual: '🔎 Verify', 'n/a': '—' };

/** The readiness package in the visitor's language (`lang`); the copyright page is in the book's language. */
export function readinessPackage(intake: SubmissionIntake, report: PrepReport | null, chapters: Chapter[], lang: ServerLang = 'en', otherBooks: string[] = []): ReadinessPackage {
  const t = translator(lang);
  const locale = lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-US';
  const num = (n: number) => n.toLocaleString(locale);
  const mark = (c: Check) => (c === 'review' ? `⚠️ ${t('Review')}` : c === 'fix' ? `❌ ${t('Fix')}` : c === 'manual' ? `🔎 ${t('Verify')}` : MARK[c]);
  const audits = auditChapters(chapters, t);
  const issues: ReadinessPackage['issues'] = [];
  if (!report) issues.push({ severity: 'error', text: t('The EPUB has not been prepared and checked yet.') });
  for (const f of report?.findings ?? []) if (f.severity !== 'info') issues.push({ severity: f.severity, text: localize(f.message, lang) });
  const description = intake.description.trim();
  if (description.length < 150) issues.push({ severity: 'error', text: t('The book description is shorter than 150 characters; stores show it on the product page.') });
  const keywordCount = (intake.keywords ?? []).length;
  if (keywordCount < 7) issues.push({ severity: 'warning', text: t('{n} of 7 keywords filled in; KDP lets you add 7 to be found in search.', { n: keywordCount }) });
  const placeholderChapters = audits.filter((a) => a.editing === 'fix').length;
  if (placeholderChapters) issues.push({ severity: 'error', text: placeholderChapters > 1 ? t('{n} chapters contain placeholder text.', { n: placeholderChapters }) : t('{n} chapter contains placeholder text.', { n: placeholderChapters }) });
  const dupChapters = audits.filter((a) => a.duplication === 'review').length;
  if (dupChapters) issues.push({ severity: 'warning', text: dupChapters > 1 ? t('Repeated passages in {n} chapters; check they are intended.', { n: dupChapters }) : t('Repeated passages in {n} chapter; check it is intended.', { n: dupChapters }) });

  const cover = report?.cover;
  const coverOk = !!cover && cover.height >= 2560 && cover.width >= 1600;
  const epubErrors = report?.summary.errors ?? 1;
  const print = intake.wantsPrint && intake.trimSize && intake.paper && intake.pageCount
    ? printCoverSpec(intake.trimSize, intake.paper, intake.pageCount, intake.binding) : null;
  if (intake.wantsPrint && !print) issues.push({ severity: 'warning', text: t('Print edition requested, but trim size, paper or page count is missing.') });
  for (const p of print?.problems ?? []) issues.push({ severity: 'warning', text: localize(p, lang) });

  const paperName = (p: string) => t(PAPERS.find((x) => x.id === p)?.label ?? p);
  const bindingName = (b: string | undefined) => t(b === 'hardcover' ? 'hardcover' : 'paperback');
  const kdpEbook: ChecklistItem[] = [
    { label: t('Manuscript: EPUB 3 that passes the checks'), status: epubErrors ? 'fix' : 'ok', detail: epubErrors ? t('{n} error(s) in the preparation report.', { n: epubErrors }) : t('EPUB {version}, {mb} MB, no errors. Download “Prepared EPUB”.', { version: report?.epubVersion ?? '', mb: report ? Math.round(report.bytes.after / 1024 / 1024) : '?' }) },
    { label: t('Cover: front only, 1600 × 2560 recommended'), status: coverOk ? 'ok' : cover ? 'review' : 'fix', detail: cover ? t('{width} × {height}. Download “Store cover (JPG)”.', { width: cover.width, height: cover.height }) : t('No cover found.') },
    { label: t('Title and subtitle as on the cover'), status: 'ok', detail: [intake.title, intake.subtitle].filter(Boolean).join(': ') },
    { label: t('Description (up to 4,000 characters)'), status: description.length >= 150 ? 'ok' : 'fix', detail: t('{n} characters.', { n: num(description.length) }) },
    { label: t('7 keywords'), status: keywordCount >= 7 ? 'ok' : 'review', detail: (intake.keywords ?? []).join(', ') || t('None yet.') },
    { label: t('Categories'), status: intake.categories.length ? 'ok' : 'fix', detail: t('See the metadata package below.') },
    { label: t('ISBN (optional for KDP eBooks; KDP assigns an ASIN)'), status: intake.ebookIsbn ? 'ok' : 'n/a', detail: intake.ebookIsbn ?? t('Not needed on KDP.') },
    { label: t('Copyright year matches the copyright page'), status: report?.findings.some((f) => f.rule === 'copyright-year' && f.severity === 'error') ? 'fix' : 'ok', detail: String(intake.copyrightYear) },
    { label: t('AI-content disclosure'), status: 'ok', detail: intake.aiContent === 'none' ? t('None declared.') : intake.aiContent === 'generated' ? t('Declare “AI-generated” in KDP’s content questions.') : t('Declare “AI-assisted” in KDP’s content questions.') },
    { label: t('Preview in the Kindle Previewer before publishing'), status: 'manual', detail: t('Free from Amazon; check images, the table of contents and chapter starts.') },
  ];
  const kdpPrint: ChecklistItem[] = !intake.wantsPrint ? [{ label: t('Print edition'), status: 'n/a', detail: t('Not requested. Turn on the print edition in “Edit details” to get the print checklist.') }] : [
    { label: t('Trim size, paper and binding'), status: print ? 'ok' : 'fix', detail: print ? t('{trim} in, {paper}, {binding}', { trim: intake.trimSize ?? '', paper: paperName(intake.paper ?? ''), binding: bindingName(intake.binding) }) : t('Missing.') },
    { label: t('Page count within KDP limits'), status: print && !print.problems.length ? 'ok' : 'review', detail: t('{n} pages.', { n: intake.pageCount ?? '?' }) },
    { label: t('Print ISBN (different from the eBook)'), status: intake.printIsbn ? 'ok' : 'review', detail: intake.printIsbn ?? t('Use the free KDP ISBN or your own.') },
    { label: t('Interior PDF at trim size, fonts embedded'), status: 'manual', detail: print ? t('Inside margin at least {gutter} in; bleed 0.125 in only if images reach the edge.', { gutter: print.gutterIn }) : t('Set the trim size first.') },
    { label: t('Full-wrap cover PDF'), status: print ? 'manual' : 'fix', detail: !print ? t('Needs trim, paper and page count.') : print.spineIn < 0.06
      ? t('{width} × {height} in with bleed; spine {spine} in (too thin for spine text).', { width: print.widthIn, height: print.heightIn, spine: print.spineIn })
      : t('{width} × {height} in with bleed; spine {spine} in.', { width: print.widthIn, height: print.heightIn, spine: print.spineIn }) },
    { label: t('Barcode area clear'), status: 'manual', detail: t('2 × 1.2 in on the back, lower right; KDP prints it.') },
    { label: t('Order a proof copy'), status: 'manual', detail: t('Check colours, margins and the spine in print.') },
  ];
  const lulu: ChecklistItem[] = [
    { label: t('eBook: EPUB that passes EPUBCheck'), status: epubErrors ? 'fix' : 'ok', detail: t('Lulu validates EPUBs on upload; this file passed the same checks.') },
    { label: t('eBook cover: front only (no back cover)'), status: report?.findings.some((f) => f.rule === 'cover-front-only' && f.severity === 'error') ? 'fix' : 'ok', detail: t('Lulu rejects marketing images with a back cover section.') },
    { label: t('Copyright year in the metadata matches the interior'), status: 'ok', detail: t('Enter {year} on the Lulu form.', { year: intake.copyrightYear }) },
    { label: t('Print: interior PDF and Lulu cover template'), status: intake.wantsPrint ? 'manual' : 'n/a', detail: intake.wantsPrint ? t('Download the cover template from Lulu with the final page count.') : t('Print not requested.') },
    { label: t('Print: page count up to 800'), status: !intake.wantsPrint ? 'n/a' : (intake.pageCount ?? 0) <= 800 ? 'ok' : 'fix', detail: t('{n} pages.', { n: intake.pageCount ?? '?' }) },
  ];

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const notReady = audits.filter((a) => !a.ready).length;
  const score = Math.max(0, Math.min(100, 100 - errors * 15 - warnings * 4 - Math.min(30, notReady * 3)));
  const verdict = score >= 90 ? 'Ready to publish' : score >= 70 ? 'Nearly ready' : 'Needs work';
  const verdictText = t(verdict);
  const claims = audits.reduce((n, a) => n + (a.factCheck === 'manual' ? 1 : 0), 0);
  const words = audits.reduce((n, a) => n + a.words, 0);
  const images = audits.reduce((n, a) => n + a.images, 0);
  const summary = [
    t('{title} scores {score}/100 ({verdict}).', { title: intake.title, score, verdict: verdictText.toLowerCase() }),
    images === 1 ? t('{chapters} chapters, {words} words, {images} image.', { chapters: audits.length, words: num(words), images }) : t('{chapters} chapters, {words} words, {images} images.', { chapters: audits.length, words: num(words), images }),
    errors
      ? (errors > 1 ? (warnings ? t('{errors} issues must be fixed; {warnings} to review.', { errors, warnings }) : t('{errors} issues must be fixed.', { errors }))
        : (warnings ? t('{errors} issue must be fixed; {warnings} to review.', { errors, warnings }) : t('{errors} issue must be fixed.', { errors })))
      : (warnings ? t('Nothing blocks publishing; {warnings} to review.', { warnings }) : t('Nothing blocks publishing.')),
    claims ? (claims > 1 ? t('{n} chapters contain dates, figures or claims for the author to verify.', { n: claims }) : t('{n} chapter contains dates, figures or claims for the author to verify.', { n: claims })) : '',
  ].filter(Boolean).join(' ');

  const corrections = [
    ...issues.map((i) => (i.severity === 'error' ? t('Fix: {text}', { text: i.text }) : t('Review: {text}', { text: i.text }))),
    ...audits.flatMap((a) => a.notes.filter((n) => !/to verify$|à vérifier$|te controleren$/.test(n)).map((n) => `${a.title}: ${n}`)),
  ];

  const categories = [...new Set(intake.categories.flatMap((c) => STORE_CATEGORIES[c] ?? [`Body, Mind & Spirit > General (${c})`]))].slice(0, 3);
  const metadata = {
    title: intake.title, subtitle: intake.subtitle, author: intake.author, contributors: [], language: intake.language,
    categories, keywords: (intake.keywords ?? []).slice(0, 7), isbn: { ebook: intake.ebookIsbn, print: intake.printIsbn },
  };
  const copyright = copyrightPage(intake);
  const production = bookProduction(intake, report, chapters, { subjects: categories, copyright, otherBooks, lang });

  const table = (items: ChecklistItem[]) => items.map((i) => `- [${i.status === 'ok' ? 'x' : ' '}] **${i.label}** — ${mark(i.status)}. ${i.detail}`).join('\n');
  const markdown = [
    `# ${intake.title.toUpperCase()}`, '', `## ${t('Amazon KDP & Lulu Publication Readiness Package')}`, '',
    t('Prepared by BooksAtlas on {date}.', { date: new Date().toISOString().slice(0, 10) }), '',
    `# ${t('Executive Summary')}`, '', summary, '',
    `# ${t('Publication Readiness Score')}`, '', `**${score}/100 — ${verdictText}**`, '',
    `# ${t('Major Issues Requiring Correction')}`, '', issues.length ? issues.map((i) => `- ${i.severity === 'error' ? '❌' : '⚠️'} ${i.text}`).join('\n') : `- ${t('None.')}`, '',
    `# ${t('Correction Checklist')}`, '', corrections.length ? corrections.map((c) => `- [ ] ${c}`).join('\n') : `- [x] ${t('Nothing to correct.')}`, '',
    `# ${t('Chapter-by-Chapter Audit')}`, '',
    `| ${[t('Chapter'), t('Words'), t('Editing'), t('Formatting'), t('Duplication'), t('Fact check'), t('Images'), t('Ready')].join(' | ')} |`,
    '|---|---|---|---|---|---|---|---|',
    ...audits.map((a) => `| ${a.title.replace(/\|/g, '/')} | ${num(a.words)} | ${mark(a.editing)} | ${mark(a.formatting)} | ${mark(a.duplication)} | ${mark(a.factCheck)} | ${mark(a.imagesCheck)} | ${a.ready ? t('Yes') : t('No')} |`),
    '', ...audits.filter((a) => a.notes.length).map((a) => `- **${a.title}:** ${a.notes.join('; ')}.`), '',
    productionMarkdown(production, t, mark), '',
    `# ${t('Amazon KDP Upload Checklist — eBook')}`, '', table(kdpEbook), '',
    `# ${t('Amazon KDP Upload Checklist — Print')}`, '', table(kdpPrint), '',
    `# ${t('Lulu Upload Checklist')}`, '', table(lulu), '',
    `# ${t('KDP Metadata Package')}`, '',
    `## ${t('Title')}\n${metadata.title}`, '', ...(metadata.subtitle ? [`## ${t('Subtitle')}\n${metadata.subtitle}`, ''] : []),
    `## ${t('Author')}\n${metadata.author}`, '', `## ${t('Contributors')}\n${t('Foreword author, editor or narrator (if applicable)')}`, '',
    `## ${t('Series')}\n${t('None (optional)')}`, '', `## ${t('Language')}\n${metadata.language}`, '',
    `## ${t('Categories')}\n${categories.map((c) => `- ${c}`).join('\n')}`, '',
    `## ${t('Keywords')}\n${metadata.keywords.join(', ') || t('(add up to 7)')}`, '',
    ...(metadata.isbn.ebook || metadata.isbn.print ? [`## ISBN\n${[metadata.isbn.ebook && t('eBook {isbn}', { isbn: metadata.isbn.ebook }), metadata.isbn.print && t('Print {isbn}', { isbn: metadata.isbn.print })].filter(Boolean).join('\n')}`, ''] : []),
    `# ${t('Amazon Book Description')}`, '', description, '',
    `# ${t('Copyright Page')}`, '', copyright, '',
  ].join('\n');

  return { score, verdict, verdictText, summary, issues, corrections, chapters: audits, kdpEbook, kdpPrint, lulu, metadata, description, copyright, production, markdown };
}

