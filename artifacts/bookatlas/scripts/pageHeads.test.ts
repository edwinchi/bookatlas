import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANGS, PAGES, langPath, pageFile, pageHtml } from './pageHeads.mjs';

const shell = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const vercel = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8')) as { rewrites: { source: string; destination: string }[]; headers: { source: string }[] };

test('page heads: every public page, in every language, has its own title, description, canonical link and preview tags', () => {
  const seen = new Set<string>();
  for (const page of PAGES) for (const lang of LANGS) {
    const html = pageHtml(shell, page, lang);
    const url = `https://booksatlas.app${langPath(lang, page.path)}`;
    const where = `${lang} ${page.path}`;
    assert.ok(html.includes(`<html lang="${lang}"`), `${where}: html lang`);
    assert.ok(html.includes(`<link rel="canonical" href="${url}" />`), `${where}: canonical`);
    assert.ok(html.includes(`<meta property="og:url" content="${url}" />`), `${where}: og:url`);
    const title = html.match(/<title>([^<]*)<\/title>/)![1]!;
    assert.ok(/BooksAtlas/.test(title) && !seen.has(title), `${where}: a title of its own (${title})`);
    seen.add(title);
    const description = html.match(/<meta name="description" content="([^"]*)"/)![1]!;
    assert.ok(description.length >= 35 && description.length <= 170, `${where}: description of search length (${description.length})`);
    assert.equal((html.match(/rel="canonical"/g) ?? []).length, 1);
    // Every version names all three languages and the English default, once each.
    for (const l of LANGS) assert.equal((html.match(new RegExp(`hreflang="${l}" href="https://booksatlas.app${langPath(l, page.path).replace(/\//g, '\\/')}"`, 'g')) ?? []).length, 1, `${where}: links to ${l}`);
    assert.equal((html.match(/hreflang="x-default"/g) ?? []).length, 1, `${where}: x-default`);
    assert.ok(html.includes('<div id="root">'), 'still the app');
  }
});

test('page heads: vercel serves each page its own copy, before the app fallback, never cached stale', () => {
  const all = vercel.rewrites.map((r) => r.source);
  const fallback = all.indexOf('/(.*)');
  for (const page of PAGES) for (const lang of LANGS) {
    if (page.path === '/' && lang === 'en') continue; // index.html itself
    const i = vercel.rewrites.findIndex((r) => r.source === langPath(lang, page.path) && r.destination === `/${pageFile(lang, page)}`);
    assert.ok(i >= 0 && i < fallback, `${langPath(lang, page.path)} is rewritten to its page before the fallback`);
  }
  assert.ok(vercel.headers.some((h) => h.source === '/pages/(.*)'), 'the copies are revalidated like index.html');
});
