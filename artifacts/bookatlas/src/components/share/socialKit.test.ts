import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORMS, POST_FORMATS, X_LIMIT, caption, containIn, hashtags, hook, kitLink, postFileName, postLayout, postUrl, xLength, type SocialKitBook } from './socialKit';

const book: SocialKitBook = {
  id: 'atlas-ebook-1234abcd', title: 'The Coming Light', author: 'Ada Writer', coverImage: '/api/catalog/covers/atlas-ebook-1234abcd.jpg',
  synopsis: 'A village wakes to a sky that will not darken. Ada follows the light to its source. Then the river turns.',
  price: 4.99, genres: ['Literary Fiction', 'Sci-Fi & Fantasy', 'Young Adult'], language: 'English', audiobook: false,
};

test('social kit: a link per app, and the right caption for each app', () => {
  assert.equal(kitLink(book.id, 'instagram'), 'https://booksatlas.app/books/atlas-ebook-1234abcd?via=author&ch=instagram');
  for (const p of PLATFORMS) {
    const c = caption(book, p.id, 'new');
    assert.match(c, /The Coming Light/, p.id);
    if (p.links) assert.ok(c.includes(kitLink(book.id, p.id)), `${p.id}: has its own link`);
    else { assert.ok(!c.includes('https://'), `${p.id}: no link that cannot be opened`); assert.match(c, /bio/); }
  }
  assert.ok(xLength(caption(book, 'x', 'new')) <= X_LIMIT);
  assert.match(caption(book, 'instagram', 'new'), /#LiteraryFiction #SciFiFantasy #YoungAdult #NewBook #IndieAuthor #BooksAtlas/);
  assert.ok(!caption(book, 'whatsapp', 'new').includes('#'), 'no hashtags in a chat');
  assert.match(caption(book, 'facebook', 'audio'), /now an audiobook/);
  assert.match(caption(book, 'facebook', 'preview'), /first pages/);
  // A long synopsis keeps the X post within 280 characters.
  const long = { ...book, title: 'A'.repeat(120), synopsis: `${'word '.repeat(80)}.` };
  assert.ok(xLength(caption(long, 'x', 'new')) <= X_LIMIT);
});

test('social kit: hashtags, the first sentence and X lengths', () => {
  assert.deepEqual(hashtags({ genres: ['Self-Help', 'self help'], audiobook: true }, 'audio', 4), ['#SelfHelp', '#Audiobook', '#IndieAuthor', '#BooksAtlas']);
  assert.equal(hashtags(book, 'new', 0).length, 0);
  assert.equal(hook(book.synopsis), 'A village wakes to a sky that will not darken.');
  assert.equal(hook(''), '');
  assert.ok(hook('x '.repeat(200), 60).length <= 60);
  assert.equal(xLength('Hi https://booksatlas.app/books/a-very-long-address?via=author'), 3 + 23);
});

test('social kit: app addresses', () => {
  const link = kitLink(book.id, 'facebook');
  assert.equal(postUrl('facebook', 'x', link), `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`);
  assert.ok(postUrl('x', 'Hi & bye', link)!.startsWith('https://x.com/intent/post?text=Hi%20%26%20bye'));
  assert.ok(postUrl('linkedin', '', link)!.includes(encodeURIComponent(link)));
  assert.ok(postUrl('whatsapp', 'Hi', link)!.startsWith('https://wa.me/?text='));
  assert.equal(postUrl('instagram', 'Hi', link), null);
  assert.equal(postUrl('tiktok', 'Hi', link), null);
});

test('social kit: every picture keeps the cover and text inside it, and covers are never cropped', () => {
  for (const f of POST_FORMATS) {
    const L = postLayout(f.id);
    assert.equal(L.w, f.w); assert.equal(L.h, f.h);
    for (const b of [L.cover, L.text]) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= L.w && b.y + b.h <= L.h, `${f.id}: inside`);
    assert.ok(Math.abs(L.cover.w / L.cover.h - 2 / 3) < 0.01, `${f.id}: 2:3 cover`);
    assert.ok(L.footerY < L.h - 30, `${f.id}: footer inside`);
    if (L.align === 'left') assert.ok(L.text.x >= L.cover.x + L.cover.w, `${f.id}: text beside the cover`);
    else assert.ok(L.text.y >= L.cover.y + L.cover.h, `${f.id}: text under the cover`);
  }
  const box = { x: 0, y: 0, w: 400, h: 600 };
  assert.deepEqual(containIn(box, 1600, 2400), box);
  assert.deepEqual(containIn(box, 1000, 1000), { x: 0, y: 100, w: 400, h: 400 });
  assert.deepEqual(containIn(box, 0, 0), box);
  assert.equal(postFileName({ title: 'Él & the Night!' }, 'story'), 'el-the-night-story.png');
});

test('social kit: share marks in the address are read once and then removed', async () => {
  const { sharedVisit, withoutShareMarks } = await import('./socialKit');
  assert.deepEqual(sharedVisit('?via=author&ch=instagram'), { via: 'author', ch: 'instagram' });
  assert.deepEqual(sharedVisit('?via=share'), { via: 'share' });
  assert.equal(sharedVisit('?via=ads&ch=x'), null);
  assert.equal(sharedVisit(''), null);
  assert.equal(withoutShareMarks('?via=author&ch=x'), '');
  assert.equal(withoutShareMarks('?lang=fr&via=author&ch=x'), '?lang=fr');
});
