import test from 'node:test';
import assert from 'node:assert/strict';
import { accessFor } from '../../auth/policy.js';

test('the narrator computer may ask to record a published book again; the route then checks its token', () => {
  assert.equal(accessFor('POST', '/api/internal/narration/local/redo/atlas-ebook-1234abcd'), 'self-service');
  assert.equal(accessFor('POST', '/api/internal/narration/local/redo/not-a-book'), 'admin', 'anything else stays administrator-only');
  assert.equal(accessFor('GET', '/api/internal/narration/local/redo/atlas-ebook-1234abcd'), 'admin');
});
