import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withOneRetry, withTimeout } from './supabaseClient';

/** Answers in order; an Error is thrown. Counts the calls. */
const answering = (...answers: (number | Error)[]) => {
  const f = (async () => { f.calls++; const a = answers.shift()!; if (typeof a !== 'number') throw a; return new Response('[]', { status: a }); }) as unknown as typeof fetch & { calls: number };
  f.calls = 0;
  return f;
};

test('a read that ran into the time limit is not repeated: no visitor waits for four limits', async () => {
  const f = answering(new DOMException('timeout', 'TimeoutError'), 200);
  await assert.rejects(withOneRetry(f, 1)('https://db/rest/v1/x'), (err: Error) => err.name === 'TimeoutError');
  assert.equal(f.calls, 1);
});

test('a dropped connection or a refused read is tried once more; a write never is', async () => {
  const dropped = answering(new TypeError('fetch failed'), 200);
  assert.equal((await withOneRetry(dropped, 1)('https://db/rest/v1/x')).status, 200);
  const refused = answering(503, 503, 200);
  assert.equal((await withOneRetry(refused, 1)('https://db/rest/v1/x')).status, 503);
  assert.equal(refused.calls, 2);
  const write = answering(new TypeError('fetch failed'), 200);
  await assert.rejects(withOneRetry(write, 1)('https://db/rest/v1/x', { method: 'POST' }), TypeError);
  assert.equal(write.calls, 1);
});

/** A database that never answers, unless the request is cancelled (the outage of 2026-12-28). */
const hanging = (async (_u: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
  init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
})) as unknown as typeof fetch;

test('a database query that hangs is cut off after the limit', async () => {
  const started = Date.now();
  await assert.rejects(withTimeout(hanging, 50)('https://db/rest/v1/bookatlas_books?select=id'), (err: Error) => err.name === 'TimeoutError');
  assert.ok(Date.now() - started < 2_000);
});

test('file storage has no limit: large uploads keep their own pace', async () => {
  let signal: AbortSignal | undefined;
  const f = withTimeout((async (_u: string, init?: RequestInit) => { signal = init?.signal ?? undefined; return new Response('ok'); }) as unknown as typeof fetch, 50);
  await f('https://db/storage/v1/object/bookatlas/x', { method: 'PUT' });
  assert.equal(signal, undefined);
});

test("the caller's own cancel still works next to the limit", async () => {
  const controller = new AbortController();
  const pending = withTimeout(hanging, 10_000)('https://db/rest/v1/x', { signal: controller.signal });
  controller.abort(new Error('cancelled by caller'));
  await assert.rejects(pending, /cancelled by caller/);
});
