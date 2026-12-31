import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageLines, questionNumbers, questionText, questionWithContext, schemeFor, pagesOfQuestion, schemeNumbers, refsOf, sourcesOf } from './paperText';

const paper = ['Fitnesscentra', 'Op 1 januari 2015 telde Nederland 1970 fitnesscentra.', '3p 1 Bereken het aantal in 2020.', 'Geef een geheel getal.', '4p 2 Bereken in welk jaar het er 2500 zijn.', 'HA-1024 6 / 14'];
test('an exam question is found with the text it needs', () => {
  assert.deepEqual(questionNumbers(paper), [1, 2]);
  assert.equal(questionText(paper, 1), '3p 1 Bereken het aantal in 2020.\nGeef een geheel getal.');
  assert.match(questionWithContext(paper, 2), /^TEXT BEFORE THE QUESTION:\nFitnesscentra[\s\S]*QUESTION 2:\n4p 2 Bereken in welk jaar/);
  assert.equal(questionWithContext(paper, 9), '');
  assert.deepEqual(questionNumbers(['Question 3 Define osmosis.', '4. State two causes.', 'In 2015 there were 3']), [3, 4]);
});
test('the marking scheme of one question: points, or a letter for multiple choice', () => {
  const scheme = ['1 maximumscore 3', '• Het antwoord: 2258 1', '2 maximumscore 4', '• 2025 1', '12 B'];
  assert.equal(schemeFor(scheme, 1), '1 maximumscore 3\n• Het antwoord: 2258 1');
  assert.equal(schemeFor(scheme, 12), '12 B');
  assert.equal(schemeFor(scheme, 5), '');
});
test('text pieces of a page become lines', () => {
  const at = (y: number, str: string, hasEOL = false) => ({ str, hasEOL, transform: [1, 0, 0, 1, 0, y] });
  assert.deepEqual(pageLines([at(700, '3p'), at(700, ' 1 '), at(699, 'Bereken', true), at(680, 'het \uf0e6 getal'), { type: 'marker' }]), ['3p 1 Bereken', 'het getal']);
});

test('the pages that go along with a question', () => {
  const pages = [['Examen 2026'], ['A text about bees'], ['2p 1 What is a bee?', '1p 2 Look at the graph.'], ['A B C D', '3p 3 Next one.'], ['4p 4 The last one.']];
  assert.deepEqual([1, 2, 3, 4, 9].map((n) => pagesOfQuestion(pages, n)), [[2, 3], [2, 3, 4], [3, 4], [4, 5], []]);
  assert.deepEqual(pagesOfQuestion([['1p 1 First']], 1), [1]);
});

test('other layouts: "Vraag 5 maximumscore 2", Arabic without spaces, and papers without any text', () => {
  const scheme = ['4 Beoordelingsmodel', 'Vraag 1 D', 'Vraag 2 maximumscore 2', '1 wel', '2 niet', 'Vraag 3 C'];
  assert.match(schemeFor(scheme, 2), /^Vraag 2 maximumscore 2\n1 wel/);
  assert.equal(schemeFor(scheme, 3), 'Vraag 3 C');
  assert.deepEqual(schemeNumbers(scheme), [1, 2, 3]);
  assert.deepEqual(questionNumbers(['1p1ما هو', '1p 2015 people', '2p 7 Welke twee redenen', '1p12ة']), [1, 7, 12]);
});

test('a numbered list or a year in the text is not a question when questions carry points', () => {
  const pages = [['1. a list', '2. of things'], ['1p 1 First'], ['133. Volgens', '2p 2 Second']];
  assert.deepEqual(questionNumbers(pages.flat()), [1, 2]);
  assert.match(questionText(pages.flat(), 2), /^2p 2 Second/);
  assert.deepEqual(pagesOfQuestion(pages, 1), [1, 2, 3]);
  assert.deepEqual(pagesOfQuestion(pages, 2), [2, 3]);
});

test('the text or source a question is about is found in the separate booklet, some pages back, or on the worksheet', () => {
  const paper = [['Tekst 1 La playa'], ['1p 1 Welke titel past?', 'Tekst 2 Multas'], ['2p 2 Klopt dit?', '1p 3 Gebruik de bronnen 2 en 3 en figuur 1.', '1p 4 Vul de tabel op de uitwerkbijlage in.']];
  const booklet = [['tekst 1', 'Una playa muy bonita en el sur.'], ['Tekst 2', 'Hay multas en todas las playas.'], ['bron 2', 'Een kaart met een plan uit 1905'], ['bron 3 Een foto van de haven in 1920', 'figuur 1 De groei van de haven']];
  const sheet = [['GT-1 1 / 2 lees verder', 'uitwerkbijlage', '3 Vul in'], ['4 Vul de tabel in', 'naam aantal']];
  const all = paper.flat();
  assert.deepEqual(refsOf(all, 1), [{ kind: 'text', n: 1 }], 'not the next text, whose heading follows the question');
  assert.deepEqual(refsOf(all, 3).map((r) => `${r.kind} ${r.n}`), ['source 2', 'source 3', 'figure 1']);
  const second = sourcesOf(paper, [sheet, booklet], [2]);
  assert.deepEqual(second.at, [{ doc: 1, page: 2 }]);
  assert.match(second.text, /^Tekst 2\nHay multas/);
  assert.deepEqual(sourcesOf(paper, [sheet, booklet], [3]).at, [{ doc: 1, page: 3 }, { doc: 1, page: 4 }]);
  assert.ok(sourcesOf(paper, [sheet, booklet], [4]).at.some((p) => p.doc === 0 && p.page === 2), 'the worksheet page with the table');
  const back = [['Tekst 1', 'A long text about the sea and the beach.'], ['more of the text', 'and its last line'], ['1p 1 First'], ['1p 2 Second']];
  assert.deepEqual(sourcesOf(back, [], [2]).at, [{ doc: -1, page: 1 }, { doc: -1, page: 2 }]);
  assert.equal(refsOf(['Opgave 1 Haven', 'Bij deze opgave horen de bronnen 3 tot en met 5.', '1p 1 Leg uit.'], 1).length, 3);
});

test('"Gebruik bron 3." above a question belongs to that question', () => {
  const lines = ['Gebruik bron 1.', '1p 1 Wie is dit?', 'Gebruik bron 2.', '1p 2 Noem dit debat.', 'Gebruik bron 3.', 'GT-1 3 / 9 lees verder', '1p 3 Uit de kaart blijkt een doel. Leg uit.'];
  assert.deepEqual([1, 2, 3].map((n) => refsOf(lines, n).map((r) => r.n)), [[1], [2], [3]]);
});
