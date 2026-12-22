import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Book } from '@workspace/bookatlas-catalog/types';
import { kitBook, socialKitAccess, socialKitMode } from './socialKit.js';

test('social kit: off by default, administrators can test it, "on" opens it to every author', () => {
  assert.equal(socialKitMode(undefined), 'off');
  assert.equal(socialKitMode(' ON '), 'on');
  assert.equal(socialKitMode('paid'), 'paid');
  assert.equal(socialKitMode('yes'), 'off');
  assert.deepEqual(socialKitAccess({ role: 'admin' }, 'off'), { enabled: true, mode: 'off', reason: 'admin' });
  assert.deepEqual(socialKitAccess({ role: 'reader' }, 'off'), { enabled: false, mode: 'off', reason: 'off' });
  assert.deepEqual(socialKitAccess({ role: 'reader' }, 'on'), { enabled: true, mode: 'on', reason: 'everyone' });
  assert.equal(socialKitAccess(null, 'on').enabled, false);
  // Until paying for it is built, "paid" keeps it to administrators.
  assert.deepEqual(socialKitAccess({ role: 'reader' }, 'paid'), { enabled: false, mode: 'paid', reason: 'not-paid' });
});

test('social kit: a book gives only what its public page shows, and only the site\'s own cover', () => {
  const base = { id: 'atlas-ebook-1', title: 'T', author: 'A', coverImage: '/api/catalog/covers/atlas-ebook-1.jpg', synopsis: `${'Long text '.repeat(100)}end.`, price: 3, genres: ['a', 'b', 'c', 'd', 'e'], language: 'English', format: 'ebook' } as unknown as Book;
  const k = kitBook(base);
  assert.equal(k.coverImage, '/api/catalog/covers/atlas-ebook-1.jpg');
  assert.ok(k.synopsis.length <= 600 && k.synopsis.endsWith('…'));
  assert.equal(k.genres.length, 4);
  assert.equal(k.audiobook, false);
  assert.equal(kitBook({ ...base, coverImage: 'https://images.unsplash.com/x.jpg' }).coverImage, '');
  assert.equal(kitBook({ ...base, audioPrice: 2.49 }).audiobook, true);
  assert.deepEqual(Object.keys(k).sort(), ['audiobook', 'author', 'coverImage', 'genres', 'id', 'language', 'price', 'synopsis', 'title']);
});
