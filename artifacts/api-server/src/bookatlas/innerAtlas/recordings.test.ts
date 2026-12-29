import test from 'node:test';
import assert from 'node:assert/strict';
import { LINK_SECONDS, RECORDINGS, isRecordingId, recordingLink } from './recordings.js';
import { accessFor } from '../../auth/policy.js';

test('only the two recorded scripts have a recording; their links last long enough for the longest sleep timer', async () => {
  assert.deepEqual(Object.keys(RECORDINGS).sort(), ['blood-code', 'kids-bedtime']);
  assert.ok(isRecordingId('blood-code'));
  assert.ok(!isRecordingId('wealth'));
  assert.ok(!isRecordingId('constructor'));
  assert.ok(LINK_SECONDS >= 60 * 60 + 15 * 60);
  for (const key of Object.values(RECORDINGS)) assert.match(key, /^recordings\/[a-z-]+-en\.mp3$/);
});

test('recording links are for signed-in readers only', () => {
  assert.equal(accessFor('GET', '/api/inner-atlas/recordings/blood-code'), 'reader');
  assert.notEqual(accessFor('POST', '/api/inner-atlas/recordings/blood-code'), 'public');
});

test('without storage there is no link', async () => {
  if (process.env.SUPABASE_URL) return;
  assert.equal(await recordingLink('kids-bedtime'), null);
});
