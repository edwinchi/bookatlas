import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewRequestMailto } from './reviewRequest';

test('a bundle order gets the Dutch review request with the review link', () => {
  const href = reviewRequestMailto({ name: 'Anneke de Vries', email: 'a@example.com', title: 'De Zee', bundle: 'nl-launch' });
  assert.ok(href.startsWith('mailto:a@example.com?subject='));
  const body = decodeURIComponent(href.split('&body=')[1]!);
  assert.match(body, /^Beste Anneke,/);
  assert.match(body, /“De Zee” nu als luisterboek/);
  assert.match(body, /https:\/\/booksatlas\.app\/nl#enquiry-review/);
  assert.match(body, /Zonder uw toestemming publiceren wij niets/);
});

test('other audiobook orders get the English request', () => {
  const body = decodeURIComponent(reviewRequestMailto({ name: 'Kofi', email: 'k@example.com', title: '', voice: 'bf_emma' }).split('&body=')[1]!);
  assert.match(body, /^Dear Kofi,/);
  assert.match(body, /your book is now on BooksAtlas/);
});
