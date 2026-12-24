import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicReview, showable, type Enquiry } from './service';

const review: Enquiry = {
  id: '20261225120000-abcdef12', createdAt: '2026-12-25T12:00:00.000Z', topic: 'review', name: 'Anneke de Vries', email: 'anneke@example.com',
  title: 'De Zee', formats: [], trimSize: '', paper: '', pages: null, message: 'Prachtig luisterboek.', status: 'new', answeredAt: null, answeredBy: null,
  consent: true, featured: true,
};

test('only a consented review the owner chose is shown on the site', () => {
  assert.equal(showable(review), true);
  assert.equal(showable({ ...review, consent: false }), false, 'no consent, never shown');
  assert.equal(showable({ ...review, featured: false }), false, 'not chosen by the owner');
  assert.equal(showable({ ...review, topic: 'audiobook' }), false, 'only reviews');
});

test('the site gets first name, book title and the words, never the email or full name', () => {
  const p = publicReview(review);
  assert.deepEqual(p, { id: review.id, firstName: 'Anneke', title: 'De Zee', text: 'Prachtig luisterboek.', at: review.createdAt });
  assert.ok(!JSON.stringify(p).includes('example.com') && !JSON.stringify(p).includes('Vries'));
});
