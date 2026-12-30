// Every text on the site has its Dutch and French (2026-11-29). Scans the source for t('…') / tn(n, '…', '…')
// and checks src/i18n/locales/{nl,fr}/*.json: each key is there, keeps the same {values}, and plurals keep both forms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as publishing from '@workspace/bookatlas-catalog/publishing';
import { GENRES } from '@workspace/bookatlas-catalog';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..');
const files: string[] = [];
(function walk(d: string) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) { if (f !== 'node_modules') walk(p); }
    else if (/\.(ts|tsx)$/.test(f) && !/\.test\./.test(f)) files.push(p);
  }
})(src);

const lit = String.raw`'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|\x60((?:[^\x60\\$]|\\.)*)\x60`;
const unq = (m: RegExpMatchArray, i: number) => (m[i] ?? m[i + 1] ?? m[i + 2] ?? '').replace(/\\(.)/g, '$1');
export function keysIn(code: string): string[] {
  const keys: string[] = [];
  for (const m of code.matchAll(new RegExp(String.raw`(?<![\w.])tk?\(\s*(?:${lit})`, 'g'))) keys.push(unq(m, 1));
  for (const m of code.matchAll(new RegExp(String.raw`(?<![\w.])tn\(\s*[^,]+,\s*(?:${lit})\s*,\s*(?:${lit})`, 'g'))) keys.push(`${unq(m, 1)}|${unq(m, 4)}`);
  return keys;
}

const used = new Map<string, string>();
// Only files that use the site's translations (other files have helpers of their own called t).
const usesI18n = (code: string) => /from '(?:\.{1,2}\/)+(?:[\w-]+\/)*i18n(?:\/core)?'/.test(code);
for (const f of files) {
  // JavaScript reads a line break in a template text as \n, also in a Windows checkout (\r\n).
  const code = readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  if (!usesI18n(code) || f.includes(`${join('src', 'i18n')}`)) continue;
  for (const k of keysIn(code)) if (!used.has(k)) used.set(k, f.slice(src.length + 1));
}
// The publishing requirements, print sizes and help links come from the shared catalogue library and are shown with t().
for (const list of Object.values(publishing)) {
  if (!Array.isArray(list)) continue;
  for (const item of list as Record<string, unknown>[]) for (const field of ['label', 'detail']) {
    const text = item?.[field];
    if (typeof text === 'string' && !used.has(text)) used.set(text, `@workspace/bookatlas-catalog/publishing (${field})`);
  }
}
// The publishing form shows the library's validation messages with t(): every message it can give.
{
  const long = 'x'.repeat(5000);
  const bad = [{}, { wantsPrint: true }, { ebookIsbn: '9780306406157', printIsbn: '9780306406157', wantsPrint: true },
    { title: long, subtitle: long, ebookIsbn: '123', printIsbn: '123', wantsPrint: true, keywords: Array(9).fill(long), backCoverBlurb: long, authorBio: long, price: -1 }];
  for (const intake of bad) for (const message of Object.values(publishing.validateIntake(intake as never))) if (!used.has(message)) used.set(message, '@workspace/bookatlas-catalog/publishing (validateIntake)');
}
// Category names are shown with t() in the store and the publishing form.
for (const g of GENRES) if (g !== 'All Genres' && !used.has(g)) used.set(g, '@workspace/bookatlas-catalog (category)');

function dict(lang: string) {
  const dir = join(here, 'locales', lang);
  const all: Record<string, string> = {};
  const clash: string[] = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const part = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, string>;
    for (const [k, v] of Object.entries(part)) { if (k in all && all[k] !== v) clash.push(`${k} (${f})`); all[k] = v; }
  }
  return { all, clash };
}
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

for (const lang of ['nl', 'fr']) {
  test(`${lang}: every text on the site is translated`, () => {
    const { all, clash } = dict(lang);
    assert.deepEqual(clash, [], 'the same English with two different translations in two files');
    const missing = [...used].filter(([k]) => !(k in all) || !all[k]!.trim()).map(([k, f]) => `${f}: ${k}`);
    assert.deepEqual(missing.slice(0, 40), [], `${missing.length} missing`);
    const wrongVars = [...used.keys()].filter((k) => k in all && vars(k) !== vars(all[k]!)).map((k) => `${k} -> ${all[k]}`);
    assert.deepEqual(wrongVars, [], 'a translation must keep the same {values}');
    const plurals = [...used.keys()].filter((k) => k.includes('|') && k in all && !all[k]!.includes('|'));
    assert.deepEqual(plurals, [], 'plural translations need both forms, "one|other"');
    if (lang === 'fr') {
      const straight = Object.values(all).filter((v) => /\p{L}'\p{L}/u.test(v));
      assert.deepEqual(straight.slice(0, 10), [], 'French uses the typographic apostrophe (’), not the typewriter one');
    }
  });
}

test('the scanner finds keys', () => {
  assert.deepEqual(keysIn(`t('Add to cart'); x.t('no'); tk('Menu item'); tn(n, "{n} book", '{n} books'); t(\`Hi {name}\`, { name }); format('x')`), ['Add to cart', 'Menu item', 'Hi {name}', '{n} book|{n} books']);
});
