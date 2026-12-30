import test from 'node:test';
import assert from 'node:assert/strict';
import { AUDIO_BUNDLES, CLASSIC_AUDIO_PRICE, FREE_CLASSICS, FREE_CLASSICS_GENRE, OLD_CLASSIC_AUDIO_PRICE, classicAudioPrice, classicAudioPriceFor } from '@workspace/bookatlas-catalog';
import { classicBookId } from '../ebookPrep/classics.js';
import { withClassicPrices } from './service.js';

test('free classic audiobooks are priced by length: from €3.69, one euro more per 100 pages, at most €9.99', () => {
  assert.equal(CLASSIC_AUDIO_PRICE, 3.69);
  assert.equal(classicAudioPrice(0), 3.69);
  assert.equal(classicAudioPrice(7_497), 3.69, 'As a Man Thinketh');
  assert.equal(classicAudioPrice(25_000), 3.69, '100 pages');
  assert.equal(classicAudioPrice(25_001), 4.69);
  assert.equal(classicAudioPrice(50_001), 5.69);
  assert.equal(classicAudioPrice(75_001), 6.69);
  assert.equal(classicAudioPrice(137_810), 7.99, 'Self-Help');
  assert.equal(classicAudioPrice(150_001), 9.99);
  assert.equal(classicAudioPrice(2_000_000), 9.99);
  assert.equal(classicAudioPrice(Number.NaN), 3.69);
  assert.equal(classicAudioPriceFor(null, 848), 7.99, 'from listening time when the word count is unknown');
  assert.equal(classicAudioPriceFor(60_000, 10), 5.69, 'the word count wins');
});

test('classics at the old flat €2.49 get their length price once; other prices and other books stay', () => {
  const classic = (id: string, audioPrice: number | undefined, minutes: number | undefined) =>
    ({ id, genres: [FREE_CLASSICS_GENRE], audioPrice, audioDurationMinutes: minutes });
  const books = [
    classic('self-help', OLD_CLASSIC_AUDIO_PRICE, 848),
    classic('short', OLD_CLASSIC_AUDIO_PRICE, 48),
    classic('owner-priced', 5, 848),
    classic('not-narrated', undefined, undefined),
    { id: 'author-book', genres: ['Fiction'], audioPrice: OLD_CLASSIC_AUDIO_PRICE, audioDurationMinutes: 600 },
  ];
  const { books: out, changed } = withClassicPrices(books);
  assert.deepEqual(changed.map((b) => b.id), ['self-help', 'short']);
  assert.deepEqual(out.map((b) => b.audioPrice), [7.99, 3.69, 5, undefined, OLD_CLASSIC_AUDIO_PRICE]);
  assert.equal(withClassicPrices(out).changed.length, 0, 'nothing changes the second time');
});

test('the Ten Great Classics bundle: ten free classics for €19.99, ids match their Project Gutenberg numbers', () => {
  const ten = AUDIO_BUNDLES.find((b) => b.id === 'bundle-ten-great-classics')!;
  assert.equal(ten.price, 19.99);
  assert.equal(ten.books.length, 10);
  for (const b of ten.books) {
    assert.equal(b.id, classicBookId(b.gutenberg), b.title);
    assert.ok(FREE_CLASSICS.some((c) => c.gutenberg === b.gutenberg), `${b.title} is a free classic`);
  }
  assert.ok(ten.price < ten.books.length * CLASSIC_AUDIO_PRICE, 'cheaper than ten of the shortest bought one by one');
});
