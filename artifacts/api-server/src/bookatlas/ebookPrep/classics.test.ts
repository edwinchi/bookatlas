import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';
import { FREE_CLASSICS, FREE_CLASSICS_GENRE } from '@workspace/bookatlas-catalog';
import { compareBooks, popularityOf } from '@workspace/bookatlas-catalog/query';
import type { Book } from '@workspace/bookatlas-catalog/types';
import { chapterLevels, classicBook, classicBookId, downloadStep, prepareClassic, stripBoilerplate, tidyTitle } from './classics.js';
import { accessFor } from '../../auth/policy.js';
import { frontCover } from './testFixtures.js';

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i % 50}`).join(' ');

/** A small EPUB shaped like Project Gutenberg's: header and licence sections, a title h1, page numbers, a printed
 * contents page and a caption inside a chapter heading. */
function gutenbergLikeEpub() {
  const page = `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Test</title></head><body>
<header class="pg-boilerplate pgheader" id="pg-header"><h2 id="pg-header-heading">The Project Gutenberg eBook of Test</h2>
<p>This eBook is for the use of anyone anywhere in the United States.</p>
<div id="pg-start-separator"><span>*** START OF THE PROJECT GUTENBERG EBOOK TEST ***</span></div></header>
<h1>A Test Classic</h1>
<h2>Contents</h2><p>Chapter I. 1</p><p>Chapter II. 9</p>
<span class="pageno" id="p1">page 1</span>
<h2>Chapter I.</h2><p>${words(600)}</p><p>Produced by volunteers for Project Gutenberg.</p>
<h2>A caption in the heading. CHAPTER II.</h2><p>${words(600)} [Pg 9] end.</p>
<footer class="pg-boilerplate" id="pg-footer"><div id="pg-end-separator"><span>*** END OF THE PROJECT GUTENBERG EBOOK TEST ***</span></div>
<h2>THE FULL PROJECT GUTENBERG LICENSE</h2><p>Licence text.</p></footer>
</body></html>`;
  const opf = `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test</dc:identifier><dc:title>Test</dc:title><dc:language>en</dc:language></metadata>
<manifest><item id="p1" href="page.xhtml" media-type="application/xhtml+xml"/><item id="cover" href="cover.png" media-type="image/png" properties="cover-image"/></manifest>
<spine><itemref idref="p1"/></spine></package>`;
  return zipSync({
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    'OEBPS/content.opf': strToU8(opf),
    'OEBPS/page.xhtml': strToU8(page),
    'OEBPS/cover.png': frontCover(400, 600),
  });
}

const classic = FREE_CLASSICS.find((c) => c.gutenberg === 1342)!;

test('a Gutenberg book is published as a plain public-domain text: no notice, licence, page numbers or printed contents', async () => {
  const prepared = await prepareClassic(classic, gutenbergLikeEpub());
  const text = JSON.stringify(prepared.content.chapters);
  assert.doesNotMatch(text, /gutenberg/i);
  assert.doesNotMatch(text, /licen[cs]e/i);
  assert.doesNotMatch(text, /"page 1"|\[Pg 9\]/);
  const titles = prepared.content.chapters.map((c) => c.title);
  assert.ok(titles.includes('Chapter I.'), titles.join(' | '));
  assert.ok(titles.includes('CHAPTER II.'), 'the caption is trimmed from the chapter heading');
  assert.ok(!titles.some((t) => /contents/i.test(t)), 'the printed contents page is dropped');
  assert.ok(prepared.cover && prepared.cover.byteLength > 0, 'the cover is kept');
});

test('chapter titles lose a caption before the chapter label, and keep real titles', () => {
  assert.equal(tidyTitle('I hope Mr. Bingley will like it. CHAPTER II.'), 'CHAPTER II.');
  assert.equal(tidyTitle('The Book Per-t em hru, or [The Chapters of'), 'The Book Per-t em hru, or [The Chapters of');
  assert.equal(tidyTitle('BOOK ONE: 1805'), 'BOOK ONE: 1805');
  assert.equal(tidyTitle('A Chapter of Accidents'), 'A Chapter of Accidents');
});

test('every free classic has a unique id the reader and cover routes accept', () => {
  const ids = FREE_CLASSICS.map((c) => classicBookId(c.gutenberg));
  for (const id of ids) assert.match(id, /^atlas-ebook-[0-9a-f]{8}$/);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(FREE_CLASSICS.map((c) => c.gutenberg)).size, FREE_CLASSICS.length);
});

test('a free classic is free, dated by its first publication, and never a new release or pick', async () => {
  const book = classicBook(classic, await prepareClassic(classic, gutenbergLikeEpub()));
  assert.equal(book.price, 0);
  assert.equal(book.hasReaderContent, true);
  assert.equal(book.isNewRelease, false);
  assert.equal(book.isEditorPick, false);
  assert.equal(book.publishDate, '1813');
  assert.deepEqual(book.genres, [classic.category, FREE_CLASSICS_GENRE]);
  assert.equal(book.publisher, 'Public domain');
});

test('free classics always rank after the owner’s books, however well reviewed', () => {
  const base = { rating: 0, reviewCount: 0, isEditorPick: false, isBestseller: false, publishDate: 'March 1, 2026', price: 0 } as unknown as Book;
  const owners = { ...base, id: 'atlas-zzz-owner', genres: ['African Literature & Classics'] } as Book;
  const famous = { ...base, id: 'atlas-ebook-00000000', rating: 5, reviewCount: 5000, genres: ['African Literature & Classics', FREE_CLASSICS_GENRE], publishDate: '1789' } as Book;
  assert.ok(popularityOf(famous) < popularityOf(owners));
  for (const sort of ['featured', 'bestseller', 'newest'] as const) {
    assert.deepEqual([famous, owners].sort(compareBooks(sort)).map((b) => b.id), [owners.id, famous.id], sort);
  }
});

test('importing free classics is for administrators only', () => {
  assert.equal(accessFor('GET', '/api/manager/classics'), 'admin');
  assert.equal(accessFor('POST', '/api/manager/classics/import'), 'admin');
});

test('older files, whose notice and licence sit in <div>s, are cut at the START and END lines', () => {
  const html = `<html><body><div class="pg-boilerplate" id="pg-header"><h2>The Project Gutenberg eBook of Old</h2><p>Release date…</p>
<div id="pg-start-separator"><span>*** START OF THE PROJECT GUTENBERG EBOOK OLD ***</span></div></div><h1>OLD BOOK</h1><p>The story.</p>
<div id="pg-end-separator"><span>*** END OF THE PROJECT GUTENBERG EBOOK OLD ***</span></div><div><h2>THE FULL PROJECT GUTENBERG LICENSE</h2></div></body></html>`;
  const out = stripBoilerplate(html);
  assert.doesNotMatch(out, /gutenberg/i);
  assert.match(out, /<h1>OLD BOOK<\/h1><p>The story\.<\/p>/);
  assert.match(out, /<\/body><\/html>$/);
});

test('chapters split at the first heading level used five times; rarer ones above it join that level', () => {
  const suras = Array.from({ length: 6 }, (_, i) => `<h4>SURA ${i + 1}</h4><p>Text.</p>`).join('');
  const [out] = chapterLevels([`<h1>The Koran</h1><h2>PART ONE</h2><h3>PREFACE</h3>${suras}`]);
  assert.match(out!, /<p>The Koran<\/p>/, 'a lone title heading becomes text');
  assert.match(out!, /<h4>PART ONE<\/h4><h4>PREFACE<\/h4>/, 'rarer headings above move down to the chapter level');
  assert.equal(out!.match(/<h4>/g)?.length, 8);
  const [plain] = chapterLevels(['<h2>Chapter I</h2><p>a</p><h2>Chapter II</h2><p>b</p>']);
  assert.match(plain!, /<h2>Chapter I<\/h2>/, 'a short book is left as it is');
});

/** A fake mirror: HEAD gives the size; a download sends the first `firstHalf` bytes, then stalls until aborted. */
function slowMirror(file: Uint8Array, opts: { ignoreRange?: boolean } = {}) {
  const ranges: (string | null)[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-length': String(file.byteLength), etag: '"v1"' } });
    const range = headers.get('range');
    ranges.push(range);
    const from = range && !opts.ignoreRange ? Number(/bytes=(\d+)-/.exec(range)![1]) : 0;
    const rest = file.subarray(from);
    const half = Math.ceil(rest.byteLength / 2);
    const signal = init?.signal;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(rest.subarray(0, from ? rest.byteLength : half));
        if (from) { controller.close(); return; }
        signal?.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError')));
      },
    });
    return new Response(body, { status: range && !opts.ignoreRange ? 206 : 200 });
  }) as typeof fetch;
  return { ranges, restore: () => { globalThis.fetch = real; } };
}

test('a slow download is saved in parts and continued on the next call', async () => {
  const file = new Uint8Array(5000).map((_, i) => i % 251);
  const mirror = slowMirror(file);
  try {
    const first = await downloadStep(900001, 2_000);
    assert.ok('pending' in first, 'the first call stops with part of the file');
    assert.equal((first as { pending: { received: number } }).pending.received, 2500);
    const second = await downloadStep(900001, 2_000);
    assert.ok('done' in second);
    assert.deepEqual((second as { done: Uint8Array }).done, file);
    assert.equal(mirror.ranges[1], 'bytes=2500-', 'the second call asks only for the rest');
  } finally { mirror.restore(); }
});

test('a download restarts cleanly when the mirror ignores the range (the file changed)', async () => {
  const file = new Uint8Array(4000).map((_, i) => (i * 7) % 256);
  const first = slowMirror(file);
  try { assert.ok('pending' in await downloadStep(900002, 2_000)); } finally { first.restore(); }
  const second = slowMirror(file, { ignoreRange: true });
  try {
    const step = await downloadStep(900002, 2_000);
    assert.ok('pending' in step, 'the old part is dropped and the new download starts from the beginning');
    assert.equal((step as { pending: { received: number } }).pending.received, 2000);
  } finally { second.restore(); }
});

// Moonchild (2026-12-28): a BooksAtlas edition, not on Project Gutenberg, served by the web app and imported from there.
const moonchild = FREE_CLASSICS.find((c) => c.edition === '/classics/moonchild.epub')!;
const moonchildEpub = () => new Uint8Array(readFileSync(new URL('../../../../bookatlas/public/classics/moonchild.epub', import.meta.url)));

test('Moonchild is published from the BooksAtlas edition: 23 chapters and the author’s note, clean text, its cover', async () => {
  assert.ok(moonchild && moonchild.gutenberg < 0, 'a BooksAtlas edition has a negative number, never a Gutenberg one');
  const prepared = await prepareClassic(moonchild, moonchildEpub());
  const titles = prepared.content.chapters.map((c) => c.title);
  assert.equal(titles.length, 24, titles.join(' | '));
  assert.equal(titles[0], 'Author’s Note');
  assert.equal(titles[1], 'Chapter I. A Chinese God');
  assert.equal(titles[23], 'Chapter XXIII. Of the Arrival of a Chinese God upon the Field of Battle; of His Success with His Superiors: and of a Sight Which He Saw upon the Road to Paris. Also of That Which Thereby Came unto Him, and of the End of All Those Things Whose Event Begat a Certain Beginning');
  assert.ok(prepared.words > 90_000, `${prepared.words} words`);
  const text = prepared.content.chapters.flatMap((c) => c.content).join('\n');
  assert.match(text, /^London, in England, the capital city of the British Empire/m);
  assert.match(text, /It shone serenely from the eyes of the Mahathera Phang\.$/m);
  // no scanner leftovers: replacement characters, page markers, licence text or the scanning sites' names
  assert.doesNotMatch(text, /\uFFFD|\[\s*\d+\s*\]|LIMITED LICENSE|cha0smagick|Biblioteca|Copyright/);
  assert.ok(prepared.cover && prepared.cover.byteLength > 10_000, 'the cover is kept');
  const book = classicBook(moonchild, prepared);
  assert.equal(book.price, 0);
  assert.equal(book.author, 'Aleister Crowley');
  assert.equal(book.publishDate, '1929');
});

test('a BooksAtlas edition is downloaded from the site, not from the Project Gutenberg mirror', async () => {
  const file = moonchildEpub();
  const asked: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    asked.push(`${init?.method ?? 'GET'} ${String(input)}`);
    if (init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-length': String(file.byteLength) } });
    return new Response(file, { status: 200 });
  }) as typeof fetch;
  try {
    const step = await downloadStep(-900003, 10_000, moonchild.edition);
    assert.ok('done' in step);
    assert.equal((step as { done: Uint8Array }).done.byteLength, file.byteLength);
    assert.ok(asked.every((a) => a.endsWith('/classics/moonchild.epub') && !/gutenberg/i.test(a)), asked.join(' | '));
  } finally { globalThis.fetch = real; }
});
