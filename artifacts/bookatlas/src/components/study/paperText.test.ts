import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageLines, questionNumbers, questionText, questionWithContext, schemeFor } from './paperText';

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
