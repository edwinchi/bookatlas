// Front cover to back cover (owner checklist 2026-12-30). Prices follow Amazon's own tables, read that day.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { SubmissionIntake } from '@workspace/bookatlas-catalog/publishing';
import { backCoverText, bookProduction, descriptionHtml, keywordProblems, priceTable } from './bookProduction.js';

const intake: SubmissionIntake = {
  title: 'The Quiet Field', subtitle: 'A Guide', author: 'Ada Writer', language: 'English',
  description: `What if silence could teach? ${'This guide shows a simple daily practice that anyone can begin today. '.repeat(6)}\n\n• Ten short exercises\n• A plan for thirty days`,
  categories: [], keywords: ['silence practice', 'free book'], copyrightHolder: 'Field Press', copyrightYear: 2026, price: 9.99,
  rightsConfirmed: true, aiContent: 'none', wantsPrint: true, binding: 'paperback', trimSize: '6x9', paper: 'white', pageCount: 300,
};
const prose = (n: number) => Array.from({ length: n }, (_, i) => `Paragraph ${i} of calm and even prose that goes on for a while without any trouble at all.`);
const run = (chapters: Parameters<typeof bookProduction>[2], extra: Partial<SubmissionIntake> = {}, otherBooks: string[] = []) =>
  bookProduction({ ...intake, ...extra }, null, chapters, { subjects: ['Body, Mind & Spirit > Mindfulness & Meditation'], copyright: 'Copyright © 2026 Field Press.', otherBooks });
const status = (p: ReturnType<typeof run>, label: string) => p.sections.flatMap((s) => s.items).find((i) => i.label === label)?.status;

test('a bare manuscript: missing pages are flagged and drafted, nothing is invented', () => {
  const p = run([{ title: 'Notes on this edition', content: ['Written slowly.', 'ISBN 978-0-306-40615-7'] }, { title: 'One', content: prose(60) }, { title: 'Two', content: prose(60) }], {}, ['The Loud Field']);
  assert.deepEqual(p.sections.map((s) => s.id), ['frontCover', 'frontMatter', 'body', 'backMatter', 'backCover', 'distribution']);
  assert.equal(status(p, 'Title page'), 'fix');
  assert.equal(status(p, 'Copyright notice'), 'fix');
  assert.equal(status(p, 'Title and subtitle the same everywhere'), 'fix');
  const draft = (id: string) => p.drafts.find((d) => d.id === id)?.text;
  assert.match(draft('title-page')!, /^The Quiet Field\nA Guide\n\nAda Writer/);
  assert.match(draft('invitation')!, /honest review/);
  assert.match(draft('also-by')!, /The Loud Field/);
  assert.equal(draft('about'), undefined, 'no biography was given, so none is written');
  assert.doesNotMatch(draft('keywords')!, /free book/);
});

test('a finished book: front and back matter are recognised', () => {
  const p = run([
    { title: 'The Quiet Field', content: ['The Quiet Field: A Guide', 'Ada Writer', 'Copyright © 2026 Field Press. All rights reserved.', 'First edition 2026', 'Field Press, Utrecht, https://field.example.com hello@field.example.com', 'Cover design by B. Painter', 'This book is not a substitute for medical advice.'] },
    { title: 'Foreword', content: ['Short.'] }, { title: 'Introduction', content: ['Short.'] },
    ...['One', 'Two', 'Three'].map((title) => ({ title, content: prose(60) })),
    { title: 'Epilogue', content: ['The end. Please leave a review.', 'Also by Ada Writer: nothing yet.'] }, { title: 'About the Author', content: ['Ada writes.'] },
  ]);
  for (const label of ['Title page', 'Copyright notice', 'Publisher, website and email', 'Edition line', 'Disclaimer', 'Credits', 'Foreword, preface and introduction in order', 'Conclusion, epilogue or afterword', 'Invitation to review and stay in touch', 'About the author']) assert.equal(status(p, label), 'ok', label);
  assert.equal(status(p, 'Title and subtitle the same everywhere'), 'manual', 'the cover itself is compared by eye');
});

test('one ISBN for several formats is a mistake; the barcode zone and the wrap come from the print sizes', () => {
  const p = run([{ title: 'Copyright', content: ['ISBN 978-0-306-40615-7'] }, { title: 'One', content: prose(60) }]);
  assert.equal(status(p, 'A separate ISBN for each format'), 'fix');
  assert.match(p.sections[4]!.items.at(-1)!.detail, /2 × 1\.2 in/);
  assert.match(p.sections[0]!.items.find((i) => i.label.startsWith('Full wrap'))!.detail, /12\.9256 × 9\.25 in/);
});

test('printing cost, lowest price and royalty follow Amazon’s tables', () => {
  const [usd, eur, gbp] = priceTable(intake);
  assert.deepEqual([usd!.print!.cost, eur!.print!.cost, gbp!.print!.cost], [4.6, 4.35, 3.85]);
  assert.equal(usd!.print!.minimum, 9.2, '50% royalty below $9.99');
  assert.equal(usd!.ebookRoyalty, 6.89, '70% after 15 cents delivery');
  const long = priceTable({ ...intake, trimSize: '8.5x11', pageCount: 564 })[0]!.print!;
  assert.equal(long.cost, 10.59, 'large format costs more per page');
  assert.equal(long.minimum, 17.65);
  assert.ok(long.royalty > 0);
  assert.equal(priceTable({ ...intake, binding: 'hardcover' })[0]!.print, undefined);
});

test('the Amazon description uses supported tags only and escapes the rest', () => {
  const out = descriptionHtml('Bold & new <idea>. More follows here.\n\nSecond part.\n\n• One\n• Two');
  assert.equal(out, '<p><b>Bold &amp; new &lt;idea&gt;.</b></p>\n<p>More follows here.</p>\n<p>Second part.</p>\n<ul><li>One</li><li>Two</li></ul>');
  const cover = backCoverText(intake);
  assert.equal(cover.headline, 'What if silence could teach?');
  assert.deepEqual(cover.bullets, ['Ten short exercises', 'A plan for thirty days']);
  assert.deepEqual(keywordProblems(['silence practice', 'free book', 'Ada Writer', 'x'.repeat(51)], intake).length, 3);
});

// Found by the review before release, 2026-12-30.
test('lowest print price pays the printing, large files use the better royalty, sentences keep prices and addresses whole', () => {
  const [usd] = priceTable({ ...intake, trimSize: '6x9', pageCount: 340 });
  assert.equal(usd!.print!.cost, 5.08);
  assert.equal(usd!.print!.minimum, 9.99, '8.47 would pay only 50%, less than the printing');
  assert.equal(priceTable({ ...intake, price: 4.99 }, 40)[0]!.ebookRoyalty, 1.75, '35% without a delivery fee');
  assert.equal(descriptionHtml('Dr. Field earned $9.99 & 3.5 million at booksatlas.app in the U.S. market. Then she wrote it down.'),
    '<p><b>Dr. Field earned $9.99 &amp; 3.5 million at booksatlas.app in the U.S. market.</b></p>\n<p>Then she wrote it down.</p>');
});
