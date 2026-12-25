import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enquiryEmail } from './notify';
import type { Enquiry } from './service';

const base: Enquiry = {
  id: '20261224120000-abcdef12', createdAt: '2026-12-24T12:00:00.000Z', topic: 'translation', name: 'Ada', email: 'ada@example.com',
  title: 'The Lake', formats: [], trimSize: '', paper: '', pages: 220, message: 'Please translate my novel.',
  status: 'new', answeredAt: null, answeredBy: null, languages: ['nl', 'fr'],
};

test('a translation enquiry tells the team which languages are asked for', () => {
  const mail = enquiryEmail(base, 'https://booksatlas.app');
  assert.match(mail.subject, /^New book enquiry: Translate my book – The Lake \(from Ada\)$/);
  assert.match(mail.text, /into Dutch, French/);
  assert.equal(mail.reply_to, 'ada@example.com');
});

test('older enquiries without languages still read normally', () => {
  const { languages: _omit, ...old } = base;
  const mail = enquiryEmail({ ...old, topic: 'print' }, 'https://booksatlas.app');
  assert.doesNotMatch(mail.text, /into /);
});

test('an audiobook request names the chosen voice and character voices for the narrator', () => {
  const mail = enquiryEmail({ ...base, topic: 'audiobook', languages: undefined, voice: 'bf_emma', characterVoices: true, tier: 'complete' }, 'https://booksatlas.app');
  assert.match(mail.text, /Complete package · voice Emma \(British, female; --voice bf_emma\) · character voices/);
});

test('an enquiry from an ad says which campaign brought it', () => {
  const mail = enquiryEmail({ ...base, topic: 'audiobook', languages: undefined, voice: 'nl_BE-nathalie-medium', tier: 'standard', campaign: 'luisterboek-nl' }, 'https://booksatlas.app');
  assert.match(mail.text, /Standard package · voice Nathalie \(Flemish, female; --voice nl_BE-nathalie-medium\) · campaign luisterboek-nl/);
});

test('the Dutch launch bundle is named in the team email', () => {
  const mail = enquiryEmail({ ...base, topic: 'audiobook', languages: undefined, voice: 'nl_BE-nathalie-medium', tier: 'standard', bundle: 'nl-launch' }, 'https://booksatlas.app');
  assert.match(mail.text, /Dutch launch bundle \(audiobook \+ print-ready package\) · voice Nathalie/);
});

test('a review says plainly whether it may be published', () => {
  const yes = enquiryEmail({ ...base, topic: 'review', languages: undefined, consent: true, message: 'Prachtig luisterboek, snel geleverd.' }, 'https://booksatlas.app');
  assert.match(yes.subject, /^New book enquiry: Author review/);
  assert.match(yes.text, /MAY BE PUBLISHED with first name and book title \(consent given\)/);
  const no = enquiryEmail({ ...base, topic: 'review', languages: undefined, consent: false }, 'https://booksatlas.app');
  assert.match(no.text, /not for publication/);
});

test('an early-access reservation names the package', () => {
  const mail = enquiryEmail({ ...base, topic: 'launch', languages: undefined, launchTier: 'silver' }, 'https://booksatlas.app');
  assert.match(mail.subject, /^New book enquiry: Early access launch package/);
  assert.match(mail.text, /Silver: launch kit \(€29 founding price\)/);
});
