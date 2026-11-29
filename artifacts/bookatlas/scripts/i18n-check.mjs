// Which texts in these files still need Dutch or French (2026-11-29). For the translation work:
//   node scripts/i18n-check.mjs src/components/Header.tsx src/components/landing
// Lists each t('…') / tk('…') / tn(n, '…', '…') key used in the files that is missing from src/i18n/locales/{nl,fr},
// whose {values} differ, or whose plural lacks "one|other"; exits 1 when something is missing.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const lit = String.raw`'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|\x60((?:[^\x60\\$]|\\.)*)\x60`;
const unq = (m, i) => (m[i] ?? m[i + 1] ?? m[i + 2] ?? '').replace(/\\(.)/g, '$1');
const keysIn = (code) => [
  ...[...code.matchAll(new RegExp(String.raw`(?<![\w.])tk?\(\s*(?:${lit})`, 'g'))].map((m) => unq(m, 1)),
  ...[...code.matchAll(new RegExp(String.raw`(?<![\w.])tn\(\s*[^,]+,\s*(?:${lit})\s*,\s*(?:${lit})`, 'g'))].map((m) => `${unq(m, 1)}|${unq(m, 4)}`),
];
const files = [];
const walk = (p) => { if (statSync(p).isDirectory()) readdirSync(p).forEach((f) => walk(join(p, f))); else if (/\.(ts|tsx)$/.test(p) && !/\.test\./.test(p)) files.push(p); };
for (const a of process.argv.slice(2)) walk(resolve(root, a));
const dict = (lang) => Object.assign({}, ...readdirSync(join(root, 'src/i18n/locales', lang)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(root, 'src/i18n/locales', lang, f), 'utf8'))));
const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
let bad = 0;
for (const lang of ['nl', 'fr']) {
  const d = dict(lang);
  for (const f of files) for (const k of new Set(keysIn(readFileSync(f, 'utf8')))) {
    const v = d[k];
    const why = v === undefined || !v.trim() ? 'missing' : vars(v) !== vars(k) ? `values differ: ${v}` : k.includes('|') && !v.includes('|') ? 'plural needs one|other' : '';
    if (why) { bad++; console.log(`${lang}  ${f.slice(root.length + 1)}  ${JSON.stringify(k)}  ${why}`); }
  }
}
console.log(bad ? `${bad} to do` : `all ${files.length} files translated`);
process.exit(bad ? 1 : 0);
