import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { STUDY_LEVELS, STUDY_SUBJECTS, type StudyLevel, type StudySubject } from '@workspace/bookatlas-catalog/study';
import { DUTCH_BOOKS, fitsSubject } from './dutchBookList';

test('every Dutch study book has a known level and subject, a page of its publisher and a cover the site may show', () => {
  const csp = [readFileSync(new URL('../../../../../vercel.json', import.meta.url), 'utf8'), readFileSync(new URL('../../../../api-server/src/middlewares/pageCsp.ts', import.meta.url), 'utf8')];
  for (const b of DUTCH_BOOKS) {
    assert.ok(b.levels.length && b.levels.every((l) => (STUDY_LEVELS.nl as readonly string[]).includes(l)), b.title);
    assert.ok((STUDY_SUBJECTS as readonly string[]).includes(b.subject), b.title);
    assert.match(b.url, /^https:\/\/(www\.noordhoff\.nl|malmberg\.nl|www\.thiememeulenhoff\.nl|examenbundel\.nl)\//);
    if (b.cover) for (const text of csp) assert.ok(text.includes(new URL(b.cover).origin), `${b.cover} is not in the security policy`);
  }
  assert.equal(new Set(DUTCH_BOOKS.map((b) => b.url)).size, DUTCH_BOOKS.length, 'each book has its own page');
  // No list for mbo and higher education yet: BooksPanel shows the shop shelves only.
  for (const level of STUDY_LEVELS.nl.filter((l) => l !== 'mbo' && l !== 'nl-higher')) assert.ok(DUTCH_BOOKS.some((b) => b.kind === 'exam' && b.levels.includes(level)) && DUTCH_BOOKS.some((b) => b.kind === 'method' && b.levels.includes(level)), level);
});

test('Binas is only shown for the exams where it is allowed (Stcrt. 2025, 22373)', () => {
  const aids = (level: StudyLevel, subject: StudySubject | '') => DUTCH_BOOKS.filter((b) => b.kind === 'aid' && b.levels.includes(level) && fitsSubject(b, level, subject)).map((b) => b.title);
  assert.deepEqual(aids('havo', 'biology'), ['Binas havo/vwo']);
  assert.deepEqual(aids('vmbo-bb', 'physics'), ['Binas vmbo-basis NaSk 1']);
  assert.deepEqual(aids('vmbo-gl', 'chemistry'), ['Binas vmbo-kgt NaSk 1 en NaSk 2']);
  for (const [level, subject] of [['vmbo-gl', 'biology'], ['vmbo-bb', 'chemistry'], ['vmbo-kb', 'chemistry'], ['havo', 'history']] as const) assert.deepEqual(aids(level, subject), [], `${level} ${subject}`);
});
