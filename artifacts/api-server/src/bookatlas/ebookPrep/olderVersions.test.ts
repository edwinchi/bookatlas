import { test } from 'node:test';
import assert from 'node:assert/strict';
import { olderVersions } from './service';
import type { Submission } from './submissions';

const row = (id: string, status: Submission['status'], created: string, bookId: string | null, replaces?: string) =>
  ({ id, status, created_at: created, book_id: bookId, data: { replacesBookId: replaces } }) as unknown as Submission;

test('everything older than the newest published version of a book is removed, nothing newer', () => {
  const book = 'atlas-ebook-4049bf92';
  const rows = [
    row('first', 'published', '2026-11-15', book),
    row('second', 'published', '2026-12-10', book, book),
    row('abandoned', 'ready', '2026-12-29T00:16', null, book),
    row('live', 'published', '2026-12-29T00:33', book, book),
    row('next-draft', 'uploading', '2026-12-29T09:00', null, book),
    row('other-book', 'published', '2026-11-01', 'atlas-ebook-00000000'),
  ];
  assert.deepEqual(olderVersions(rows).map((r) => r.id).sort(), ['abandoned', 'first', 'second']);
});

test('a book with no published version keeps all its submissions', () => {
  const rows = [row('draft-a', 'ready', '2026-12-01', null), row('draft-b', 'needs_author', '2026-12-02', null)];
  assert.deepEqual(olderVersions(rows), []);
});
