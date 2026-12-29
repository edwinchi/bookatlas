import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAllPages } from './supabaseClient';

/** A table of `n` rows behind a database that answers at most 1000 rows per request, like PostgREST. */
const table = (n: number) => {
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    const end = Math.min(to + 1, from + 1000, n);
    return { data: Array.from({ length: Math.max(0, end - from) }, (_, i) => from + i), error: null };
  };
  return { page, calls };
};

test('every row is read, beyond the 1000-row answer limit', async () => {
  const t = table(2_345);
  const r = await readAllPages(t.page);
  assert.equal(r.error, null);
  assert.equal(r.data.length, 2_345);
  assert.deepEqual(r.data.slice(998, 1002), [998, 999, 1000, 1001], 'no row skipped or repeated at a page edge');
  assert.equal(t.calls.length, 3);
});

test('an exact multiple of the page size ends with one empty page', async () => {
  const t = table(2_000);
  assert.equal((await readAllPages(t.page)).data.length, 2_000);
  assert.equal(t.calls.length, 3);
});

test('an error stops the read and is returned', async () => {
  let n = 0;
  const r = await readAllPages(async () => (n++ === 0 ? { data: Array(1000).fill(0), error: null } : { data: null, error: new Error('timeout') }));
  assert.ok(r.error);
});

test('the maximum is respected', async () => {
  const t = table(50_000);
  const r = await readAllPages(t.page, 5_000);
  assert.equal(r.data.length, 5_000);
});
