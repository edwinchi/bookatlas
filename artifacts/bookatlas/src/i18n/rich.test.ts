import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { rich } from './rich';

test('rich keeps the sentence whole and puts the links where each language wants them', () => {
  const html = renderToStaticMarkup(h('p', null, rich('Lees onze <1>privacyverklaring</1> en <0>voorwaarden</0>.', [(c) => h('a', { href: '/legal' }, c), (c) => h('a', { href: '/privacy' }, c)])));
  assert.equal(html, '<p>Lees onze <a href="/privacy">privacyverklaring</a> en <a href="/legal">voorwaarden</a>.</p>');
  assert.equal(renderToStaticMarkup(h('div', null, rich('No tags here.', []))), '<div>No tags here.</div>');
});
