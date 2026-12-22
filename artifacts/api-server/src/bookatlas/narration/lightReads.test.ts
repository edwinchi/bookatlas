import test from 'node:test';
import assert from 'node:assert/strict';

// 2026-12-23, after the database outage: lists and status checks read narrations without their part lists.
test('narration lists and status checks leave the part list out; the narrator list still knows the voice', async () => {
  const { putObject } = await import('../ebookPrep/store.js');
  const { createRedo, getNarration, getNarrationRow, listWithFirstPart, update, setNarrationCatalog } = await import('./service.js');
  const { createSubmission, saveSubmission } = await import('../ebookPrep/submissions.js');
  const { openForLocal } = await import('./local.js');
  const bookId = 'atlas-ebook-11e11e11';
  const sub = await createSubmission('user_light_reads', 'author@example.com', { title: 'Light Book', author: 'An Author' } as never, null as never);
  await saveSubmission(sub, { status: 'published', book_id: bookId });
  const content = { chapters: [{ title: 'One', content: ['<p>' + 'word '.repeat(900).trim() + '.</p>'] }], imageTypes: {} };
  await putObject(`books/${bookId}/content.json`, new TextEncoder().encode(JSON.stringify(content)), 'application/json');
  setNarrationCatalog({ get: async () => ({ id: bookId, title: 'Light Book', genres: [], language: 'English' }) as never, save: async () => undefined });
  try {
    const n = await createRedo(bookId);
    const row = await getNarrationRow(n.id);
    assert.ok(row && !('segments' in row));
    assert.equal(row!.total, (await getNarration(n.id))!.total, 'the full read still has everything');

    const full = (await getNarration(n.id))!;
    await update(n.id, { done: 1, segments: full.segments.map((s, i) => (i === 0 ? { ...s, provider: 'kokoro-local', kokoroVoice: 'af_heart' } : s)) });
    const listed = (await listWithFirstPart(['approved', 'running'])).find((x) => x.id === n.id)!;
    assert.equal(listed.first_provider, 'kokoro-local');
    assert.ok(!('segments' in listed));
    const local = (await openForLocal()).find((x) => x.id === n.id)!;
    assert.deepEqual([local.done, local.localParts, local.otherParts], [1, 1, 0]);
  } finally {
    setNarrationCatalog(null);
  }
});
