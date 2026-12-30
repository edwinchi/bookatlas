import test from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { normalisePrintLink, printCoverSpec, validateIntake, type SubmissionIntake } from '@workspace/bookatlas-catalog/publishing';
import { prepareEpub, matchStoreMessage } from './engine.js';
import { previewChapters, readerContent, sampleChapters } from './content.js';
import { packEpub, unpackEpub } from './archive.js';
import { imageSize } from './images.js';
import { accessFor } from '../../auth/policy.js';
import { epub2, frontCover } from './testFixtures.js';
import { PNG } from 'pngjs';

const intake: SubmissionIntake = {
  title: 'The Test Codex', author: 'Ada Writer', language: 'English', description: 'd'.repeat(200),
  categories: ['Spiritual Healing & Alignment'], keywords: ['healing'], copyrightHolder: 'Test Press',
  copyrightYear: 2026, price: 0, rightsConfirmed: true, aiContent: 'none', wantsPrint: false,
};

const files = (bytes: Uint8Array) => unzipSync(bytes);

test('prepares an EPUB 2 the way the Lulu rejection was fixed by hand', () => {
  const result = prepareEpub(epub2(), intake);
  // The synthetic cover is tiny on purpose; that is the only thing left for the author.
  const errors = result.report.findings.filter((f) => f.severity === 'error');
  assert.deepEqual(errors.map((f) => f.rule), ['cover-size'], JSON.stringify(result.report.findings));
  const out = files(result.epub);
  assert.deepEqual(Object.keys(out)[0], 'mimetype');
  const opf = strFromU8(out['content.opf']!);
  assert.match(opf, /version="3\.0"/);
  assert.match(opf, /<dc:rights>Copyright © 2026 by Test Press\. All rights reserved\.<\/dc:rights>/);
  assert.match(opf, /property="dcterms:modified"/);
  assert.match(opf, /properties="cover-image"/);
  assert.match(opf, /properties="nav"/);
  assert.match(opf, /<dc:identifier>urn:isbn:9781326157951<\/dc:identifier>/);
  assert.doesNotMatch(opf, /opf:(role|file-as|scheme)=|calibre|Aptos/);
  const nav = strFromU8(out['nav.xhtml']!);
  assert.match(nav, /<a href="chapter1.html#c1">Chapter 1<\/a>/);
  assert.match(nav, /<a href="chapter1.html#c1">Welcome<\/a>/);
  assert.equal(out['fonts/Aptos.ttf'], undefined);
  assert.doesNotMatch(strFromU8(out['style.css']!), /@font-face/);
  const chapter = strFromU8(out['chapter1.html']!);
  assert.match(chapter, /<li value="3">Matthew 7:13<\/li>/, 'list numbers are untouched');
  assert.doesNotMatch(strFromU8(out['front.html']!), /bar code/);
  assert.match(strFromU8(out['front.html']!), /<title>The Test Codex<\/title>/);
  const cover = imageSize(out['cover.png']!);
  assert.deepEqual(cover, { width: 175, height: 226 }, 'front panel only');
  assert.match(strFromU8(out['titlepage.xhtml']!), /viewBox="0 0 175 226"/);
  assert.ok(result.frontCover && result.frontCover[0] === 0xff, 'store cover is a JPEG');
});

test('a second run finds nothing left to fix (fixpoint)', () => {
  const first = prepareEpub(epub2(), intake);
  const second = prepareEpub(first.epub, intake);
  assert.equal(second.report.rounds.length, 0, JSON.stringify(second.report.rounds));
});

test('a copyright year that differs from the copyright page needs the author', () => {
  const result = prepareEpub(epub2(), { ...intake, copyrightYear: 2025 });
  const finding = result.report.findings.find((f) => f.rule === 'copyright-year');
  assert.equal(finding?.severity, 'error');
  assert.equal(finding?.fixable, false);
  assert.match(finding!.message, /says 2026, but you entered 2025/);
});

test('the same ISBN for eBook and print is an error', () => {
  const result = prepareEpub(epub2(), { ...intake, wantsPrint: true, printIsbn: '978-1-326-15795-1' });
  assert.ok(result.report.findings.some((f) => f.rule === 'isbn' && f.severity === 'error'));
});

test('store feedback the engine learned from blocks warnings of that rule', () => {
  assert.deepEqual(matchStoreMessage('Copyright year mismatch ~ Copyright year entered in the metadata does not match'), ['copyright-year']);
  assert.ok(matchStoreMessage('Ebook - Back Cover ~ Ebook marketing images cannot include a back cover section.').includes('cover-front-only'));
  const blocked = prepareEpub(epub2(), intake, { blockingRules: ['cover-size'] });
  assert.ok(blocked.report.findings.some((f) => f.rule === 'cover-size' && f.severity === 'error'));
});

test('an uploaded front cover replaces the one in the EPUB, without cropping it', () => {
  const result = prepareEpub(epub2(5), intake, { cover: { replacement: frontCover(1000, 1600) } });
  const changes = result.report.rounds.flatMap((r) => r.changes);
  assert.ok(changes.some((c) => c.change === 'Replaced the cover with the one you uploaded (1000 × 1600).'), JSON.stringify(changes));
  assert.ok(!changes.some((c) => c.rule === 'cover-front-only'), 'the old wrap is not cropped first');
  const out = files(result.epub);
  assert.deepEqual(imageSize(out['cover.png']!), { width: 1000, height: 1600 });
  assert.match(strFromU8(out['titlepage.xhtml']!), /viewBox="0 0 1000 1600"/);
  assert.equal(result.report.findings.find((f) => f.rule === 'cover-size')?.severity, 'warning', 'still below 1600 × 2560');
  assert.equal(prepareEpub(result.epub, intake).report.rounds.length, 0, 'the result is a fixpoint');
});

test('enlarging a small cover reaches the recommended size only when the author asks', () => {
  const plain = prepareEpub(epub2(5), intake);
  assert.equal(plain.report.findings.find((f) => f.rule === 'cover-size')?.fixable, false);
  const result = prepareEpub(epub2(5), intake, { cover: { enlarge: true } });
  const out = files(result.epub);
  const size = imageSize(out['cover.png']!)!;
  assert.equal(size.height, 2560);
  assert.ok(Math.abs(size.width / size.height - 875 / 1130) < 0.002, `keeps proportions: ${size.width} × ${size.height}`);
  assert.ok(!result.report.findings.some((f) => f.rule === 'cover-size'));
  assert.match(strFromU8(out['titlepage.xhtml']!), new RegExp(`viewBox="0 0 ${size.width} 2560"`));
  // A cover under 1000 pixels stays an error: enlarging that far would only blur it.
  assert.equal(prepareEpub(epub2(2), intake, { cover: { enlarge: true } }).report.findings.find((f) => f.rule === 'cover-size')?.severity, 'error');
});

test('reader content keeps chapters, subtitles, numbered lists and no markup', () => {
  const { epub } = prepareEpub(epub2(), intake);
  const { chapters } = readerContent(epub, intake.title);
  const ch1 = chapters.find((c) => c.title === 'Chapter 1: Welcome')!;
  assert.equal(ch1.subtitle, undefined, 'a bare "Chapter 1" heading absorbs its subtitle');
  assert.ok(ch1.content.includes('3. Matthew 7:13') && ch1.content.includes('4. John 14:6'));
  assert.ok(chapters.every((c) => c.content.every((p) => !/[<>]/.test(p))));
  assert.equal(sampleChapters(chapters).at(-1)!.title, 'Chapter 1: Welcome', 'the sample runs up to the first full chapter');
});

test('a lone title-page heading is the book title; the chapters are the headings below it', () => {
  const epub = unpackEpub(prepareEpub(epub2(), intake).epub);
  const page = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body>${body}</body></html>`;
  let opf = epub.text('content.opf');
  epub.setText('front.html', page('<h1>The Test Codex</h1><p>Ada Writer</p>'));
  for (const n of [1, 2, 3]) {
    epub.setText(`c${n}.html`, page(`<h2>Part of the story ${n}</h2><p>Some text.</p>`));
    opf = opf.replace('</manifest>', `<item id="c${n}" href="c${n}.html" media-type="application/xhtml+xml"/></manifest>`).replace('</spine>', `<itemref idref="c${n}"/></spine>`);
  }
  epub.setText('content.opf', opf);
  const { chapters } = readerContent(packEpub(epub), intake.title);
  assert.deepEqual(chapters.slice(-3).map((c) => c.title), ['Part of the story 1', 'Part of the story 2', 'Part of the story 3']);
});

test('the free preview runs up to and including the introduction', () => {
  const ch = (title: string, paragraphs: number) => ({ title, content: Array.from({ length: paragraphs }, (_, i) => `Paragraph ${i + 1}.`) });
  const book = [ch('The Awakened Codex', 9), ch('Introduction', 37), ch('Chapter 1', 500), ch('Chapter 2', 300)];
  assert.deepEqual(previewChapters(book).map((c) => c.title), ['The Awakened Codex', 'Introduction']);
  assert.deepEqual(previewChapters([ch('Title page', 3), ch('Chapter 1', 40), ch('Chapter 2', 40)]).map((c) => c.title), ['Title page', 'Chapter 1'],
    'without an introduction, up to the first full chapter');
  assert.deepEqual(sampleChapters(book).map((c) => c.title), ['The Awakened Codex', 'Introduction']);
});

test('hardcopy links only point to Amazon and Lulu over https', () => {
  assert.equal(normalisePrintLink('amazon', 'https://amazon.com/dp/B01#x'), 'https://amazon.com/dp/B01');
  assert.equal(normalisePrintLink('amazon', 'https://amzn.eu/d/abc'), 'https://amzn.eu/d/abc');
  assert.equal(normalisePrintLink('lulu', ' '), null);
  for (const bad of ['https://amazon.com.evil.io/dp/1', 'https://evil.io/?u=amazon.com', 'javascript:alert(1)', 'http://amazon.com/dp/1', 'https://user:pw@amazon.com/dp/1']) {
    assert.throws(() => normalisePrintLink('amazon', bad), Error, bad);
  }
  assert.throws(() => normalisePrintLink('lulu', 'https://lulu.com.evil.io/x'));
});

test('book images over 4 MB are reduced in their own format so the reader can serve them', () => {
  const noise = new PNG({ width: 1300, height: 1300 });
  // xorshift32 noise does not compress, so the PNG really is over 4 MB.
  let seed = 2463534242;
  for (let i = 0; i < noise.data.length; i += 1) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; noise.data[i] = seed & 0xff; }
  const big = new Uint8Array(PNG.sync.write(noise));
  assert.ok(big.byteLength > 4 * 1024 * 1024, `fixture is ${big.byteLength} bytes`);
  const book = files(epub2(5));
  book['images/plate.png'] = big;
  book['content.opf'] = strToU8(strFromU8(book['content.opf']!).replace('</manifest>', '<item id="plate" href="images/plate.png" media-type="image/png"/></manifest>'));
  book['chapter1.html'] = strToU8(strFromU8(book['chapter1.html']!).replace('</body>', '<p><img src="images/plate.png" alt="A plate"/></p></body>'));
  const result = prepareEpub(zipSync(book), intake);
  assert.ok(result.report.rounds.flatMap((r) => r.changes).some((c) => c.rule === 'image-weight'), JSON.stringify(result.report.rounds));
  const plate = files(result.epub)['images/plate.png']!;
  assert.equal(plate[0], 0x89, 'still a PNG');
  assert.ok(plate.byteLength <= 4 * 1024 * 1024, `now ${plate.byteLength} bytes`);
  assert.ok(!result.report.findings.some((f) => f.rule === 'image-weight'));
  assert.equal(prepareEpub(result.epub, intake).report.rounds.length, 0, 'a second run changes nothing');
});

test('unsafe archive paths are rejected', () => {
  const evil = zipSync({ mimetype: strToU8('application/epub+zip'), '../escape.txt': strToU8('x') });
  assert.throws(() => unpackEpub(evil), /unsafe file path/);
});

test('print calculator matches KDP for a 600-page 6 × 9 white-paper paperback', () => {
  const spec = printCoverSpec('6x9', 'white', 600);
  assert.equal(spec.spineIn, 1.3512);
  assert.equal(spec.widthIn, 13.6012);
  assert.equal(spec.heightIn, 9.25);
  assert.equal(spec.gutterIn, 0.75);
  assert.equal(spec.problems.length, 0);
  assert.ok(printCoverSpec('6x9', 'cream', 800).problems.some((p) => /776/.test(p)));
  assert.ok(printCoverSpec('6x9', 'white', 600, 'hardcover').problems.some((p) => /550/.test(p)));
});

test('intake validation asks for what stores require', () => {
  const errors = validateIntake({ ...intake, description: 'short', copyrightYear: 1800, rightsConfirmed: false });
  assert.deepEqual(Object.keys(errors).sort(), ['copyrightYear', 'description', 'rightsConfirmed']);
  assert.match(validateIntake({ ...intake, wantsPrint: true, binding: 'paperback', trimSize: '6x9', paper: 'white', pageCount: 600, ebookIsbn: '9781326157951', printIsbn: '9781326157951' }).printIsbn!, /own ISBN/);
});

test('access policy for submission, reader and worker routes', () => {
  assert.equal(accessFor('POST', '/api/ebook-submissions'), 'reader');
  assert.equal(accessFor('PUT', '/api/ebook-submissions/0f8b8f5e-1111-4222-8333-944455556666/upload/3'), 'reader');
  assert.equal(accessFor('POST', '/api/ebook-submissions/0f8b8f5e-1111-4222-8333-944455556666/publish'), 'admin');
  assert.equal(accessFor('GET', '/api/ebook-prep/feedback'), 'admin');
  assert.equal(accessFor('GET', '/api/reader/catalog/atlas-ebook-12345678/content'), 'self-service', 'the route decides preview or full');
  assert.equal(accessFor('GET', '/api/reader/catalog/atlas-ebook-12345678/images/img-0001.png'), 'self-service');
  assert.equal(accessFor('GET', '/api/catalog/covers/atlas-ebook-12345678.jpg'), 'public');
  assert.equal(accessFor('POST', '/api/internal/ebook-checks/claim'), 'self-service');
  assert.equal(accessFor('PUT', '/api/ebook-submissions/0f8b8f5e-1111-4222-8333-944455556666/cover'), 'reader');
  assert.equal(accessFor('DELETE', '/api/ebook-submissions/0f8b8f5e-1111-4222-8333-944455556666/cover'), 'reader');
  assert.equal(accessFor('POST', '/api/ebook-submissions/0f8b8f5e-1111-4222-8333-944455556666/cover/enlarge'), 'reader');
  assert.equal(accessFor('POST', '/api/ebook-submissions/0f8b8f5e-1111-4222-8333-944455556666/reupload'), 'reader');
  assert.equal(accessFor('PUT', '/api/ebook-submissions/0f8b8f5e-1111-4222-8333-944455556666/print-links'), 'reader');
  assert.equal(accessFor('POST', '/api/ebook-submissions/0f8b8f5e-1111-4222-8333-944455556666/new-version'), 'reader');
  assert.equal(accessFor('POST', '/api/admin/catalog/import'), 'admin');
  assert.equal(accessFor('PUT', '/api/ebook-submissions/0f8b8f5e-1111-4222-8333-944455556666/price'), 'reader');
  assert.equal(accessFor('GET', '/api/ebook-submissions/0f8b8f5e-1111-4222-8333-944455556666/readiness'), 'reader');
  assert.equal(accessFor('GET', '/api/catalog/search'), 'public');
  assert.equal(accessFor('GET', '/api/healthz/ready'), 'public');
});

test('hardcopy help: step-by-step guides for Amazon KDP and Lulu, with official https help pages for both', async () => {
  const { AMAZON_PRINT_REQUIREMENTS, LULU_PRINT_REQUIREMENTS, HARDCOPY_HELP } = await import('@workspace/bookatlas-catalog/publishing');
  assert.ok(AMAZON_PRINT_REQUIREMENTS.length >= 10 && AMAZON_PRINT_REQUIREMENTS.every((r) => r.scope === 'amazon'));
  assert.ok(LULU_PRINT_REQUIREMENTS.length >= 10 && LULU_PRINT_REQUIREMENTS.every((r) => r.scope === 'lulu'));
  assert.equal(new Set([...AMAZON_PRINT_REQUIREMENTS, ...LULU_PRINT_REQUIREMENTS].map((r) => r.id)).size, AMAZON_PRINT_REQUIREMENTS.length + LULU_PRINT_REQUIREMENTS.length, 'ids are unique');
  for (const store of ['amazon', 'lulu'] as const) assert.ok(HARDCOPY_HELP.filter((h) => h.store === store).length >= 4, store);
  for (const h of HARDCOPY_HELP) {
    const url = new URL(h.href);
    assert.equal(url.protocol, 'https:');
    assert.match(url.hostname, h.store === 'amazon' ? /(^|\.)amazon\.com$/ : /(^|\.)lulu\.com$/);
  }
});
