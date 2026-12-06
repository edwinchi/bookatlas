import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPassingDbError } from './store';

test('catalogue: only database errors that pass by themselves are tried again', () => {
  assert.equal(isPassingDbError({ code: 'PGRST303', message: 'JWT issued at future' }), true);
  assert.equal(isPassingDbError({ message: 'TypeError: fetch failed' }), true);
  assert.equal(isPassingDbError({ code: '42P01', message: 'relation does not exist' }), false);
  assert.equal(isPassingDbError({}), false);
});

test('catalogue: a page past the database’s estimated count still loads (30 books estimated at 24)', async () => {
  const { postgresCatalog } = await import('./store');
  const ids = Array.from({ length: 30 }, (_, i) => `book-${String(i).padStart(2, '0')}`);
  const fake = {
    from: () => ({
      select(cols: string, opts?: { count?: string }) {
        const q: Record<string, unknown> = { picked: ids };
        const self = new Proxy(q, {
          get(t, k) {
            if (k === 'range') return async (a: number, b: number) => (opts?.count && a >= 24
              ? { data: null, count: null, error: { code: 'PGRST103', message: 'Requested range not satisfiable' } }
              : { data: ids.slice(a, b + 1).map((id) => ({ id })), count: opts?.count ? 24 : null, error: null });
            if (k === 'then') return cols === 'id,card' ? (ok: (v: unknown) => void) => ok({ data: (t.picked as string[]).map((id) => ({ id, card: { id } })), error: null }) : undefined;
            if (k === 'in') return (_c: string, v: string[]) => { t.picked = v; return self; };
            return () => self;
          },
        });
        return self;
      },
    }),
    rpc: async () => ({ data: [], error: null }),
  };
  const catalog = postgresCatalog(fake as never);
  const page2 = await catalog.search({ page: 2, limit: 24 } as never);
  assert.deepEqual(page2.books.map((b) => b.id), ids.slice(24));
  assert.equal(page2.hasMore, false);
  assert.equal(page2.total, 30);
});
