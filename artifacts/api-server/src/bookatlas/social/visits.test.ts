import { test } from 'node:test';
import assert from 'node:assert/strict';
import { channelOf, countVisit, resetVisitMemory, summarise, visitsFor } from './visits.js';
import { accessFor } from '../../auth/policy.js';

test('social visits: which app a shared link came from', () => {
  assert.equal(channelOf('author', 'instagram'), 'instagram');
  assert.equal(channelOf('author', undefined), 'link');
  assert.equal(channelOf('author', ''), 'link');
  assert.equal(channelOf('author', 'myspace'), null);
  assert.equal(channelOf('author', 'readers'), null);
  assert.equal(channelOf('share', 'x'), 'readers');
  assert.equal(channelOf('quote', undefined), 'readers');
  assert.equal(channelOf('ads', 'x'), null);
  assert.equal(channelOf(undefined, 'x'), null);
});

test('social visits: 30 days per book, apps most first, empty days as 0', () => {
  const now = new Date('2026-12-22T10:00:00Z');
  const rows = [
    { book_id: 'b1', channel: 'instagram', day: '2026-12-22', visits: 5 },
    { book_id: 'b1', channel: 'instagram', day: '2026-12-01', visits: 2 },
    { book_id: 'b1', channel: 'x', day: '2026-12-20', visits: 3 },
    { book_id: 'b1', channel: 'x', day: '2026-11-22', visits: 99 }, // 31 days ago: left out
    { book_id: 'b1', channel: 'bogus', day: '2026-12-22', visits: 50 },
    { book_id: 'b2', channel: 'link', day: '2026-12-22', visits: 1 },
  ];
  const s = summarise(rows, ['b1', 'b3'], now);
  assert.equal(s.b1!.total, 10);
  assert.deepEqual(s.b1!.channels, [{ channel: 'instagram', visits: 7 }, { channel: 'x', visits: 3 }]);
  assert.equal(s.b1!.days.length, 30);
  assert.deepEqual(s.b1!.days[0], { day: '2026-11-23', visits: 0 });
  assert.deepEqual(s.b1!.days[29], { day: '2026-12-22', visits: 5 });
  assert.deepEqual(s.b3, { total: 0, channels: [], days: s.b3!.days });
  assert.equal(s.b2, undefined);
});

test('social visits: counted and read back without a database', async () => {
  resetVisitMemory();
  const now = new Date('2026-12-22T10:00:00Z');
  assert.equal(await countVisit('atlas-ebook-1', 'facebook', now), true);
  await countVisit('atlas-ebook-1', 'facebook', now);
  await countVisit('atlas-ebook-1', 'whatsapp', now);
  assert.equal(await countVisit('../etc', 'facebook', now), false);
  const v = await visitsFor(['atlas-ebook-1'], now);
  assert.equal(v!['atlas-ebook-1']!.total, 3);
  assert.deepEqual(v!['atlas-ebook-1']!.channels[0], { channel: 'facebook', visits: 2 });
  assert.deepEqual(await visitsFor([], now), {});
  resetVisitMemory();
});

test('social visits: only the counting route is public', () => {
  assert.equal(accessFor('POST', '/api/social/visits'), 'public');
  assert.equal(accessFor('GET', '/api/social/visits'), 'admin');
  assert.equal(accessFor('GET', '/api/author/social-kit'), 'reader');
});

test('social visits: the routes count a real book once per request and show it to an administrator', async () => {
  const express = (await import('express')).default;
  const { mountSocialKit } = await import('./routes.js');
  resetVisitMemory();
  const app = express();
  app.use((req, _res, next) => { if (req.headers['x-test-admin']) req.bookatlasIdentity = { id: 'admin-1', role: 'admin' } as never; next(); });
  mountSocialKit(app, { get: async (id: string) => (id === 'atlas-ebook-1' ? ({ id } as never) : null) });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = (body: unknown) => fetch(`${base}/api/social/visits`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    assert.equal((await post({ bookId: 'atlas-ebook-1', via: 'author', ch: 'tiktok' })).status, 204);
    assert.equal((await post({ bookId: 'atlas-ebook-1', via: 'author', ch: 'nope' })).status, 400);
    assert.equal((await post({ bookId: 'atlas-ebook-9', via: 'author', ch: 'x' })).status, 404);
    assert.equal((await fetch(`${base}/api/author/social-kit`)).status, 401);
    const kit = await (await fetch(`${base}/api/author/social-kit`, { headers: { 'x-test-admin': '1' } })).json() as { enabled: boolean; books: unknown[]; visits: unknown };
    assert.equal(kit.enabled, true);
    assert.deepEqual(kit.books, []); // no published submission of their own in this test
    const v = await visitsFor(['atlas-ebook-1']);
    assert.deepEqual(v!['atlas-ebook-1']!.channels, [{ channel: 'tiktok', visits: 1 }]);
  } finally { server.close(); resetVisitMemory(); }
});
