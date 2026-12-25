import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_TEXT, DECKS, TIERS } from './decks';
import { clampRepeat, phaseOf, prune, rate, readyFor, suggestion, type Rating } from './innerAtlas';

test('every deck has the same statements, all three tiers, in English, Dutch and French', () => {
  for (const deck of DECKS) {
    const n = ALL_TEXT.en[deck.id].length;
    assert.ok(n >= 8, `${deck.id} has at least 8 statements`);
    for (const lang of ['nl', 'fr'] as const) {
      assert.equal(ALL_TEXT[lang][deck.id].length, n, `${lang} ${deck.id}`);
      for (const st of ALL_TEXT[lang][deck.id]) for (const tier of TIERS) assert.ok(st[tier].trim().length > 5, `${lang} ${deck.id} ${tier}`);
    }
  }
});

test('tense and scattered readers get calm, grounded statements and slower breathing', () => {
  assert.deepEqual(suggestion('tense', 3), { deck: 'calm', tier: 'grounded', breath: '478' });
  assert.equal(suggestion('scattered', 5).deck, 'calm');
  assert.equal(suggestion('flow', 5).tier, 'peak');
  assert.equal(suggestion('grounded', 1).tier, 'grounded');
});

test('a statement moves up only after feeling true on three different days', () => {
  const r = (day: string, score: number): Rating => ({ day, id: 'calm:0', tier: 'grounded', score });
  assert.equal(readyFor([r('2026-12-01', 5), r('2026-12-01', 5), r('2026-12-02', 4)], 'calm:0', 'grounded'), null, 'two days are not enough');
  assert.equal(readyFor([r('2026-12-01', 5), r('2026-12-02', 4), r('2026-12-03', 4)], 'calm:0', 'grounded'), 'bridge');
  assert.equal(readyFor([r('2026-12-01', 3), r('2026-12-02', 3), r('2026-12-03', 3)], 'calm:0', 'grounded'), null, 'low scores do not count');
  assert.equal(readyFor([], 'calm:0', 'peak'), null, 'peak is the top');
});

test('a new score the same day replaces the earlier one', () => {
  const a = rate([], { day: '2026-12-01', id: 'x', tier: 'bridge', score: 2 });
  assert.deepEqual(rate(a, { day: '2026-12-01', id: 'x', tier: 'bridge', score: 5 }), [{ day: '2026-12-01', id: 'x', tier: 'bridge', score: 5 }]);
});

test('repeat count is a whole number from 1 to 108', () => {
  assert.equal(clampRepeat(0), 1);
  assert.equal(clampRepeat(500), 108);
  assert.equal(clampRepeat('21'), 21);
  assert.equal(clampRepeat('abc'), 7);
});

test('time of day and a year of history', () => {
  assert.equal(phaseOf(7), 'morning');
  assert.equal(phaseOf(14), 'day');
  assert.equal(phaseOf(22), 'evening');
  const kept = prune({ deck: 'calm', repeat: 7, levels: {}, ratings: [{ day: '2024-01-01', id: 'x', tier: 'peak', score: 5 }], entries: [] }, '2026-12-25');
  assert.equal(kept.ratings.length, 0);
});
