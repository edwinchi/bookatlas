import test from 'node:test';
import assert from 'node:assert/strict';
import { speakable, speakableLanguage } from '@workspace/bookatlas-catalog/speakable';

// The owner's audiobook rules: docs/audiobook-manuscript-rules.md.
test('formatting, symbols and markers are not read aloud', () => {
  assert.equal(speakable('## The **first** day'), 'The first day');
  assert.equal(speakable('- A list item'), 'A list item');
  assert.equal(speakable('• Reduce waste ★'), 'Reduce waste');
  assert.equal(speakable('She *never* gave up → she won ✓'), 'She never gave up she won');
  assert.equal(speakable('The kingdom fell.[12] Its people scattered.'), 'The kingdom fell. Its people scattered.');
  assert.equal(speakable('As Budge wrote¹, the heart was weighed.'), 'As Budge wrote, the heart was weighed.');
  assert.equal(speakable('Read more at https://example.com/page or www.example.org today.'), 'Read more at or today.');
  assert.equal(speakable('<p>Hello <em>world</em></p>'), 'Hello world');
  assert.equal(speakable('BooksAtlas™ © 2026'), 'BooksAtlas 2026');
  assert.equal(speakable('* * *'), '');
  assert.equal(speakable('Page 12'), '');
});

test('lines that are production instructions are dropped; sentences mentioning such words are kept', () => {
  for (const line of ['Insert pause.', '[Pause for three seconds]', 'Background music begins', 'See illustration below.', 'Page break', 'Narrator note:', '[Illustration: The cottage]']) {
    assert.equal(speakable(line), '', line);
  }
  assert.equal(speakable('She heard the background music begin and smiled.'), 'She heard the background music begin and smiled.');
});

test('signs, units, times, eras and abbreviations are written as words in the book’s language', () => {
  const en = speakableLanguage('English');
  assert.equal(speakable('Bread & butter cost $5, up 25%.', en), 'Bread and butter cost 5 dollars, up 25 percent.');
  assert.equal(speakable('The fee is 5,000 FCFA.', en), 'The fee is 5,000 CFA francs.');
  assert.equal(speakable('Built in 450 BCE, restored in 100 CE.', en), 'Built in 450 before the Common Era, restored in 100 Common Era.');
  assert.equal(speakable('We met at 10:30 AM and walked 5 km.', en), 'We met at 10:30 in the morning and walked 5 kilometres.');
  assert.equal(speakable('Dr. Mensah, e.g. a healer, vs. the priest.', en), 'Doctor Mensah, for example, a healer, versus the priest.');
  assert.equal(speakable('The war lasted 1914–1918.', en), 'The war lasted 1914 to 1918.');
  assert.equal(speakable('He/she may choose and/or wait.', en), 'He or she may choose and or wait.');
  assert.equal(speakable('Het kost € 5 & 10%.', speakableLanguage('Dutch')), 'Het kost 5 euro en 10 procent.');
  assert.equal(speakable('Il coûte 5 € et 10 %.', speakableLanguage('French')).includes('10 pour cent'), true);
});

test('the author’s punctuation and numbers stay as written', () => {
  const en = speakableLanguage('en');
  assert.equal(speakable('“Run!” she cried — and they ran; nobody looked back… In 1789, 1,500 people waited.', en),
    '“Run!” she cried — and they ran; nobody looked back… In 1789, 1,500 people waited.');
  assert.equal(speakable('Is it true? Yes: it is.', en), 'Is it true? Yes: it is.');
});

test('without a known language only removals happen, never English words in another language', () => {
  assert.equal(speakable('Kitabu & kalamu 25%'), 'Kitabu & kalamu 25%');
  assert.equal(speakableLanguage('Swahili'), null);
});

test('the studio narration sends the voice only speakable text, in the book’s language', async () => {
  const { planSegments, segmentText } = await import('./plan.js');
  const chapters = [{ title: '## Chapter **One**', content: ['* * *', 'Insert pause.', 'Kofi paid $5 & smiled.[3]', 'See https://example.com for more.'] }];
  const [segment] = planSegments(chapters);
  assert.ok(segment);
  assert.equal(segmentText(chapters, segment!, 'en'), 'Chapter One.\n\nKofi paid 5 dollars and smiled.\n\nSee for more.');
  assert.equal(segmentText(chapters, segment!, null), 'Chapter One.\n\nKofi paid $5 & smiled.\n\nSee for more.', 'no English words without the book’s language');
});
