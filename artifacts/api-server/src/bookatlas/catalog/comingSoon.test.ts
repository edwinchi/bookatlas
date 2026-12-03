import test from 'node:test';
import assert from 'node:assert/strict';
import { COMING_SOON_AUTHOR, INITIAL_BOOKS, NEW_TITLE_IDS, isComingSoon, renameInText } from '@workspace/bookatlas-catalog';

test('every catalogue title is coming soon by Apehgong Edwin Chi, with nothing invented left', () => {
  assert.ok(INITIAL_BOOKS.length >= 25);
  for (const b of INITIAL_BOOKS) {
    assert.ok(isComingSoon(b), b.id);
    assert.equal(b.author, COMING_SOON_AUTHOR);
    assert.deepEqual([b.isSample, b.isBestseller, b.isDeal, b.isBookatlasPlus, b.rating, b.reviewCount, b.reviews.length, b.narrator, b.editorialReview, b.isbn, b.publisher, b.authorBio],
      [false, false, false, false, 0, 0, 0, undefined, '', '', '', ''], b.id);
    assert.equal(b.originalPrice, b.price, `${b.id}: no struck-through price`);
  }
  assert.ok(INITIAL_BOOKS.some((b) => b.id === NEW_TITLE_IDS[0] && b.title === 'The Palm Wine Prophet of Awing' && b.sampleChapters.length === 8));
});

test('synopses name Apehgong Edwin Chi instead of the former fictional authors; names in the subject stay', () => {
  const synopses = INITIAL_BOOKS.map((b) => b.synopsis).join('\n');
  for (const former of ['Asante-Boateng', 'Professor Diop', 'Oladipo', 'Malik Vance', 'Baptiste', 'Davis', 'Lindqvist', 'De Vries', 'Brooks', 'Rossi', 'Heemskerck', 'Thorne', 'Master Heru']) {
    assert.ok(!synopses.includes(former), former);
  }
  assert.equal(renameInText('Master Heru decodes the Eye of Heru.', 'Master Heru Ankh-Ra'), 'Apehgong Edwin Chi decodes the Eye of Heru.');
  assert.equal(renameInText('Brooks translates Seneca and Aurelius.', 'Marcus Aurelius Brooks'), 'Apehgong Edwin Chi translates Seneca and Aurelius.');
  assert.ok(!/(Professor|Prof.|Dr.|Master|Chancellor) Apehgong/.test(synopses), 'no title before the name');
  assert.equal(renameInText('Vaults, Professor Rossi unveils.', 'Prof. Matteo Rossi'), 'Vaults, Apehgong Edwin Chi unveils.');
  assert.equal(renameInText('By night. Dr. Apehgong Edwin Chi presents.', COMING_SOON_AUTHOR), 'By night. Apehgong Edwin Chi presents.');
  assert.equal(isComingSoon({ author: COMING_SOON_AUTHOR, availability: 'listed', isSample: false, synopsis: 'Professor Apehgong Edwin Chi unveils.' }), false, 'a stored record with a title is converted again');
  assert.equal(renameInText('De Vries breaks it down.', 'Hendrik de Vries'), 'Apehgong Edwin Chi breaks it down.');
});
