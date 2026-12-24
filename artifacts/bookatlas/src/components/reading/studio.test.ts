import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOOK_TOOLS, keepNewest, studioBookHref, type MyText } from './studio';
import { TRY_TOOLS } from '../reader/tryTools';

test('a book opens in the reader on the chosen tool and comes back to the Studio', () => {
  assert.equal(studioBookHref('b1', 'fast-read', 'en'), '/?open=b1&tool=fast-read&back=ri');
  assert.equal(studioBookHref('b 2', 'read', 'nl'), '/nl?open=b+2&back=ri');
  assert.equal(studioBookHref('b1', 'quiz', 'fr', '/app'), '/app/fr?open=b1&tool=quiz&back=ri');
});

test('every reader tool in the Studio is one the reader knows how to open', () => {
  for (const t of BOOK_TOOLS.filter((x) => x.where === 'reader' && x.id !== 'read')) assert.ok((TRY_TOOLS as readonly string[]).includes(t.id), t.id);
});

test('texts: newest opened first, and only the newest are kept', () => {
  const t = (id: string, openedAt: string): MyText => ({ id, title: id, paragraphs: [], words: 0, cut: false, addedAt: '2026-01-01', openedAt });
  assert.deepEqual(keepNewest([t('a', '2026-01-02'), t('b', '2026-03-01'), t('c', '2026-02-01')], 2).map((x) => x.id), ['b', 'c']);
});
