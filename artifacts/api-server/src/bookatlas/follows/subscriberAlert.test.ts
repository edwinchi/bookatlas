import test from 'node:test';
import assert from 'node:assert/strict';
import { alertRecipients, rowLang, subscriberEmail, type AlertRow } from './subscriberAlert.js';

process.env.SESSION_SECRET ??= 'test-secret';
const consent = { status: 'subscribed', is_demo: false, suppressed: false, marketing_consent_at: '2026-12-23T10:00:00.000Z', marketing_consent_source: 'verified_reader_explicit_opt_in' };
const all = () => true;

test('only real, explicitly opted-in readers get a new-book alert', () => {
  const rows: AlertRow[] = [
    { email: 'reader@example.org', ...consent },
    { email: 'generated@example.org', ...consent, is_demo: true },
    { email: 'noconsent@example.org', ...consent, marketing_consent_at: null },
    { email: 'nosource@example.org', ...consent, marketing_consent_source: null },
    { email: 'gone@example.org', ...consent, status: 'unsubscribed' },
    { email: 'blocked@example.org', ...consent, suppressed: true },
  ];
  assert.deepEqual(alertRecipients(rows, new Set(), all).map((r) => r.email), ['reader@example.org']);
});

test('followers of the author and repeated addresses are told once', () => {
  const rows: AlertRow[] = [
    { email: 'Fan@example.org', ...consent }, { email: 'reader@example.org', ...consent }, { email: 'READER@example.org', ...consent },
  ];
  assert.deepEqual(alertRecipients(rows, new Set(['fan@example.org']), all).map((r) => r.email), ['reader@example.org']);
});

test('outside live mode only approved test inboxes are used', () => {
  const rows: AlertRow[] = [{ email: 'owner@example.org', ...consent }, { email: 'reader@example.org', ...consent }];
  assert.deepEqual(alertRecipients(rows, new Set(), (e) => e === 'owner@example.org').map((r) => r.email), ['owner@example.org']);
});

test('the e-mail is in the reader\'s language and has a one-click unsubscribe link', () => {
  assert.equal(rowLang(['reading_updates', 'lang:nl']), 'nl');
  assert.equal(rowLang(null), 'en');
  const book = { id: 'atlas-ebook-1', title: 'A <Title>', author: 'An Author', synopsis: 'About it.', coverImage: '/api/catalog/covers/atlas-ebook-1.jpg' } as never;
  const mail = subscriberEmail(book, 'reader@example.org', 'https://booksatlas.app', 'nl');
  assert.equal(mail.subject, 'Nieuw op BooksAtlas: A <Title> van An Author');
  assert.match(mail.html, /A &lt;Title&gt;/);
  assert.match(mail.html, /cover.*-w360\.jpg|covers\/atlas-ebook-1-w360\.jpg/);
  assert.match(mail.headers['List-Unsubscribe'], /^<https:\/\/booksatlas\.app\/api\/reader-unsubscribe\?token=[A-Za-z0-9_-]+\.[a-f0-9]{64}>$/);
  assert.equal(mail.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
});
