import test from 'node:test';
import assert from 'node:assert/strict';
import { COVER_TO_FOLLOW, FREE_CLASSICS, RECOMMENDED_BOOKS, RECOMMENDED_WITHOUT_COVER, SCHOOL_BOOKS } from '@workspace/bookatlas-catalog';
import { SHELVES, matchesQuery } from '@workspace/bookatlas-catalog/query';

test('the MINESEC list: every copyrighted title once, listed (not sold), with the official class and price', () => {
  assert.equal(SCHOOL_BOOKS.length, 85);
  const ids = RECOMMENDED_BOOKS.map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length, 'no two recommended books share an address');
  for (const b of SCHOOL_BOOKS) {
    assert.match(b.id, /^rec-[a-z0-9-]{1,60}$/);
    assert.equal(b.availability, 'elsewhere');
    assert.equal(b.price, 0);
    assert.ok(!b.hasReaderContent, 'their text is not hosted');
    assert.match(b.synopsis, /MINESEC textbook list for 2024\/2025: .+ Official price: [\d ]+ FCFA/);
    assert.ok(b.elsewhere?.publisherName);
  }
  const hosted = FREE_CLASSICS.filter((c) => c.list === 'school').map((c) => c.title);
  assert.equal(hosted.length, 7);
  for (const title of ['Silas Marner', 'Hamlet', 'Hard Times']) assert.ok(!SCHOOL_BOOKS.some((b) => b.title.startsWith(title)), `${title} is a free classic`);
});

test('books without a real cover are not listed in the store (owner request 2026-12-29)', () => {
  assert.ok(!RECOMMENDED_BOOKS.some((b) => !b.coverImage || b.coverImage === COVER_TO_FOLLOW), 'every listed book has a cover');
  assert.equal(RECOMMENDED_WITHOUT_COVER.length, 85, 'the MINESEC books wait for their covers');
});

test('school books have their own shelf and stay off the recommended reading shelf', () => {
  const book = SCHOOL_BOOKS[0]!;
  assert.equal(matchesQuery(book, SHELVES.school), true);
  assert.equal(matchesQuery(book, SHELVES.recommended), false);
  assert.equal(matchesQuery(RECOMMENDED_BOOKS[0]!, SHELVES.recommended), true);
});

test('nursery and primary books: listed with their own cover and a MeetLearn link, on the school shelf', async () => {
  const { PRIMARY_SCHOOL_BOOKS, MEETLEARN_URL } = await import('@workspace/bookatlas-catalog');
  const { existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  assert.equal(PRIMARY_SCHOOL_BOOKS.length, 89);
  const publicDir = join(import.meta.dirname, '../../../../bookatlas/public');
  for (const b of PRIMARY_SCHOOL_BOOKS) {
    assert.equal(b.availability, 'elsewhere');
    assert.equal(b.elsewhere?.website, MEETLEARN_URL);
    assert.match(b.coverImage, /^\/covers\/school\/meetlearn-\d+\.jpg$/);
    assert.ok(existsSync(join(publicDir, b.coverImage)), `${b.title}: cover file present`);
    assert.equal(matchesQuery(b, SHELVES.school), true);
  }
});
