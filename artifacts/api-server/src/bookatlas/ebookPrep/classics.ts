/**
 * Free classics (owner request 2026-12-22): public-domain books from Project Gutenberg, hosted in the BooksAtlas reader
 * and free to read. The list and the rights rule are in lib/bookatlas-catalog/src/data/freeClassics.ts.
 *
 * Each book is downloaded from Project Gutenberg's official bulk mirror (gutenberg.pglaf.org; the main site asks robots
 * to use mirrors), cleaned and stored exactly like a published submission (books/<id>/content.json, images, cover.jpg).
 * Cleaning removes Project Gutenberg's header, licence and every paragraph naming it: its licence says that once these
 * are removed "you are left with a public domain ebook", which BooksAtlas may publish as its own edition.
 */
import { createHash } from 'node:crypto';
import { FREE_CLASSICS_GENRE, SCHOOL_SET_BOOKS_GENRE, type FreeClassic } from '@workspace/bookatlas-catalog';
import type { Book, Chapter } from '@workspace/bookatlas-catalog/types';
import { packEpub, unpackEpub } from './archive.js';
import { PackageDocument } from './opf.js';
import { readerContent, sampleChapters, type ReaderContent } from './content.js';
import { decodeImage, downscale, encodeJpeg } from './images.js';
import { getObject, putObject, removeObject } from './store.js';
import { bookKey } from './service.js';

/** A stable id per Gutenberg number, in the format the reader, covers and links already accept. */
export const classicBookId = (gutenberg: number) =>
  `atlas-ebook-${createHash('sha256').update(`gutenberg:${gutenberg}`).digest('hex').slice(0, 8)}`;

const MIRROR = 'https://gutenberg.pglaf.org/cache/epub';
const HEADERS = { 'user-agent': 'BooksAtlas/1.0 (public-domain classics; https://booksatlas.app)' };
/** The illustrated edition up to this size; the text edition (which has the cover too) for larger ones. */
const MAX_ILLUSTRATED_BYTES = 6 * 1024 * 1024;
/** The reader now receives a long book in pieces (CONTENT_PIECE_BYTES), so only very large books are refused. */
export const MAX_CONTENT_BYTES = 20 * 1024 * 1024;
const MIN_WORDS = 1000;

export class ClassicImportError extends Error {}

/**
 * Resumable download (2026-12-22). The bulk mirror is slow at times: on the first import, books under 1 MB did not
 * arrive within one 60 s server call. So each call downloads for the time it has, saves what arrived in storage, and
 * the next call asks the mirror for the rest (HTTP Range). A slow book takes a few calls instead of failing.
 */
interface DownloadProgress { url: string; etag: string; total: number; parts: number[] }
const progressKey = (g: number) => `classics-downloads/${g}/progress.json`;
const partKey = (g: number, i: number) => `classics-downloads/${g}/part-${String(i).padStart(4, '0')}`;
const received = (p: DownloadProgress) => p.parts.reduce((n, size) => n + size, 0);

async function readProgress(g: number): Promise<DownloadProgress | null> {
  try { return JSON.parse(new TextDecoder().decode(await getObject(progressKey(g)))) as DownloadProgress; } catch { return null; }
}
async function clearDownload(g: number, p: DownloadProgress | null) {
  await Promise.all([progressKey(g), ...(p?.parts ?? []).map((_, i) => partKey(g, i))].map((k) => removeObject(k).catch(() => undefined)));
}

/** Where the web app serves BooksAtlas editions (FreeClassic.edition): this site in production. */
const siteUrl = () => (process.env.APP_URL?.trim().startsWith('https://') ? process.env.APP_URL.trim() : 'https://booksatlas.app').replace(/\/$/, '');

/** Which file to download and how big it is: the illustrated edition when small enough, the text edition otherwise. */
async function chooseFile(g: number, edition?: string): Promise<DownloadProgress> {
  const head = async (url: string) => {
    const res = await fetch(url, { method: 'HEAD', headers: HEADERS, signal: AbortSignal.timeout(8_000) }).catch(() => null);
    return res?.ok ? { url, etag: res.headers.get('etag') ?? '', total: Number(res.headers.get('content-length') ?? 0), parts: [] } : null;
  };
  if (edition) {
    const own = await head(`${siteUrl()}${edition}`);
    if (own && own.total > 0) return own;
    throw new ClassicImportError('The BooksAtlas edition could not be found on the site. Try again after the next deploy.');
  }
  const illustrated = await head(`${MIRROR}/${g}/pg${g}-images-3.epub`);
  if (illustrated && illustrated.total > 0 && illustrated.total <= MAX_ILLUSTRATED_BYTES) return illustrated;
  const text = await head(`${MIRROR}/${g}/pg${g}.epub`);
  if (text && text.total > 0) return text;
  throw new ClassicImportError('Project Gutenberg did not answer. Try again later.');
}

export type DownloadStep = { done: Uint8Array } | { pending: { received: number; total: number } };

/** Downloads for at most `budgetMs`, continuing where the previous call stopped. `edition`: FreeClassic.edition. */
export async function downloadStep(g: number, budgetMs: number, edition?: string): Promise<DownloadStep> {
  const started = Date.now();
  let p = await readProgress(g);
  if (!p) p = await chooseFile(g, edition);
  const have = received(p);
  if (have < p.total) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(2_000, budgetMs - (Date.now() - started)));
    const chunks: Uint8Array[] = [];
    let got = 0;
    let restart = false;
    try {
      const res = await fetch(p.url, {
        headers: { ...HEADERS, ...(have ? { range: `bytes=${have}-`, ...(p.etag ? { 'if-range': p.etag } : {}) } : {}) },
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new ClassicImportError(`The book could not be downloaded (HTTP ${res.status}).`);
      // A full answer to a range request means the file changed: start again.
      restart = have > 0 && res.status !== 206;
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); got += value.byteLength;
      }
    } catch (err) {
      if (err instanceof ClassicImportError) throw err;
      // Time is up (or the connection dropped): keep what arrived.
    } finally {
      clearTimeout(timer);
    }
    if (restart) {
      await clearDownload(g, p);
      p = { ...p, parts: [] };
    }
    if (got) {
      const part = new Uint8Array(got);
      let at = 0;
      for (const c of chunks) { part.set(c, at); at += c.byteLength; }
      await putObject(partKey(g, p.parts.length), part, 'application/octet-stream');
      p = { ...p, parts: [...p.parts, got] };
    }
    await putObject(progressKey(g), new TextEncoder().encode(JSON.stringify(p)), 'application/json');
    if (received(p) < p.total) return { pending: { received: received(p), total: p.total } };
  }
  const bytes = new Uint8Array(p.total);
  let at = 0;
  for (let i = 0; i < p.parts.length; i++) {
    const part = await getObject(partKey(g, i));
    bytes.set(part.subarray(0, Math.min(part.byteLength, p.total - at)), at);
    at += part.byteLength;
  }
  await clearDownload(g, p);
  return { done: bytes };
}

/**
 * Removes Project Gutenberg's header (everything up to its START line) and licence (everything from its END line).
 * Newer files wrap them in <header>/<footer>, older ones in <div>s, so both are cut by position.
 */
export function stripBoilerplate(html: string): string {
  let out = html.replace(/<header\b[^>]*\bid="pg-header"[^>]*>[\s\S]*?<\/header>/gi, '');
  out = out.replace(/<footer\b[^>]*\bid="pg-footer"[^>]*>[\s\S]*?<\/footer>/gi, '');
  const start = out.search(/\bid="pg-start-separator"/);
  if (start >= 0) {
    // The separator holds only a <span>, so the next </div> closes it; a </div> or </header> right after closes the wrapper.
    let cut = out.indexOf('</div>', start);
    if (cut >= 0) {
      cut += '</div>'.length;
      const wrapper = /^\s*<\/(?:div|header)>/i.exec(out.slice(cut));
      if (wrapper) cut += wrapper[0].length;
      const body = /<body\b[^>]*>/i.exec(out);
      const from = body ? body.index + body[0].length : 0;
      if (from <= start) out = out.slice(0, from) + out.slice(cut);
    }
  }
  const end = out.search(/<(?:div|footer|section)\b[^>]*\bid="pg-(?:footer|end-separator)"/i);
  if (end >= 0) {
    const bodyEnd = out.search(/<\/body>/i);
    out = out.slice(0, end) + (bodyEnd > end ? out.slice(bodyEnd) : '');
  }
  return out;
}

/**
 * The reader starts a chapter at the highest heading level in the book. Project Gutenberg files often use that level
 * for the title page only, or for a few parts, with the chapters one level down (the Koran's 114 suras, for example).
 * The chapter level becomes the highest one used at least five times; rarer headings above it move down to it, where
 * a heading with nothing under it joins the next chapter's title ("PART I" + "CHAPTER I"). A title used once or twice
 * as the top heading becomes plain text.
 */
export function chapterLevels(pages: string[]): string[] {
  const count = (html: string[], level: number) => html.reduce((n, h) => n + (h.match(new RegExp(`<h${level}\\b`, 'gi'))?.length ?? 0), 0);
  let out = count(pages, 1) <= 2 ? pages.map((html) => html.replace(/<h1\b([^>]*)>([\s\S]*?)<\/h1>/gi, '<p$1>$2</p>')) : pages;
  const chapter = [1, 2, 3, 4, 5, 6].find((level) => count(out, level) >= 5);
  for (let level = 1; chapter && level < chapter; level++) {
    out = out.map((html) => html.replace(new RegExp(`<(/?)h${level}\\b`, 'gi'), `<$1h${chapter}`));
  }
  return out;
}

/** Cleans a Project Gutenberg EPUB for the reader: no boilerplate, no printed page numbers, sensible chapter levels. */
export function cleanGutenbergEpub(bytes: Uint8Array): Uint8Array {
  const epub = unpackEpub(bytes);
  const paths = epub.paths().filter((p) => /\.x?html?$/i.test(p) && !/(^|\/)toc\.xhtml$/i.test(p));
  const pages = paths.map((path) => stripBoilerplate(epub.text(path))
    .replace(/<section\b[^>]*\bclass="[^"]*pg-boilerplate[^"]*"[^>]*>[\s\S]*?<\/section>/gi, '')
    // Printed page numbers ("page 1", "[Pg 12]") mean nothing in the reader.
    .replace(/<span\b[^>]*\bclass="[^"]*(?:pageno|pagenum)[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ''));
  chapterLevels(pages).forEach((html, i) => epub.setText(paths[i]!, html));
  return packEpub(epub);
}

/** Keeps the paragraphs `keep` accepts, with headings and figures moved to their new positions. */
function filterChapter(chapter: Chapter, keep: (text: string, index: number) => boolean): Chapter {
  const map = new Map<number, number>();
  const content: string[] = [];
  chapter.content.forEach((text, i) => { if (keep(text, i)) { map.set(i, content.length); content.push(text); } });
  const at = (i: number) => {
    for (let j = i; j < chapter.content.length; j++) if (map.has(j)) return map.get(j)!;
    return content.length;
  };
  const headings = chapter.headings?.filter((i) => map.has(i)).map((i) => map.get(i)!);
  const figures = chapter.figures?.map((f) => ({ ...f, at: at(f.at) }));
  return { ...chapter, content, ...(headings ? { headings } : {}), ...(figures ? { figures } : {}) };
}

const START = /^\*{3}\s*START OF (THE|THIS) PROJECT GUTENBERG/i;
const END = /^\*{3}\s*END OF (THE|THIS) PROJECT GUTENBERG/i;
const NAMES_GUTENBERG = /gutenberg/i;
/** The printed contents and list of illustrations: the reader makes its own, and their page numbers mean nothing. */
const PRINTED_TABLE = /^\s*(table of )?contents\.?\s*$|^\s*(list of )?illustrations\.?\s*$/i;
/** "I hope Mr. Bingley will like it. CHAPTER II." (a caption in the heading) becomes "CHAPTER II." */
const NUMBER_WORD = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last';
const CHAPTER_LABEL = new RegExp(`\\b(CHAPTER|Chapter|BOOK|Book|PART|Part|VOLUME|Volume)\\s+([IVXLCDM]+|\\d+|${NUMBER_WORD.split('|').map((w) => `${w}|${w.toUpperCase()}|${w[0]!.toUpperCase()}${w.slice(1)}`).join('|')})\\b`);
export function tidyTitle(title: string) {
  const t = title.replace(/\s+/g, ' ').trim();
  const m = CHAPTER_LABEL.exec(t);
  return m && m.index > 0 ? t.slice(m.index) : t;
}
const PAGE_REF = /\s*\[(?:Pg|Page|p\.)\s*[\divxlc]+\]\s*/gi;

/** Drops anything before a START line or after an END line (older files), every paragraph naming Project Gutenberg,
 * and chapters left empty. A chapter whose heading names Project Gutenberg keeps its text under the book's title. */
export function withoutGutenberg(chapters: Chapter[], bookTitle: string): Chapter[] {
  const all = chapters.flatMap((c) => c.content);
  const start = all.findIndex((text) => START.test(text));
  const end = all.findIndex((text) => END.test(text));
  // Position of each chapter's first paragraph in the whole book.
  const offsets = chapters.map((_, ci) => chapters.slice(0, ci).reduce((n, c) => n + c.content.length, 0));
  return chapters
    .map((c, ci) => filterChapter(c, (text, pi) => {
      const n = offsets[ci]! + pi;
      if (start >= 0 && n <= start) return false;
      if (end >= 0 && n >= end) return false;
      return !NAMES_GUTENBERG.test(text) && !/^\s*page \d+\s*$/i.test(text);
    }))
    .map((c) => ({ ...c, title: NAMES_GUTENBERG.test(c.title) ? bookTitle : tidyTitle(c.title), content: c.content.map((p) => p.replace(PAGE_REF, ' ').trim()) }))
    .filter((c) => !PRINTED_TABLE.test(c.title) && (c.content.length || c.figures?.length));
}

function coverJpeg(bytes: Uint8Array): Uint8Array | null {
  try {
    const epub = unpackEpub(bytes);
    const item = new PackageDocument(epub).coverItem();
    if (!item || !epub.has(item.path)) return null;
    let raster = decodeImage(epub.bytes(item.path));
    if (raster.width > 1200) raster = downscale(raster, 1200);
    return encodeJpeg(raster, 88);
  } catch {
    return null;
  }
}

export interface PreparedClassic { id: string; content: ReaderContent; cover: Uint8Array | null; words: number; contentJson: string }

/** Download and clean one book; nothing is stored. Throws ClassicImportError when the book is not fit to publish. */
export async function prepareClassic(classic: FreeClassic, original: Uint8Array): Promise<PreparedClassic> {
  const content = readerContent(cleanGutenbergEpub(original), classic.title);
  content.chapters = withoutGutenberg(content.chapters, classic.title);
  const used = new Set(content.chapters.flatMap((c) => c.figures?.map((f) => f.src) ?? []));
  content.images = content.images.filter((img) => used.has(img.name));
  const words = content.chapters.reduce((n, c) => n + c.content.reduce((m, p) => m + p.split(/\s+/).length, 0), 0);
  if (words < MIN_WORDS) throw new ClassicImportError(`Only ${words} words were found.`);
  const imageTypes = Object.fromEntries(content.images.map((img) => [img.name, img.contentType]));
  const contentJson = JSON.stringify({ chapters: content.chapters, imageTypes });
  if (Buffer.byteLength(contentJson) > MAX_CONTENT_BYTES) {
    throw new ClassicImportError(`Too long to publish (${(Buffer.byteLength(contentJson) / 1048576).toFixed(1)} MB of text).`);
  }
  return { id: classicBookId(classic.gutenberg), content, cover: coverJpeg(original), words, contentJson };
}

/** The store record: free, public domain, never a new release or pick, dated by its first publication. */
export function classicBook(classic: FreeClassic, prepared: PreparedClassic): Book {
  return {
    id: prepared.id, hasReaderContent: true,
    title: classic.title, subtitle: classic.credit, author: classic.author, authorBio: '',
    coverImage: prepared.cover ? `/api/catalog/covers/${prepared.id}.jpg` : '',
    price: 0, originalPrice: 0, isDeal: false, isBestseller: false, isNewRelease: false, isEditorPick: false, isBookatlasPlus: false,
    rating: 0, reviewCount: 0, format: 'ebook',
    genres: [classic.category, FREE_CLASSICS_GENRE, ...(classic.list === 'school' ? [SCHOOL_SET_BOOKS_GENRE] : [])], primaryGenre: classic.category,
    pageCount: Math.max(1, Math.round(prepared.words / 275)),
    publishDate: classic.year, publisher: 'Public domain', isbn: '', language: 'English',
    synopsis: classic.about, editorialReview: '',
    sampleChapters: sampleChapters(prepared.content.chapters), superPointsEarned: 0,
    tags: ['Public domain', 'Free classic', ...(classic.setBook ? ['MINESEC set book', `Set book: ${classic.setBook}`] : [])], reviews: [],
    readingTimeHours: Math.max(1, Math.round(prepared.words / 250 / 60)),
  };
}

/** Stores the prepared book's reader content, images and cover. */
export async function storeClassic(prepared: PreparedClassic) {
  const { id, content } = prepared;
  for (let i = 0; i < content.images.length; i += 8) {
    await Promise.all(content.images.slice(i, i + 8).map((img) => putObject(bookKey(id, `images/${img.name}`), img.bytes, img.contentType)));
  }
  await putObject(bookKey(id, 'content.json'), new TextEncoder().encode(prepared.contentJson), 'application/json');
  if (prepared.cover) await putObject(bookKey(id, 'cover.jpg'), prepared.cover, 'image/jpeg');
}
