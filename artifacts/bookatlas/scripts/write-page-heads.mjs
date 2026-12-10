// Runs after `vite build`: one copy of the built index.html per public page and language, each with its own head
// (see pageHeads.mjs). The English home page is index.html itself, given its language links.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LANGS, PAGES, pageFile, pageHtml } from './pageHeads.mjs';

const out = fileURLToPath(new URL('../dist/public/', import.meta.url));
const shell = readFileSync(out + 'index.html', 'utf8');
for (const lang of LANGS) mkdirSync(out + (lang === 'en' ? 'pages' : `pages/${lang}`), { recursive: true });
let written = 0;
for (const page of PAGES) for (const lang of LANGS) {
  const file = page.path === '/' && lang === 'en' ? 'index.html' : pageFile(lang, page);
  writeFileSync(out + file, pageHtml(shell, page, lang));
  written += 1;
}
console.log(`page heads: ${written} pages written (${PAGES.length} pages in ${LANGS.length} languages)`);
