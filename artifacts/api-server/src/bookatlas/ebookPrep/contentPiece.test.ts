import test from 'node:test';
import assert from 'node:assert/strict';
import { contentPiece } from './service.js';

const chapter = (n: number, chars: number) => ({ title: `Chapter ${n}`, content: ['x'.repeat(chars)] });

test('a long book is sent in pieces that together hold every chapter once, in order', () => {
  const chapters = Array.from({ length: 10 }, (_, i) => chapter(i, 1000));
  const seen: string[] = [];
  let from: number | null = 0;
  let pieces = 0;
  while (from !== null) {
    const piece: { chapters: typeof chapters; next: number | null } = contentPiece(chapters, from, 3000);
    assert.ok(piece.chapters.length >= 1 && piece.chapters.length <= 2, 'each piece stays within the budget');
    seen.push(...piece.chapters.map((c) => c.title));
    from = piece.next;
    pieces++;
  }
  assert.deepEqual(seen, chapters.map((c) => c.title));
  assert.equal(pieces, 5);
});

test('a short book is one piece, and a chapter larger than the budget still goes out on its own', () => {
  const short = [chapter(1, 10), chapter(2, 10)];
  assert.deepEqual(contentPiece(short, 0), { chapters: short, next: null });
  const huge = [chapter(1, 5000), chapter(2, 10)];
  assert.deepEqual(contentPiece(huge, 0, 3000), { chapters: [huge[0]], next: 1 });
  assert.deepEqual(contentPiece(huge, 5, 3000), { chapters: [], next: null }, 'past the end is empty');
});
