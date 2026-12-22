import test from 'node:test';
import assert from 'node:assert/strict';
import { accessFor } from '../../auth/policy.js';

test('the narrator computer may ask to record a published book again; the route then checks its token', () => {
  assert.equal(accessFor('POST', '/api/internal/narration/local/redo/atlas-ebook-1234abcd'), 'self-service');
  assert.equal(accessFor('POST', '/api/internal/narration/local/redo/not-a-book'), 'admin', 'anything else stays administrator-only');
  assert.equal(accessFor('GET', '/api/internal/narration/local/redo/atlas-ebook-1234abcd'), 'admin');
});

test('a free classic can be recorded: it goes on the list of the author whose book shares the queue', async () => {
  const { createSubmission, saveSubmission } = await import('../ebookPrep/submissions.js');
  const { putObject } = await import('../ebookPrep/store.js');
  const { createRedo, setNarrationCatalog } = await import('./service.js');
  const author = 'user_redo_classic';
  const sub = await createSubmission(author, 'author@example.com', { title: 'Own Book', author: 'An Author' } as never, null as never);
  await saveSubmission(sub, { status: 'published', book_id: 'atlas-ebook-0be0be0b' });
  const content = { chapters: [{ title: 'One', content: ['<p>' + 'word '.repeat(300).trim() + '.</p>'] }], imageTypes: {} };
  for (const id of ['atlas-ebook-c1a551c0', 'atlas-ebook-0de0de0d']) await putObject(`books/${id}/content.json`, new TextEncoder().encode(JSON.stringify(content)), 'application/json');
  const books: Record<string, unknown> = {
    'atlas-ebook-c1a551c0': { id: 'atlas-ebook-c1a551c0', title: 'How to Live on 24 Hours a Day', genres: ['Self-Improvement & Psychology', 'Free Classics'] },
    'atlas-ebook-0de0de0d': { id: 'atlas-ebook-0de0de0d', title: 'Someone Else’s Book', genres: ['Fiction & Literature'] },
  };
  setNarrationCatalog({ get: async (id) => (books[id] ?? null) as never, save: async () => undefined });
  try {
    await assert.rejects(createRedo('atlas-ebook-c1a551c0'), /one of your own books/, 'without an author in the queue it is refused');
    const n = await createRedo('atlas-ebook-c1a551c0', ['atlas-ebook-c1a551c0', 'atlas-ebook-0be0be0b']);
    assert.equal(n.owner_id, author);
    assert.equal(n.title, 'How to Live on 24 Hours a Day');
    assert.equal(n.price_cents, 0);
    await assert.rejects(createRedo('atlas-ebook-0de0de0d', ['atlas-ebook-0be0be0b']), /Book not found/, 'only free classics, never another author’s book');
  } finally {
    setNarrationCatalog(null);
  }
});
