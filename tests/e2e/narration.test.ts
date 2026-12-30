import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';

process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'bookatlas-synthetic-test-signing-secret-32chars';
const WEBHOOK_SECRET = 'whsec_synthetic_test_secret_for_bookatlas_narration';
process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;

import { getSharedTestServer, closeSharedTestServer } from './helpers.ts';
import { epub2 } from '../../artifacts/api-server/src/bookatlas/ebookPrep/testFixtures.ts';
import { stripeWebhooks } from '../../artifacts/api-server/src/bookatlas/payments/testFixtures.ts';
import type { StripeClient } from '../../artifacts/api-server/src/bookatlas/payments/checkout.ts';

const sessions = new Map<string, Record<string, any>>();
const refunds: Record<string, any>[] = [];
const fakeStripe = {
  checkout: { sessions: {
    create: async (params: Record<string, any>) => {
      const id = `cs_test_${'n'.repeat(20)}${sessions.size + 1}`;
      sessions.set(id, { id, object: 'checkout.session', status: 'open', payment_status: 'unpaid', client_reference_id: params.client_reference_id, metadata: params.metadata, currency: 'eur', amount_total: params.line_items[0].price_data.unit_amount, payment_intent: `pi_narr_${sessions.size + 1}`, params });
      return { id, url: `https://checkout.stripe.com/c/pay/${id}` };
    },
    retrieve: async (id: string) => sessions.get(id),
    listLineItems: async () => ({ data: [] }),
  } },
  refunds: { create: async (p: Record<string, any>) => { refunds.push(p); return { id: 're_n' }; } },
  webhooks: stripeWebhooks,
} as unknown as StripeClient;

// A fake Gemini voice: one second of 24 kHz PCM per call, or failures when asked.
let failing = 0;
/** A Gemini quota error every call while set. */
let quotaError: string | null = null;
const calls: string[] = [];
const fakeVoice = {
  async speak(text: string) {
    calls.push(text);
    if (quotaError) throw new Error(quotaError);
    if (failing > 0) { failing -= 1; throw new Error('Gemini overloaded'); }
    return { audio: new Uint8Array(24_000 * 2).map((_, i) => (i % 2 ? 0x10 : 0)), mimeType: 'audio/L16;codec=pcm;rate=24000' };
  },
};

let service: typeof import('../../artifacts/api-server/src/bookatlas/narration/service.ts');
let routes: typeof import('../../artifacts/api-server/src/bookatlas/narration/routes.ts');
before(async () => {
  const checkout = await import('../../artifacts/api-server/src/bookatlas/payments/checkout.ts');
  checkout.setStripeClient(fakeStripe);
  service = await import('../../artifacts/api-server/src/bookatlas/narration/service.ts');
  routes = await import('../../artifacts/api-server/src/bookatlas/narration/routes.ts');
  service.setNarrationProvider(fakeVoice);
});
after(async () => { service.setNarrationProvider(null); delete process.env.STRIPE_WEBHOOK_SECRET; await closeSharedTestServer(); });

const json = (body: unknown, role = 'admin') => ({ method: 'POST', headers: { 'content-type': 'application/json', 'x-test-role': role }, body: JSON.stringify(body) });
const as = (role: string) => ({ headers: { 'x-test-role': role } });

/** The book belongs to an ordinary author account (who pays for narration); an administrator publishes it. */
async function publishBook(fetch: (path: string, init?: RequestInit) => Promise<Response>, owner = 'author') {
  const file = epub2(5);
  const intake = {
    title: 'The Narrated Codex', author: 'Ada Writer', language: 'English', description: 'A guide to calm and alignment. '.repeat(8),
    categories: ['Spiritual Healing & Alignment'], keywords: ['healing'], copyrightHolder: 'Test Press', copyrightYear: 2026,
    price: 4.99, rightsConfirmed: true, aiContent: 'none', wantsPrint: false,
  };
  const s = await (await fetch('/api/ebook-submissions', json({ intake, fileName: 'n.epub', size: file.byteLength }, owner))).json();
  for (let part = 0; part < s.upload.parts; part += 1) {
    await fetch(`/api/ebook-submissions/${s.id}/upload/${part}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream', 'x-test-role': owner }, body: file.subarray(part * s.partBytes, (part + 1) * s.partBytes) });
  }
  await fetch(`/api/ebook-submissions/${s.id}/prepare`, json({}, owner));
  return (await (await fetch(`/api/ebook-submissions/${s.id}/publish`, json({}))).json()).bookId as string;
}

test('natural narration: author orders and pays, an administrator approves, steps narrate it, readers hear it', async () => {
  const { fetch } = await getSharedTestServer();
  const bookId = await publishBook(fetch);

  assert.equal((await fetch(`/api/narration/books/${bookId}`, as('reader'))).status, 404, 'only the book\'s author sees the offer');
  // Covers are served in display sizes (area-averaged, sharpened) for crisp store cards.
  const small = await fetch(`/api/catalog/covers/${bookId}-w360.jpg`);
  assert.equal(small.status, 200);
  const { imageSize } = await import('../../artifacts/api-server/src/bookatlas/ebookPrep/images.ts');
  assert.ok((imageSize(new Uint8Array(await small.arrayBuffer()))?.width ?? 0) <= 360, 'the card size is at most 360 pixels wide');
  assert.equal((await fetch(`/api/catalog/covers/${bookId}-w999.jpg`)).status, 404, 'only the defined sizes');
  const q = await (await fetch(`/api/narration/books/${bookId}`, as('author'))).json();
  assert.equal(q.priceCents, 4900, 'the Standard package, up to 60,000 words');
  assert.equal(q.free, false, 'authors pay');
  assert.deepEqual(q.voices, ['Sulafat', 'Charon']);
  assert.equal(q.current, null);

  assert.equal((await fetch(`/api/narration/books/${bookId}/order`, json({ voice: 'Robot' }, 'author'))).status, 400);
  const ordered = await fetch(`/api/narration/books/${bookId}/order`, json({ voice: 'Sulafat' }, 'author'));
  assert.equal(ordered.status, 201);
  assert.match((await ordered.json()).url, /^https:\/\/checkout\.stripe\.com\//);
  const [session] = [...sessions.values()];
  assert.equal(session!.metadata.kind, 'narration');
  assert.equal(session!.params.line_items[0].price_data.unit_amount, 4900, 'the server sets the price');
  assert.equal((await fetch(`/api/narration/books/${bookId}/order`, json({ voice: 'Charon' }, 'author'))).status, 201, 'an unpaid order can be replaced');

  // Paying: the signed webhook marks the order paid and issues a 21% VAT invoice.
  Object.assign(session!, { status: 'complete', payment_status: 'paid', customer_details: { email: 'eddy@example.com', name: 'Eddy', address: { country: 'NL' } } });
  const payload = JSON.stringify({ id: 'evt_narr', object: 'event', type: 'checkout.session.completed', data: { object: session } });
  const paid = await fetch('/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': stripeWebhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET }) }, body: payload });
  assert.equal(paid.status, 200);
  const invoices = (await (await fetch('/api/invoices', as('author'))).json()).invoices;
  const inv = invoices.find((i: { books: { title: string }[] }) => /Natural audiobook narration/.test(i.books[0]!.title));
  assert.deepEqual({ gross: inv.grossCents, vat: inv.vatCents }, { gross: 4900, vat: 850 }, '21% Dutch VAT on the service');

  const list = (await (await fetch('/api/manager/narrations', as('admin'))).json()).narrations;
  const order = list.find((n: { status: string }) => n.status === 'paid');
  assert.ok(order, 'the paid order waits for approval');
  assert.equal((await fetch('/api/manager/narrations', as('reader'))).status, 403);
  assert.equal((await fetch(`/api/manager/narrations/${order.id}/approve`, json({}, 'reader'))).status, 403);
  assert.equal(calls.length, 0, 'nothing is narrated before approval');
  assert.equal((await (await fetch(`/api/manager/narrations/${order.id}/approve`, json({}))).json()).status, 'approved');

  // Steps: a wrong key is refused; two at once never narrate the same segment.
  const stepCall = (key = routes.stepKey()) => fetch('/api/internal/narration/step', { method: 'POST', headers: { 'content-type': 'application/json', 'x-narration-key': key }, body: JSON.stringify({ id: order.id }) });
  assert.equal((await stepCall('wrong')).status, 403);
  failing = 3;
  for (let i = 0; i < 3; i += 1) await stepCall();
  const stopped = (await service.getNarration(order.id))!;
  assert.equal(stopped.status, 'failed', 'three failures stop the narration');
  assert.match(stopped.error!, /Segment 1 failed 3 times/);
  assert.equal(stopped.done, 0);
  assert.equal((await (await fetch(`/api/manager/narrations/${order.id}/resume`, json({}))).json()).status, 'approved');
  // Free tier first (Google Cloud Chirp 3 HD): no cost; when it fails, Gemini takes over and is counted.
  let freeCalls = 0;
  service.setFreeTierProvider({ async speak(_text: string, voice: string, locale: string) {
    freeCalls += 1;
    assert.equal(locale, 'en-US'); assert.equal(voice, 'Sulafat');
    if (freeCalls > 1) throw new Error('Chirp quota exhausted');
    return { audio: new Uint8Array(24_000 * 2).map((_, i) => (i % 2 ? 0x10 : 0)), mimeType: 'audio/L16;codec=pcm;rate=24000' };
  } });
  const spentBefore = (await service.getNarration(order.id))!.spent_micros;
  calls.length = 0;
  await Promise.all([stepCall(), stepCall()]);
  assert.equal(new Set(calls).size, calls.length, 'two steps at once never narrate the same segment');
  for (let i = 0; i < 200 && (await service.getNarration(order.id))!.status !== 'done'; i += 1) await stepCall();
  service.setFreeTierProvider(undefined);
  const done = (await service.getNarration(order.id))!;
  assert.equal(done.status, 'done');
  assert.equal(done.done, done.total);
  const providers = done.segments.map((s) => s.provider);
  assert.ok(providers.includes('chirp-free'), 'the free tier narrated part of the book');
  if (done.total > 1) assert.ok(providers.includes('gemini'), 'Gemini took over when the free tier failed');
  const freeSegments = done.segments.filter((s) => s.provider === 'chirp-free').length;
  assert.ok(freeSegments >= 1);
  assert.ok(done.spent_micros >= spentBefore, 'free segments add nothing; Gemini segments are counted');
  assert.ok(await service.chirpCharsUsed() > 0, 'free characters used this month are tracked');

  // Readers: the buyer of nothing hears the preview part; the author hears everything.
  const full = (await (await fetch(`/api/reader/catalog/${bookId}/narration`, as('admin'))).json()).narration;
  const preview = (await (await fetch(`/api/reader/catalog/${bookId}/narration`, as('reader'))).json()).narration;
  assert.equal(full.voice, 'Sulafat', 'the order that was paid');
  assert.equal(full.segments.length, done.total);
  assert.ok(preview.segments.every((p: { n: number }) => full.segments.some((f: { n: number }) => f.n === p.n)), 'readers without the book hear only preview segments');
  assert.equal(preview.access, 'preview');
  const audio = await fetch(`/api/reader/catalog/${bookId}/narration/${preview.segments[0].n}`, as('reader'));
  assert.equal(audio.headers.get('content-type'), 'audio/mpeg');
  const bytes = new Uint8Array(await audio.arrayBuffer());
  assert.ok(bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0, 'an MP3');
  // One continuous stream (2026-11-26, keeps playing on a locked phone): exactly the parts joined, in byte ranges.
  assert.ok(preview.segments.every((s: { bytes: number }) => s.bytes > 0), 'part sizes are known');
  const parts = await Promise.all(preview.segments.map(async (s: { n: number }) => new Uint8Array(await (await fetch(`/api/reader/catalog/${bookId}/narration/${s.n}`, as('reader'))).arrayBuffer())));
  const joined = Buffer.concat(parts);
  const head = await fetch(`/api/reader/catalog/${bookId}/narration/stream/${preview.segments[0].n}`, { headers: { ...as('reader').headers, range: 'bytes=0-1' } });
  assert.equal(head.status, 206);
  assert.equal(head.headers.get('content-range'), `bytes 0-1/${joined.length}`);
  const streamed = new Uint8Array(await (await fetch(`/api/reader/catalog/${bookId}/narration/stream/${preview.segments[0].n}`, { headers: { ...as('reader').headers, range: 'bytes=0-' } })).arrayBuffer());
  assert.ok(Buffer.from(streamed).equals(joined.subarray(0, streamed.length)), 'the stream is the parts joined');
  if (parts.length > 1) {
    const edge = parts[0]!.length - 2;
    const across = new Uint8Array(await (await fetch(`/api/reader/catalog/${bookId}/narration/stream/${preview.segments[0].n}`, { headers: { ...as('reader').headers, range: `bytes=${edge}-${edge + 3}` } })).arrayBuffer());
    assert.ok(Buffer.from(across).equals(joined.subarray(edge, edge + 4)), 'a range across two parts');
  }
  assert.equal((await fetch(`/api/reader/catalog/${bookId}/narration/stream/${preview.segments[0].n}`, { headers: { ...as('reader').headers, range: `bytes=${joined.length + 10}-` } })).status, 416);
  // Segments outside the preview are refused (this one-chapter test book's preview is the whole book).
  const locked = full.segments.find((s: { n: number }) => !preview.segments.some((p: { n: number }) => p.n === s.n));
  if (locked) assert.equal((await fetch(`/api/reader/catalog/${bookId}/narration/${locked.n}`, as('reader'))).status, 403);
  assert.equal((await fetch(`/api/reader/catalog/${bookId}/narration/${full.segments.length + 5}`, as('reader'))).status, 403, 'unknown segments are refused');
  assert.equal((await fetch(`/api/narration/books/${bookId}/order`, json({ voice: 'Sulafat' }))).status, 409, 'one narration per book');
});

test('administrators narrate any book at no charge: no checkout, no invoice, it starts at once', async () => {
  const { fetch } = await getSharedTestServer();
  const bookId = await publishBook(fetch, 'admin');
  const q = await (await fetch(`/api/narration/books/${bookId}`, as('admin'))).json();
  assert.equal(q.free, true);
  const sessionsBefore = sessions.size;
  const res = await fetch(`/api/narration/books/${bookId}/order`, json({ voice: 'Charon' }));
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.deepEqual([body.free, body.url, body.narration.status, body.narration.priceCents], [true, null, 'approved', 0]);
  assert.equal(sessions.size, sessionsBefore, 'no Stripe checkout is created');
  const n = (await service.getNarration(body.narration.id))!;
  assert.equal(n.decided_by, 'test-admin-1', 'recorded as approved by the administrator');
  assert.equal((await fetch(`/api/narration/books/${bookId}/order`, json({ voice: 'Sulafat' }))).status, 409, 'still one narration per book');
});

test('a Gemini quota error pauses narration with a plain explanation instead of retrying', async () => {
  const { quotaProblem } = await import('../../artifacts/api-server/src/bookatlas/narration/service.ts');
  const google = '{"error":{"code":429,"message":"You exceeded your current quota. Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 10, model: gemini-3.8-flash-tts, description: Generate content requests per day limit exceeded on Free Tier.\nPlease retry in 17h58m51.048901826s.","status":"RESOURCE_EXHAUSTED","details":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}}';
  const free = quotaProblem(new Error(google))!;
  assert.equal(free.daily, true);
  assert.match(free.message, /free tier/);
  assert.match(free.message, /Set up billing/);
  const paid = quotaProblem(new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"Quota exceeded per minute. Please retry in 41.2s."}}'))!;
  assert.match(paid.message, /per-minute quota.*retry in 41s/);
  assert.equal(quotaProblem(new Error('Gemini overloaded')), null, 'other errors keep the normal retries');
});

test("on the free tier, narration waits for Google's limit to reset and continues by itself", async () => {
  const { fetch } = await getSharedTestServer();
  const bookId = await publishBook(fetch, 'admin');
  const daily = '{"error":{"code":429,"message":"Quota exceeded for metric: generate_content_free_tier_requests, limit: 10. Please retry in 17h58m51.04s.","status":"RESOURCE_EXHAUSTED","details":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}}';
  quotaError = daily;
  const order = await (await fetch(`/api/narration/books/${bookId}/order`, json({ voice: 'Charon' }))).json();
  const id = order.narration.id as string;
  try {
    let r = await service.step(id);
    if (!r.resumeAt) r = await service.step(id); // a background step may have hit the limit first
    const waiting = (await service.getNarration(id))!;
    assert.equal(waiting.status, 'running', 'not failed: it is waiting');
    assert.match(waiting.error!, /continues by itself/);
    assert.equal(waiting.done, 0, 'nothing is lost or skipped');
    const wait = Date.parse(waiting.lease_until!) - Date.now();
    assert.ok(wait > 17.9 * 3600_000 && wait < 18.2 * 3600_000, 'waits as long as Google says, plus a margin');

    const before = calls.length;
    assert.deepEqual(await service.step(id), { id: null, more: false }, 'no request is made before the reset');
    assert.equal(calls.length, before);
    assert.ok(!(await service.narrationsDue()).includes(id));
    assert.ok((await service.narrationsDue(Date.now() + 19 * 3600_000)).includes(id), 'due after the reset');

    // The daily schedule: with CRON_SECRET set, only the bearer token Vercel Cron sends; nothing is due yet.
    const cron = (auth?: string) => fetch('/api/internal/narration/cron', { headers: auth ? { authorization: auth } : {} });
    delete process.env.CRON_SECRET;
    assert.equal((await cron()).status, 200);
    assert.equal((await service.getNarration(id))!.lease_until, waiting.lease_until, 'without a secret it only starts what is due, not this one');
    process.env.CRON_SECRET = 'synthetic-cron-secret-for-tests';
    assert.equal((await cron()).status, 403);
    assert.equal((await cron('Bearer wrong')).status, 403);
    const ran = await cron('Bearer synthetic-cron-secret-for-tests');
    assert.equal(ran.status, 200);

    // A narration paused the old way (before 2026-11-16) is picked up by the schedule too.
    await service.update(id, { status: 'failed', lease_until: null, error: "Paused: the Gemini API key is on Google's free tier, which allows only a few narration requests a minute." });
    assert.ok((await service.narrationsDue()).includes(id));
    assert.equal((await service.getNarration(id))!.status, 'running');

    // Once the limit has reset, it carries on from where it stopped.
    quotaError = null;
    for (let i = 0; i < 200 && (await service.getNarration(id))!.status !== 'done'; i += 1) await service.step(id);
    const done = (await service.getNarration(id))!;
    assert.equal(done.status, 'done');
    assert.equal(done.error, null);
  } finally { quotaError = null; delete process.env.CRON_SECRET; }
});

test("quota waits: Google's retry time when given, otherwise a minute or the daily reset (08:10 UTC)", async () => {
  const { quotaResumeAt, retryDelayMs } = service;
  assert.equal(retryDelayMs('Please retry in 17h58m51.04s.'), ((17 * 60 + 58) * 60 + 51.04) * 1000);
  assert.equal(retryDelayMs('retry in 41.2s'), 41_200);
  const now = new Date('2026-11-16T12:00:00Z');
  assert.equal(quotaResumeAt(new Error('per minute. Please retry in 20s.'), false, now).toISOString(), '2026-11-16T12:00:25.000Z');
  assert.equal(quotaResumeAt(new Error('per minute'), false, now).toISOString(), '2026-11-16T12:01:05.000Z');
  assert.equal(quotaResumeAt(new Error('per day'), true, now).toISOString(), '2026-11-17T08:10:00.000Z');
  assert.equal(quotaResumeAt(new Error('per day'), true, new Date('2026-11-16T03:00:00Z')).toISOString(), '2026-11-16T08:10:00.000Z');
});

test('the free local Kokoro narrator: token-only API, one voice for the whole book, cloud steps stay away', async () => {
  const { fetch } = await getSharedTestServer();
  const bookId = await publishBook(fetch, 'admin');
  const order = await (await fetch(`/api/narration/books/${bookId}/order`, json({ voice: 'Sulafat' }))).json();
  const id = order.narration.id as string;
  process.env.NARRATION_WORKER_TOKEN = 'synthetic-local-narrator-token-for-tests-0123456789';
  const auth = { authorization: `Bearer ${process.env.NARRATION_WORKER_TOKEN}` };
  const post = (path: string, body: unknown, headers: Record<string, string> = auth) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const mp3 = (size = 400) => { const b = new Uint8Array(size); b[0] = 0xff; b[1] = 0xfb; return b; };
  const put = (n: number, lease: string, body = mp3(), voice = 'af_heart') => fetch(`/api/internal/narration/local/${id}/parts/${n}`, { method: 'PUT', headers: { ...auth, 'content-type': 'audio/mpeg', 'x-lease-token': lease, 'x-voice': voice, 'x-seconds': '42.5' }, body });
  try {
    assert.equal((await fetch('/api/internal/narration/local')).status, 403, 'no token');
    assert.equal((await fetch('/api/internal/narration/local', { headers: { authorization: 'Bearer wrong' } })).status, 403);
    const listed = (await (await fetch('/api/internal/narration/local', { headers: auth })).json()).narrations;
    assert.ok(listed.some((n: { id: string }) => n.id === id));

    // One part is recorded in the cloud voice first: continuing locally would mix voices.
    await service.step(id);
    const mixed = await post(`/api/internal/narration/local/${id}/claim`, { voice: 'af_heart' });
    assert.equal(mixed.status, 409);
    assert.match((await mixed.json()).error, /from-start/);
    assert.equal((await post(`/api/internal/narration/local/${id}/claim`, { voice: 'nobody' })).status, 400);
    const claim = await (await post(`/api/internal/narration/local/${id}/claim`, { voice: 'af_heart', fromStart: true })).json();
    assert.equal(claim.next.n, 0, 'starts again from part 1');
    assert.ok(claim.next.text.length > 20, 'the part text comes from the book');

    // While the computer narrates, cloud steps never add a part.
    const before = calls.length;
    await service.step(id);
    assert.equal(calls.length, before, 'no Gemini request');
    assert.ok(!(await service.narrationsDue(Date.now() + 86_400_000)).includes(id), 'the daily schedule leaves it alone');

    assert.equal((await put(1, claim.leaseToken)).status, 409, 'parts arrive in order');
    assert.equal((await put(0, 'local:someone-else')).status, 409, 'only the lease holder uploads');
    assert.equal((await put(0, claim.leaseToken, new TextEncoder().encode('<html>not audio</html>'.repeat(20)))).status, 400, 'MP3 only');
    let r = await (await put(0, claim.leaseToken)).json();
    assert.equal(r.done, 1);

    // Stop and continue later: same voice, so no restart is needed.
    assert.deepEqual(await (await post(`/api/internal/narration/local/${id}/release`, { leaseToken: claim.leaseToken })).json(), { released: true });
    const again = await (await post(`/api/internal/narration/local/${id}/claim`, { voice: 'af_heart' })).json();
    assert.equal(again.next.n, 1, 'continues where it stopped');
    r = { next: again.next };
    while (r.next) r = await (await put(r.next.n, again.leaseToken)).json();

    const done = (await service.getNarration(id))!;
    assert.equal(done.status, 'done');
    assert.ok(done.segments.every((s) => s.provider === 'kokoro-local'));
    const manifest = await (await fetch(`/api/reader/catalog/${bookId}/narration`, as('admin'))).json();
    assert.equal(manifest.narration.voice, 'Heart', 'readers see the Kokoro voice name');
    const book = (await (await fetch(`/api/catalog/books/${bookId}`)).json()).book;
    assert.equal(book.narrator, 'Heart (BooksAtlas natural voice)');
  } finally { delete process.env.NARRATION_WORKER_TOKEN; }
});

test('the local narrator follows the current text: a plan made before the author changed the book is redone', async () => {
  const { fetch } = await getSharedTestServer();
  const bookId = await publishBook(fetch, 'admin');
  const order = await (await fetch(`/api/narration/books/${bookId}/order`, json({ voice: 'Sulafat' }))).json();
  const id = order.narration.id as string;
  process.env.NARRATION_WORKER_TOKEN = 'synthetic-local-narrator-token-for-tests-0123456789';
  const auth = { authorization: `Bearer ${process.env.NARRATION_WORKER_TOKEN}`, 'content-type': 'application/json' };
  const claim = (body: unknown) => fetch(`/api/internal/narration/local/${id}/claim`, { method: 'POST', headers: auth, body: JSON.stringify(body) });
  try {
    const n = (await service.getNarration(id))!;
    // The plan points at paragraphs that no longer exist, as after the author shortened the book.
    await service.update(id, { segments: n.segments.map((s) => ({ ...s, from: 9000, to: 9001 })), total: n.total + 5 });
    const stale = await claim({ voice: 'af_heart' });
    assert.equal(stale.status, 409, 'no silent parts');
    assert.match((await stale.json()).error, /book changed.*from-start/);
    const fresh = await (await claim({ voice: 'af_heart', fromStart: true })).json();
    assert.equal(fresh.total, n.total, 'planned again from the current text');
    assert.ok(fresh.next.text.length > 20, 'the first part has the book’s text');
    const now = (await service.getNarration(id))!;
    assert.deepEqual(now.segments.map((s) => [s.chapter, s.from, s.to]), n.segments.map((s) => [s.chapter, s.from, s.to]));
  } finally { delete process.env.NARRATION_WORKER_TOKEN; }
});

test('the cloud narrator never records an outdated plan: replanned before part 1, stopped later', async () => {
  const { fetch } = await getSharedTestServer();
  const bookId = await publishBook(fetch, 'admin');
  const id = (await (await fetch(`/api/narration/books/${bookId}/order`, json({ voice: 'Sulafat' }))).json()).narration.id as string;
  const n = (await service.getNarration(id))!;
  const stale = n.segments.map((s) => ({ ...s, from: 9000, to: 9001 }));
  await service.update(id, { segments: stale, total: n.total + 3 });
  await service.step(id);
  let now = (await service.getNarration(id))!;
  assert.equal(now.total, n.total, 'planned again from the current text');
  assert.equal(now.done, 1);
  assert.ok(calls.at(-1)!.trim().length > 20, 'the first part has the book’s text');

  await service.update(id, { segments: now.segments.map((s, i) => (i >= 1 ? { ...s, from: 9000, to: 9001 } : s)) });
  const before = calls.length;
  await service.step(id);
  now = (await service.getNarration(id))!;
  assert.equal(calls.length, before, 'nothing recorded or spent');
  assert.equal(now.status, 'failed');
  assert.match(now.error ?? '', /book changed/);
});

test('every book has a real audio sample for everyone: the opening of the book, recorded once', async () => {
  const { fetch } = await getSharedTestServer();
  const bookId = await publishBook(fetch, 'admin');
  const before = calls.length;
  const res = await fetch(`/api/audio-samples/${bookId}`, { headers: { 'x-test-role': 'unauthenticated' } });
  assert.equal(res.status, 200, 'visitors may listen');
  assert.equal(res.headers.get('content-type'), 'audio/mpeg');
  assert.ok((await res.arrayBuffer()).byteLength > 200);
  assert.equal(calls.length, before + 1, 'recorded once');
  assert.ok(calls.at(-1)!.length <= 760, 'about 45 seconds of the opening');
  await fetch(`/api/audio-samples/${bookId}`, { headers: { 'x-test-role': 'unauthenticated' } });
  assert.equal(calls.length, before + 1, 'then served from storage');
  assert.equal((await fetch('/api/audio-samples/no-such-book')).status, 404);

  // The local narrator lists books without a sample and uploads Kokoro recordings, with its token only.
  process.env.NARRATION_WORKER_TOKEN = 'synthetic-local-narrator-token-for-tests-0123456789';
  const auth = { authorization: `Bearer ${process.env.NARRATION_WORKER_TOKEN}` };
  try {
    assert.equal((await fetch('/api/internal/narration/local/samples')).status, 403);
    const { missing } = await (await fetch('/api/internal/narration/local/samples', { headers: auth })).json();
    assert.ok(!missing.some((m: { bookId: string }) => m.bookId === bookId), 'this book has its sample now');
    const sampleTitle = missing.find((m: { bookId: string }) => !m.bookId.startsWith('atlas-ebook-'));
    if (sampleTitle) {
      const body = new Uint8Array(400); body[0] = 0xff; body[1] = 0xfb;
      const put = (key: string) => fetch(`/api/internal/narration/local/samples/${sampleTitle.bookId}`, { method: 'PUT', headers: { ...auth, 'content-type': 'audio/mpeg', 'x-sample-key': key }, body });
      assert.equal((await put('samples/books/other.mp3')).status, 409, 'only the key for the book\'s current text');
      assert.equal((await put(sampleTitle.key)).status, 200);
      const heard = calls.length;
      assert.equal((await fetch(`/api/audio-samples/${sampleTitle.bookId}`)).status, 200);
      assert.equal(calls.length, heard, 'the uploaded recording is used, no cloud voice');
    }
  } finally { delete process.env.NARRATION_WORKER_TOKEN; }
});
