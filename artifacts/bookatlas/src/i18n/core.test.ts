import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDate, formatPrice, pickStartLang, setCurrentLang, setDictionary, t, tn, translate } from './core';

test('English is the key; Dutch and French come from the files, with the values filled in', () => {
  setDictionary('nl', { 'Add to cart': 'In winkelwagen', '{count} in your cart': '{count} in uw winkelwagen', 'menu::Close': 'Sluiten' });
  assert.equal(translate('Add to cart', undefined, 'en'), 'Add to cart');
  assert.equal(translate('Add to cart', undefined, 'nl'), 'In winkelwagen');
  assert.equal(translate('{count} in your cart', { count: 3 }, 'nl'), '3 in uw winkelwagen');
  assert.equal(translate('menu::Close', undefined, 'en'), 'Close', 'the context is not shown');
  assert.equal(translate('Not translated yet', undefined, 'nl'), 'Not translated yet', 'falls back to English');
  setCurrentLang('nl'); assert.equal(t('Add to cart'), 'In winkelwagen'); setCurrentLang('en');
});

test('plurals follow each language (French: 0 and 1 are singular)', () => {
  setDictionary('fr', { '{n} book|{n} books': '{n} livre|{n} livres' });
  setDictionary('nl', { '{n} book|{n} books': '{n} boek|{n} boeken' });
  assert.equal(tn(1, '{n} book', '{n} books', undefined, 'en'), '1 book');
  assert.equal(tn(0, '{n} book', '{n} books', undefined, 'en'), '0 books');
  assert.equal(tn(0, '{n} book', '{n} books', undefined, 'fr'), '0 livre');
  assert.equal(tn(2, '{n} book', '{n} books', undefined, 'fr'), '2 livres');
  assert.equal(tn(0, '{n} book', '{n} books', undefined, 'nl'), '0 boeken');
});

test('prices and dates are written the local way', () => {
  assert.equal(formatPrice(9.99, 'en'), '€9.99');
  assert.match(formatPrice(9.99, 'nl'), /^€\s9,99$/);
  assert.match(formatPrice(9.99, 'fr'), /^9,99\s€$/);
  assert.match(formatDate('2026-11-29T12:00:00Z', undefined, 'fr'), /29 nov\. 2026/);
});

test('start language: the address first, then the saved choice; the browser only once released', () => {
  assert.equal(pickStartLang({ search: '?lang=fr', saved: 'nl', browser: ['nl-NL'] }), 'fr');
  assert.equal(pickStartLang({ search: '', saved: 'nl', browser: [] }), 'nl');
  assert.equal(pickStartLang({ search: '', saved: null, browser: ['nl-BE'], released: false }), 'en');
  assert.equal(pickStartLang({ search: '', saved: null, browser: ['fr-BE', 'en'], released: true }), 'fr');
  assert.equal(pickStartLang({ search: '?lang=de', saved: 'xx', browser: ['de'], released: true }), 'en');
});
