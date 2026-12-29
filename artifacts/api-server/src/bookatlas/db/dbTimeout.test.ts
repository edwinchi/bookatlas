import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTimeout } from './supabaseClient';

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
