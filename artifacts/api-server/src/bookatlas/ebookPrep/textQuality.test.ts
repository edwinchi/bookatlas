// Manuscript quality checks (2026-12-29), with the problems found by hand in The Revelation Protocol as cases.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEXT_CHECKS, cleanParagraphs, parseDoc, renderDoc } from './textQuality.js';

const clean = (paragraphs: string[], language = 'English') => cleanParagraphs(paragraphs, language);
const long = 'The breaking of the second seal activates the Emotional and Astral Body within the human field.';

test('a page that needs nothing comes back byte for byte', () => {
  const html = '<html><body><h1 id="c1">Chapter 1</h1>\n<p class="x">A <em>whole</em> sentence.</p><div><p>Another one.</p></div><ol><li>first</li><li>second</li></ol></body></html>';
  const doc = parseDoc('c.xhtml', html);
  for (const check of TEXT_CHECKS) assert.deepEqual(check.run([doc], 'en', true).changes, [], check.id);
  assert.equal(renderDoc(doc), html);
});

test('joins sentences a PDF split over two paragraphs, and leaves verse and headings alone', () => {
  const out = clean([
    'Redeemed by Blood (Liquid Light): In 12D science, "Blood" is the carrier wave of the soul\'s signature in matter. To be',
    'redeemed by blood is to have the Life Force itself purified.',
    'The Pair of Balances: These represent the Scales of Motive and Consequence. This seal brings an end to spiritual',
    '"entitlement" or fragmented manifestation.',
    'Waving a palm, the Palms represent Coherent Heart‑',
    'Waves. It is the victory of the calm.',
    'The 5D Transition: The "voice of a great multitude" is described as the "voice of many waters" and "mighty',
    '1 thunderings." In physics, this is Constructive Interference.',
    'the fog comes',
    'on little cat feet',
    'Practice: The Rider’s Decree',
    'To anchor the frequency of the White Horseman:',
  ]);
  assert.deepEqual(out.paragraphs, [
    'Redeemed by Blood (Liquid Light): In 12D science, "Blood" is the carrier wave of the soul\'s signature in matter. To be redeemed by blood is to have the Life Force itself purified.',
    'The Pair of Balances: These represent the Scales of Motive and Consequence. This seal brings an end to spiritual "entitlement" or fragmented manifestation.',
    'Waving a palm, the Palms represent Coherent Heart‑Waves. It is the victory of the calm.',
    'The 5D Transition: The "voice of a great multitude" is described as the "voice of many waters" and "mighty thunderings." In physics, this is Constructive Interference.',
    'the fog comes', 'on little cat feet', 'Practice: The Rider’s Decree', 'To anchor the frequency of the White Horseman:',
  ]);
  assert.ok(out.changes.some((c) => c.startsWith('Joined 4 sentences')));
  assert.ok(out.changes.includes('Removed 1 stray footnote numbers left by the PDF.'));
});

test('removes a paragraph printed twice close together, keeps repeated scripture and reports distant repeats', () => {
  const blessing = 'To integrate the Fifth Seal, you must offer sanctuary to the "souls" of your own past, gently and without hurry.';
  const verse = '“And when he had opened the fifth seal, I saw under the altar the souls of them that were slain for the word of God.”';
  const out = clean([blessing, 'Something else entirely, written once and only once in this chapter.', blessing, verse, 'In between.', verse]);
  assert.deepEqual(out.paragraphs, [blessing, 'Something else entirely, written once and only once in this chapter.', verse, 'In between.', verse]);
  assert.ok(out.changes.some((c) => c.startsWith('Removed a paragraph printed twice')));
});

test('removes a sentence printed twice inside one paragraph', () => {
  const out = clean(['Blink and you lose it. It makes you "blink" and lose the steady gaze of your own unique mission. It makes you "blink" and lose the steady gaze of your own unique mission. Stay steady.']);
  assert.deepEqual(out.paragraphs, ['Blink and you lose it. It makes you "blink" and lose the steady gaze of your own unique mission. Stay steady.']);
});

test('removes editor’s notes and chat lines, and rewrites "Are you ready" questions', () => {
  const out = clean([
    'Practice: The Heart Sanctuary Blessing',
    '(DUPLICATE — same five-step blessing appears just above; cut one block or merge.) To integrate the Fifth Seal and offer sanctuary:',
    'NOTE — this pineal block repeats chapter 11; consider cutting.',
    'The silence is the womb of the Trumpets. Are you ready to transition from the Seals to the Trumpets? Let’s dive in!',
    'The field is ionized. Are you ready for the Third Trumpet (Verse 10), where the star called Wormwood falls?',
    'The Lower Quaternary is now cleared. Let us proceed to to proceed to the Fifth Seal. Let is proceed together.',
    'Would you like me to write the next chapter? I hope this helps!',
  ]);
  assert.deepEqual(out.paragraphs, [
    'Practice: The Heart Sanctuary Blessing',
    'To integrate the Fifth Seal and offer sanctuary:',
    'The silence is the womb of the Trumpets. Are you ready to transition from the Seals to the Trumpets?',
    'The field is ionized. Next comes the Third Trumpet (Verse 10), where the star called Wormwood falls.',
    'The Lower Quaternary is now cleared. Let us proceed to the Fifth Seal. Let us proceed together.',
  ]);
  // The question that cannot be rewritten safely is left for the author.
  assert.ok(out.left.some((l) => l.includes('Are you ready to transition')));
});

test('removes picture credits only when there is no picture', () => {
  const html = '<body><p>Image by Shutterstock</p><p>' + long + '</p><p><img src="a.jpg" alt=""/></p><p>Photo by Ada Writer</p></body>';
  const doc = parseDoc('c.xhtml', html);
  const check = TEXT_CHECKS.find((c) => c.id === 'orphan-credits')!;
  assert.equal(check.run([doc], 'en', true).changes.length, 1);
  assert.equal(renderDoc(doc), '<body><p>' + long + '</p><p><img src="a.jpg" alt=""/></p><p>Photo by Ada Writer</p></body>');
});

test('renumbers a list that repeats a number, and leaves two lists in a row alone', () => {
  const out = clean(['1. The Center: sit still.', '1. The Crown Expansion: rise.', '2. The Amen Exhale: breathe.', '3. The Decree: speak.', 'Then:', '1. one', '2. two', '3. three', '1. again', '2. again']);
  assert.deepEqual(out.paragraphs.slice(0, 4), ['1. The Center: sit still.', '2. The Crown Expansion: rise.', '3. The Amen Exhale: breathe.', '4. The Decree: speak.']);
  assert.deepEqual(out.paragraphs.slice(5), ['1. one', '2. two', '3. three', '1. again', '2. again']);
});

test('repairs web addresses missing "//", in text and links', () => {
  const doc = parseDoc('c.xhtml', '<p>Visit <a href="https:booksatlas.shop">https:booksatlas.shop</a> today.</p>');
  TEXT_CHECKS.find((c) => c.id === 'broken-links')!.run([doc], 'en', true);
  assert.equal(renderDoc(doc), '<p>Visit <a href="https://booksatlas.shop">https://booksatlas.shop</a> today.</p>');
});

test('the checks report what the fixes then clear', () => {
  const html = '<p>' + long + ' It ends with a spiritual and</p><p>practical meaning for every reader of the book.</p><p>Image by Shutterstock</p>';
  const doc = parseDoc('c.xhtml', html);
  const before = TEXT_CHECKS.flatMap((c) => c.run([doc], 'en', false).issues);
  assert.equal(before.length, 2);
  for (const c of TEXT_CHECKS) c.run([doc], 'en', true);
  assert.deepEqual(TEXT_CHECKS.flatMap((c) => c.run([doc], 'en', false).issues), []);
});

test('never joins a title to its byline, or a heading to the paragraph under it', () => {
  const paragraphs = [
    'The Sovereign Mind: How to Reclaim Your Mind, Your Field, and Your Power', 'by', 'Ada Writer',
    'Prayers for the Service of Peace in the Hour We Are Living In', 'Peace is not merely a distant goal that we seek, but a means by which we arrive at that goal.',
  ];
  assert.deepEqual(clean(paragraphs).paragraphs, paragraphs);
});

// Lessons from the full edit of The Revelation Protocol (owner request 2026-12-30).
test('repairs hyphens, compounds, markdown and steps printed together', () => {
  const out = clean(['The voice of self- judgment and selfawareness is **loud** here, in pre- and post-war years.',
    '2. Audit your habits: Ask whether they nurture you. 3. Accept the Reward: Practice the art of receiving.']);
  assert.deepEqual(out.paragraphs, ['The voice of self-judgment and self-awareness is loud here, in pre- and post-war years.',
    '2. Audit your habits: Ask whether they nurture you.', '3. Accept the Reward: Practice the art of receiving.']);
});

test('sets quotation marks one way, whatever mix they came in', () => {
  const out = clean(['He said "yes" and “no" and "maybe”.', ...Array.from({ length: 10 }, (_, i) => `Line ${i}: don't say "never" again... it's over.`), 'A 6" x 9" page.']);
  assert.equal(out.paragraphs[0], 'He said “yes” and “no” and “maybe”.');
  assert.equal(out.paragraphs[1], 'Line 0: don’t say “never” again… it’s over.');
  assert.match(out.paragraphs.at(-1)!, /^A 6" x 9/);
  assert.deepEqual(clean(out.paragraphs).changes, [], 'a second run changes nothing');
});

test('reports glued headings, references outside the book, missing pictures, unfinished sentences and impossible verses', () => {
  const { left } = clean([
    'The Great Airing Out What emerges from the abyss is overwhelming at first.',
    'This is the noise defined in your diagnostic.',
    'As shown in the image, the gland sits in the middle.',
    'See Revelation 21:28 and Revelation 22:17.',
    'The Lamb of God is a symbol that readers know.',
    'This paragraph is long enough to be a real one in a real book, and it goes on and on until it suddenly comes to a stop on the',
  ]);
  assert.equal(left.length, 5, left.join('\n'));
  assert.match(left.join('\n'), /“The Great Airing Out”/);
  assert.match(left.join('\n'), /: Revelation 21:28$/m);
});

test('a sub-bullet after a colon stays on its own line', () => {
  const list = ['The Smoke and the "No Entry" Protocol, also known as Radiation Containment:', 'o The Physics: The Temple fills with smoke, and nobody may enter.'];
  assert.deepEqual(clean(list).paragraphs, list);
});

// Found by the review before release, 2026-12-30: the automatic fixes must leave correct text alone.
test('leaves hanging hyphens, addresses, censored words and scene breaks alone', () => {
  const keep = ['Het geldt voor binnen- als buitenland, zowel in- als uitvoer.', 'Man kann ein- und ausgehen, an- oder abmelden.', 'It is a long- versus short-term choice.',
    'Visit www.selfmastery.com or https://selfdiscovery.org/start, mail info@selfhealing.org and use #selfworth.', '"F**k this," he said. "I am so f**king tired."', '# # #'];
  assert.deepEqual(clean(keep).paragraphs, keep);
});

test('sets apostrophes and interrupted speech the right way round', () => {
  const lines = ["Get 'em now 'cause it's rock 'n' roll, 'til dawn.", '"I thought—" she stopped. "Never mind.', `"'Stop' is what he said," she whispered.`];
  const out = clean([...lines, ...Array.from({ length: 10 }, (_, i) => `Line ${i}: do not say "never" again.`)]).paragraphs;
  assert.deepEqual(out.slice(0, 3), ['Get ’em now ’cause it’s rock ’n’ roll, ’til dawn.', '“I thought—” she stopped. “Never mind.', '“‘Stop’ is what he said,” she whispered.']);
});

test('a sum or a list after a colon is not a stray footnote number', () => {
  const lines = ['The number is derived from 12 times 12 times 1,000:', '12 x 12: Represents the 12 strands and the 12 tones of the human family.'];
  assert.deepEqual(clean(lines).paragraphs, lines);
});
