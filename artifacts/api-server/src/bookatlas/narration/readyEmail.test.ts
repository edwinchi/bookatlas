import test from 'node:test';
import assert from 'node:assert/strict';
import { audiobookReadyEmail, sendAudiobookReady } from './readyEmail.js';
import { createSubmission, saveSubmission } from '../ebookPrep/submissions.js';
import { saveSettingsKey } from '../reader/service.js';

const base = 'https://booksatlas.app';
const book = { id: 'atlas-ebook-0ffab4d9', title: 'Rivers & <Roots>', seconds: 2 * 3600 + 5 * 60, price: 4.99 };

test('the email says it is ready, what the author keeps, and links to the price box', () => {
  const e = audiobookReadyEmail(book, 'en', base);
  assert.equal(e.subject, 'Your audiobook is ready: Rivers & <Roots>');
  assert.match(e.text, /finished \(2 h 5 min\) and live on BooksAtlas/);
  assert.match(e.text, /you keep 81% of every audiobook sale, excluding VAT/);
  assert.match(e.text, /between €2\.49 and €4\.99/);
  assert.ok(e.text.includes(`Set your audiobook price\n${base}/user-portal?view=publish&audiobook=${book.id}`));
  assert.ok(e.html.includes(`href="${base}/user-portal?view=publish&amp;audiobook=${book.id}"`));
  assert.ok(e.html.includes('Rivers &amp; &lt;Roots&gt;') && !e.html.includes('<Roots>'), 'titles are escaped');
  assert.match(e.text, /Readers who bought your eBook/);
  assert.match(e.text, /Atlantean Globals Services · .* · Chamber of Commerce \(KvK\) \d+ · \S+@/);
  assert.doesNotMatch(e.text + e.html, /\bAI\b|\{\w+\}/);
  const free = audiobookReadyEmail({ ...book, price: 0 }, 'en', base).text;
  assert.ok(/Your eBook is free: once you set a price/.test(free) && !/bought your eBook/.test(free));
});

test('in Dutch and French, with their own number formats', () => {
  const nl = audiobookReadyEmail(book, 'nl', base), fr = audiobookReadyEmail({ ...book, seconds: 1500 }, 'fr', base);
  assert.match(nl.subject, /^Uw luisterboek is klaar: /);
  assert.match(nl.text, /2 u 5 min[\s\S]*81%[\s\S]*€\s2,49 en €\s4,99/);
  assert.match(fr.subject, /^Votre livre audio est prêt\s: /);
  assert.match(fr.text, /\(25 min\)[\s\S]*81\s%[\s\S]*2,49\s€ et 4,99\s€/);
  assert.doesNotMatch(nl.text + fr.text, /\{\w+\}/);
});

test('sent once per narration to the author, in their language; not for a redo, a priced audiobook or a free classic', async () => {
  const sent: { headers: Record<string, string>; body: { to: string[]; subject: string } }[] = [];
  const replies: (number | 'down')[] = [];
  const realFetch = globalThis.fetch;
  const env = { key: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM };
  process.env.RESEND_API_KEY = 're_test'; process.env.EMAIL_FROM = 'BooksAtlas <news@example.com>';
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent.push({ headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    const reply = replies.shift() ?? 200;
    if (reply === 'down') throw new Error('network');
    return new Response('{}', { status: reply });
  }) as typeof fetch;
  try {
    const row = await createSubmission('author-ready', 'ada@example.com', { title: book.title } as never, {} as never);

    await saveSubmission(row, { status: 'published', book_id: book.id });
    await saveSettingsKey('author-ready', 'lang', 'nl');
    const n = { id: 'narration-1', seconds: 1500 }, listed = { id: book.id, title: book.title, price: 4.99 };
    assert.equal(await sendAudiobookReady(n, listed, true), false, 'recorded again');
    assert.equal(await sendAudiobookReady(n, { ...listed, audioPrice: 3.99 }, false), false, 'already priced');
    assert.equal(await sendAudiobookReady(n, { ...listed, id: 'atlas-ebook-26bb79f5' }, false), false, 'a free classic has no author');
    assert.equal(await sendAudiobookReady(n, null, false), false, 'not in the store');
    assert.equal(sent.length, 0);
    assert.equal(await sendAudiobookReady(n, listed, false), true);
    assert.deepEqual(sent[0]!.body.to, ['ada@example.com']);
    assert.match(sent[0]!.body.subject, /^Uw luisterboek is klaar/);
    assert.equal(sent[0]!.headers['Idempotency-Key'], 'audiobook-ready/narration-1');
    replies.push('down', 200);
    assert.equal(await sendAudiobookReady(n, listed, false), true, 'one retry after a network error');
    replies.push(422);
    assert.equal(await sendAudiobookReady(n, listed, false), false);
    assert.equal(sent.length, 4, 'a refused email is not repeated');
    replies.push('down', 409);
    assert.equal(await sendAudiobookReady(n, listed, false), true, 'the first try had arrived after all');
    replies.push('down', 'down');
    assert.equal(await sendAudiobookReady(n, listed, false), false, 'never throws');
    delete process.env.RESEND_API_KEY;
    assert.equal(await sendAudiobookReady(n, listed, false), false, 'without email settings');
    assert.equal(sent.length, 8);
  } finally {
    globalThis.fetch = realFetch;
    for (const [k, v] of [['RESEND_API_KEY', env.key], ['EMAIL_FROM', env.from]] as const) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});
