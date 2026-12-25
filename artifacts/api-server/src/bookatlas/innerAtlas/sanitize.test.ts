import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitize } from './sanitize';

test('keeps a valid save as it is', () => {
  const ok = { deck: 'writers', repeat: 21, levels: { 'calm:0': 'bridge' }, ratings: [{ day: '2026-12-25', id: 'calm:0', tier: 'bridge', score: 4 }], entries: [{ day: '2026-12-25', kind: 'win', text: 'Wrote 500 words', id: '1766600000000' }] };
  assert.deepEqual(sanitize(ok), ok);
});

test('drops anything malformed and caps sizes', () => {
  const s = sanitize({
    deck: '<script>', repeat: 9999,
    levels: { 'calm:0': 'god-mode', 'bad key': 'peak', 'health:3': 'peak' },
    ratings: [{ day: 'today', id: 'calm:0', tier: 'peak', score: 5 }, { day: '2026-12-25', id: 'calm:1', tier: 'peak', score: 9 }],
    entries: [{ day: '2026-12-25', kind: 'hack', text: 'x', id: '1' }, { day: '2026-12-25', kind: 'win', text: '   ', id: '2' }, { day: '2026-12-25', kind: 'win', text: 'a'.repeat(900), id: '3' }],
  });
  assert.equal(s.deck, 'calm');
  assert.equal(s.repeat, 108);
  assert.deepEqual(s.levels, { 'health:3': 'peak' });
  assert.equal(s.ratings.length, 0);
  assert.equal(s.entries.length, 1);
  assert.equal(s.entries[0]!.text.length, 500);
  assert.deepEqual(sanitize(null), { deck: 'calm', repeat: 7, levels: {}, ratings: [], entries: [] });
});

test('keeps the reader’s own statements apart from the notes, so notes never push them out', () => {
  const own = Array.from({ length: 120 }, (_, i) => ({ day: '2026-01-01', kind: 'own', text: `Statement ${i}`, id: `own-${i + 1}` }));
  const notes = Array.from({ length: 600 }, (_, i) => ({ day: '2026-12-25', kind: 'win', text: `Win ${i}`, id: `n${i}` }));
  const s = sanitize({ entries: [...own, ...notes] });
  assert.equal(s.entries.filter((e) => e.kind === 'own').length, 100);
  assert.equal(s.entries.filter((e) => e.kind === 'win').length, 500);
  assert.equal(s.entries.find((e) => e.kind === 'own')!.text, 'Statement 20');
});
