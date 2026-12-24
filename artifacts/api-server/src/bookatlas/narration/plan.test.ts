import test from 'node:test';
import assert from 'node:assert/strict';
import { CODE_CUE, TABLE_CUE, inPreview, isCodeLike, narrationEstimate, narrationPrice, planSegments, segmentText, spokenParagraphs, wordCount } from './plan.js';
import { pcm16ToMp3, pcmSeconds, toPcm16 } from './mp3.js';

const para = (n: number) => `<p>${'word '.repeat(n).trim()}.</p>`;

test('the service price: Standard €49 up to 60,000 words, €99 up to 150,000, then €5 per extra 10,000; Complete €40 more', () => {
  assert.equal(narrationPrice(55_752), 4900);
  assert.equal(narrationPrice(60_000), 4900);
  assert.equal(narrationPrice(60_001), 9900);
  assert.equal(narrationPrice(150_000), 9900);
  assert.equal(narrationPrice(150_001), 10400);
  assert.equal(narrationPrice(175_000), 11400, '3 blocks of 10,000 over 150,000');
  assert.equal(narrationPrice(60_000, 'complete'), 8900);
  assert.equal(narrationPrice(150_000, 'complete'), 13900);
});

test('code examples and tables are not read aloud: one short cue each, and their words are not charged', () => {
  const code = 'const total = items.reduce((sum, i) => sum + i.price, 0);\nif (total > 100) { console.log(total); }';
  const cells = ['Name', 'Price', 'Format', 'Codex', '9.36', 'EPUB', 'Scroll', '9.99', 'PDF'];
  const chapter = { title: 'Code', content: ['<p>Here is how the cart adds prices.</p>', `<pre>${code}</pre>`, `<pre>${code}</pre>`, ...cells, '<p>That is all.</p>'] };
  const spoken = spokenParagraphs(chapter);
  assert.equal(spoken[1], CODE_CUE);
  assert.equal(spoken[2], '', 'a run of code gets one cue');
  assert.equal(spoken[3], TABLE_CUE);
  assert.ok(spoken.slice(4, 12).every((t) => t === ''));
  assert.equal(spoken.at(-1), 'That is all.');
  assert.equal(wordCount([chapter]), 7 + 3, 'only the prose is charged');
  assert.ok(!isCodeLike('I AM the Field. I AM the Instrument.'), 'ordinary sentences are read');
  assert.ok(!segmentText([chapter], planSegments([chapter])[0]!).includes('console.log'));
});

test('the Gemini cost estimate for a 55,000-word book is about US$10, about 6 hours', () => {
  const e = narrationEstimate(55_000);
  assert.ok(e.seconds > 6 * 3600 - 600 && e.seconds < 6 * 3600 + 600);
  assert.ok(e.micros > 9_500_000 && e.micros < 10_500_000, `${e.micros}`);
  assert.equal(e.reserveMicros, Math.ceil(e.micros * 1.5));
});

test('segments are whole paragraphs from one chapter, about 1,200 characters, and cover every paragraph once', () => {
  const chapters = [
    { title: 'Dedication', content: [para(5)] },
    { title: 'One', content: [para(100), para(100), para(100), '<p> </p>', para(400)] },
    { title: 'Two', content: [para(50)] },
  ];
  const segs = planSegments(chapters);
  assert.ok(segs.every((s) => s.chars <= 1_200 || s.from === s.to), 'within the size, unless one paragraph is longer');
  const covered = segs.flatMap((s) => Array.from({ length: s.to - s.from + 1 }, (_, i) => `${s.chapter}:${s.from + i}`));
  assert.equal(new Set(covered).size, covered.length, 'no paragraph twice');
  for (const [ci, c] of chapters.entries()) c.content.forEach((p, pi) => { if (p.replace(/<[^>]+>|\s/g, '')) assert.ok(covered.includes(`${ci}:${pi}`), `${ci}:${pi} narrated`); });
  assert.match(segmentText(chapters, segs.find((s) => s.chapter === 1)!), /^One\.\n\nword/, 'a chapter starts with its title');
  assert.equal(wordCount(chapters), 5 + 300 + 400 + 50);
  const preview = [chapters[0]!, { ...chapters[1]!, content: chapters[1]!.content.slice(0, 2) }];
  assert.deepEqual(segs.map((s) => inPreview(s, preview)), segs.map((s) => s.chapter === 0 || (s.chapter === 1 && s.to < 2)));
});

test('Gemini PCM becomes a compact MP3', () => {
  const rate = 24_000, seconds = 2;
  const pcm = new Uint8Array(rate * seconds * 2);
  const view = new DataView(pcm.buffer);
  for (let i = 0; i < rate * seconds; i += 1) view.setInt16(i * 2, Math.round(Math.sin((i / rate) * 2 * Math.PI * 440) * 8000), true);
  const { pcm: raw, sampleRate } = toPcm16(pcm, 'audio/L16;codec=pcm;rate=24000');
  assert.equal(pcmSeconds(raw, sampleRate), 2);
  const mp3 = pcm16ToMp3(raw, sampleRate);
  assert.ok(mp3[0] === 0xff && (mp3[1]! & 0xe0) === 0xe0, 'starts with an MPEG frame');
  assert.ok(mp3.length > 10_000 && mp3.length < 22_000, `${mp3.length} bytes for 2 s at 64 kbps`);
});
