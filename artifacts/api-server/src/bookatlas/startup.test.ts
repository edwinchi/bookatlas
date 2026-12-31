import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Identity } from '../auth/policy.js';

/**
 * The real application against a pretend database that writes down every request (2026-12-31). Each new server instance
 * used to read all books with their chapters before it answered anything; bursts of visitors then stopped the database.
 */
process.env.SUPABASE_URL = 'https://db.test.invalid';
process.env.BOOKATLAS_SUPABASE_KEY_MODE = 'service_role';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.SESSION_SECRET ||= 'test-session-secret-for-startup';

const realFetch = globalThis.fetch;
let asked: { method: string; table: string; query: string; body: unknown }[] = [];
let down = false;
const BOOK = { id: 'atlas-ebook-0000abcd', title: 'Stored book', author: 'A', primaryGenre: 'Fiction', genres: ['Fiction'], price: 5, format: 'ebook', synopsis: 's', isBookatlasPlus: false, sampleChapters: [{ title: 'One', content: 'Text' }] };
const rows: Record<string, Record<string, unknown>[]> = {
  bookatlas_books: [{ id: BOOK.id, data: BOOK, card: BOOK }],
  bookatlas_registered_users: [{ email: 'known@example.com', name: 'Known', registered_at: 1000, last_active: 2000, reading_streak: 7, books_read: 3 }],
  bookatlas_subscribers: [{ email: 'known@example.com', name: 'Known', tier: 'member_subscriber', status: 'subscribed', subscribed_at: 1000, tags: [], source: 'x', unsubscribe_token: 't', emails_received_count: 4 }],
  bookatlas_categories: [{ name: 'Stored category' }],
};
globalThis.fetch = (async (input: Request | string | URL, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  // No test may reach the internet (the catalogue check would copy real covers).
  if (url.hostname !== 'db.test.invalid') throw new Error(`No network in this test: ${url.hostname}`);
  const table = url.pathname.split('/').at(-1)!;
  const method = init?.method ?? 'GET';
  asked.push({ method, table, query: url.search, body: init?.body ? JSON.parse(String(init.body)) : null });
  if (down) throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  if (method !== 'GET') return new Response(null, { status: 201 });
  const email = url.searchParams.get('email')?.replace(/^eq\./, '');
  const found = (rows[table] ?? []).filter((r) => !email || r.email === email);
  return new Response(JSON.stringify(found), { status: 200, headers: { 'content-type': 'application/json', 'content-range': `0-${found.length}/${found.length}` } });
}) as typeof fetch;

const { createApp } = await import('./server.js');

async function instance(who?: Partial<Identity>) {
  const outer = express();
  outer.use((req, _res, next) => { if (who) req.bookatlasIdentity = { id: 'u1', email: 'known@example.com', name: 'Known', role: 'reader', ...who }; next(); });
  outer.use(await createApp());
  const server = outer.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { get: (p: string) => realFetch(base + p), post: (p: string, body: unknown) => realFetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), close: () => { server.closeAllConnections(); server.close(); } };
}
const settle = () => new Promise((r) => setTimeout(r, 50));
const wholeBooks = () => asked.filter((a) => a.table === 'bookatlas_books' && a.method === 'GET' && /select=data(&|$)/.test(a.query) && !/[?&]id=eq/.test(a.query));

test('a new server instance reads nothing until a page needs it', async () => {
  asked = []; down = false;
  const app = await instance();
  await settle();
  assert.equal(asked.length, 0);
  assert.equal((await app.get('/api/categories')).status, 200);
  assert.deepEqual([...new Set(asked.map((a) => a.table))], ['bookatlas_categories']);
  app.close();
});

test("a signed-in reader costs a look at their own rows, never the whole shop", async () => {
  asked = []; down = false;
  const app = await instance({});
  const me = await (await app.get('/api/auth/me')).json() as { tier: string };
  assert.equal(me.tier, 'member_subscriber', 'the tier given by hand still counts');
  const { user } = await (await app.post('/api/users/register', {})).json() as { user: { readingStreak: number; registeredAt: number } };
  assert.deepEqual([user.readingStreak, user.registeredAt], [7, 1000], 'an existing profile is kept');
  const saved = asked.find((a) => a.method === 'POST' && a.table === 'bookatlas_registered_users')!.body as { registered_at: number };
  assert.equal(saved.registered_at, 1000);
  assert.equal(wholeBooks().length, 0);
  assert.ok(asked.filter((a) => a.method === 'GET' && /subscribers|registered_users/.test(a.table)).every((a) => a.query.includes('email=eq.known')));
  app.close();
});

test('an unreadable profile is never overwritten, and signing in still works', async () => {
  asked = []; down = true;
  const started = Date.now();
  const app = await instance({});
  const me = await app.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal((await me.json() as { tier: string }).tier, 'free_reader');
  assert.equal((await app.post('/api/users/register', {})).status, 503);
  assert.equal((await app.post('/api/subscribers/unsubscribe', { email: 'known@example.com' })).status, 503);
  assert.equal(asked.filter((a) => a.method !== 'GET').length, 0, 'nothing was written');
  assert.ok(Date.now() - started < 3_000, 'timed-out reads are not repeated');
  down = false;
  assert.equal((await app.post('/api/subscribers/unsubscribe', { email: 'known@example.com' })).status, 200);
  const saved = asked.find((a) => a.method === 'POST' && a.table === 'bookatlas_subscribers')!.body as { status: string; emails_received_count: number };
  assert.deepEqual([saved.status, saved.emails_received_count], ['unsubscribed', 4]);
  app.close();
});

test('demo people never count in production', async () => {
  asked = []; down = false;
  const app = await instance({ email: 'reader.amsterdam@bookatlas.nl' });
  assert.equal((await (await app.get('/api/auth/me')).json() as { tier: string }).tier, 'free_reader');
  app.close();
});

test("the administrator's pages load the shop once, and again after a failure", async () => {
  asked = []; down = true;
  const app = await instance({ role: 'admin' });
  assert.equal((await app.get('/api/users')).status, 503);
  down = false; asked = [];
  const answers = await Promise.all([app.get('/api/users'), app.get('/api/manager/stats'), app.get('/api/subscribers')]);
  assert.deepEqual(answers.map((r) => r.status), [200, 200, 200]);
  assert.deepEqual((await answers[0].json() as { users: { email: string }[] }).users.map((u) => u.email), ['known@example.com']);
  await app.get('/api/users');
  assert.equal(wholeBooks().length, 1);
  app.close();
});

test('a whole-catalogue save keeps every book findable: list view and search columns included', async () => {
  asked = []; down = false;
  const app = await instance({ role: 'admin' });
  assert.equal((await app.post('/api/books/reset-default', {})).status, 200);
  await settle();
  const saved = asked.filter((a) => a.table === 'bookatlas_books' && a.method === 'POST').map((a) => a.body as { card?: { id: string }; search_text?: string }[]).find((b) => b.length > 10)!;
  assert.ok(saved.every((row) => row.card?.id && row.search_text));
  app.close();
});

test("administrator pages with their own tables do not load the shop", async () => {
  asked = []; down = false;
  const app = await instance({ role: 'admin' });
  await app.get('/api/manager/narrations');
  await app.get('/api/manager/study');
  assert.equal(wholeBooks().length, 0);
  app.close();
});
