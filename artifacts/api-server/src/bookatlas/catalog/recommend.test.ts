import test from 'node:test';
import assert from 'node:assert/strict';
import { GENRES, RECOMMENDED_BOOKS } from '@workspace/bookatlas-catalog';
import { amazonLink, isbn10, recommendationFrom, suggestCategory, RecommendationError } from './recommend.js';

const categories = GENRES.filter((g) => g !== 'All Genres');
const good = {
  title: 'The Book of Coming Forth by Day', author: 'E. A. Wallis Budge (translator)', category: 'Consciousness & Ancient Wisdom',
  description: 'The Egyptian Book of the Dead, in Budge’s translation of the Papyrus of Ani.', coverImage: 'https://covers.openlibrary.org/b/id/7647063-L.jpg',
  amazon: 'https://www.amazon.com/dp/0140455507',
};

test('Amazon book pages use the ISBN-10', () => {
  assert.equal(isbn10('9780140455502'), '0140455507');
  assert.equal(isbn10('9780806505916'), '0806505915', 'the Citadel edition, as Open Library lists it');
  assert.equal(amazonLink('978-0-14-045550-2'), 'https://www.amazon.com/dp/0140455507');
  assert.equal(isbn10('9791234567896'), null, '979 numbers have no ISBN-10');
});

test('the category is suggested from the subjects', () => {
  assert.equal(suggestCategory('The Book of the Dead Egyptian religion'), 'Consciousness & Ancient Wisdom');
  assert.equal(suggestCategory('Things Fall Apart Nigeria fiction'), 'African Literature & Classics');
  assert.equal(suggestCategory('Something unknown'), 'Non-Fiction & Essays');
});

test('a recommendation needs a store category, an https cover and at least one https link', () => {
  const book = recommendationFrom(good, categories);
  assert.equal(book.id, 'rec-the-book-of-coming-forth-by-day');
  assert.equal(book.availability, 'elsewhere');
  assert.deepEqual(book.elsewhere, { amazon: 'https://www.amazon.com/dp/0140455507' });
  assert.equal(book.price, 0);
  assert.throws(() => recommendationFrom({ ...good, category: 'Made up' }, categories), RecommendationError);
  assert.throws(() => recommendationFrom({ ...good, coverImage: 'http://example.com/c.jpg' }, categories), /https/);
  assert.throws(() => recommendationFrom({ ...good, amazon: 'javascript:alert(1)' }, categories), /https/);
  assert.throws(() => recommendationFrom({ ...good, amazon: '' }, categories), /at least one link/);
});

test('the first recommendation: the Book of Coming Forth by Day with Amazon and Project Gutenberg links', () => {
  const b = RECOMMENDED_BOOKS.find((x) => x.id === 'rec-the-book-of-coming-forth-by-day')!;
  assert.ok(b && b.availability === 'elsewhere' && categories.includes(b.primaryGenre));
  assert.equal(b.elsewhere?.amazon, 'https://www.amazon.com/dp/0140455507');
  assert.equal(b.elsewhere?.ebook, 'https://www.gutenberg.org/ebooks/7145');
});
