import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withClockSkewRetry } from './supabaseClient';

const reply = (status: number, body: string) => new Response(body, { status });

test('a request refused for "JWT issued at future" is sent once more', async () => {
  const seen: string[] = [];
  const replies = [reply(401, '{"code":"PGRST303","message":"JWT issued at future"}'), reply(200, '[]')];
  const f = withClockSkewRetry((async (u: string) => { seen.push(u); return replies.shift()!; }) as unknown as typeof fetch, 1);
  const res = await f('https://db/rest/v1/x', { method: 'POST', body: '{}' });
  assert.equal(res.status, 200);
  assert.equal(seen.length, 2);
});

test('other refusals and good answers are passed on as they are, once', async () => {
  let calls = 0;
  const f = withClockSkewRetry((async () => { calls++; return reply(401, '{"code":"PGRST301","message":"JWT expired"}'); }) as unknown as typeof fetch, 1);
  assert.equal((await f('https://db/x')).status, 401);
  assert.equal(calls, 1);
  const ok = withClockSkewRetry((async () => reply(200, '[1]')) as unknown as typeof fetch, 1);
  assert.equal(await (await ok('https://db/x')).text(), '[1]');
});
