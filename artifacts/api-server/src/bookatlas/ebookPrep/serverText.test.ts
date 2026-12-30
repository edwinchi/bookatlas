// Every text the preparation step writes has its Dutch and French (2026-12-03): the texts marked with st() in
// rules.ts and t() in readiness.ts, the paper names and print-size problems from the publishing library, and the
// error messages authors see. Translations keep the same {values}; French uses the typographic apostrophe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAPERS } from '@workspace/bookatlas-catalog/publishing';
import { localize, serverDictionary, translator } from '@workspace/bookatlas-catalog/server-text';
import { AUTHOR_ERRORS, PRINT_PROBLEMS } from './serverTextKeys.js';
import { NARRATION_ERRORS, PAYMENT_ERRORS } from '../payments/errorTexts.js';
import { AUDIO_PRICE_ERROR } from '../narration/service.js';

const here = dirname(fileURLToPath(import.meta.url));
export function markedKeys(code: string) {
  const keys: string[] = [];
  for (const m of code.matchAll(/(?<![\w.])(?:st|t)\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.push(m[1]!.replace(/\\(.)/g, '$1'));
  return keys;
}
const keys = new Set([
  ...['rules.ts', 'readiness.ts', 'textQuality.ts', 'bookProduction.ts'].flatMap((f) => markedKeys(readFileSync(join(here, f), 'utf8'))),
  ...PAYMENT_ERRORS, ...NARRATION_ERRORS, AUDIO_PRICE_ERROR,
  ...[['reader', 'digest.ts'], ['reader', 'routes.ts'], ['follows', 'service.ts'], ['follows', 'routes.ts'], ['narration', 'readyEmail.ts']].flatMap(([dir, f]) => markedKeys(readFileSync(join(here, '..', dir!, f!), 'utf8'))),
  ...['confirmation.ts', 'checkout.ts', 'invoices.ts', 'authorSales.ts'].flatMap((f) => markedKeys(readFileSync(join(here, '..', 'payments', f), 'utf8'))),
  ...PAPERS.map((p) => p.label), ...PRINT_PROBLEMS, ...AUTHOR_ERRORS,
]);
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

for (const lang of ['nl', 'fr'] as const) {
  test(`${lang}: every server text is translated`, () => {
    const dict = serverDictionary(lang);
    assert.deepEqual([...keys].filter((k) => !dict[k]?.trim()), [], 'missing translations');
    assert.deepEqual([...keys].filter((k) => dict[k] && vars(k) !== vars(dict[k]!)), [], 'a translation must keep the same {values}');
    if (lang === 'fr') assert.deepEqual(Object.values(dict).filter((v) => /\p{L}'\p{L}/u.test(v)), [], 'French uses ’');
  });
}

test('texts saved in English are translated back from their template, values included', () => {
  assert.equal(localize('Set the copyright in the book details to 2026, matching the copyright page.', 'fr'),
    translator('fr')('Set the copyright in the book details to {year}, matching the copyright page.', { year: 2026 }));
  assert.equal(localize('Fix: The table of contents is empty.', 'nl'), translator('nl')('Fix: {text}', { text: translator('nl')('The table of contents is empty.') }));
  assert.equal(localize('A text nobody marked.', 'fr'), 'A text nobody marked.');
  assert.equal(localize('The table of contents is empty.', 'en'), 'The table of contents is empty.');
});
