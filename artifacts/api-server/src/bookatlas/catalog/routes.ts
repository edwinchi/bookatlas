import express, { type Express, type Request, type Response } from 'express';
import { SHELVES, parseCatalogQuery, type ShelfId } from '@workspace/bookatlas-catalog/query';
import { logger } from '../../lib/logger.js';
import { CatalogError, type CatalogStore } from './store.js';
import { feedToBooks } from './feeds.js';
import { bundleProduct, bundleViews } from '../narration/bundles.js';
import { AUDIO_BUNDLES, isBundleId } from '@workspace/bookatlas-catalog';
import type { Book } from '@workspace/bookatlas-catalog/types';

/**
 * Public catalogue answers are the same for everyone, so Vercel's edge caches them. A copy is fresh for `seconds`;
 * after that the edge still answers with it at once while it fetches a new one, for up to a day, and keeps it when the
 * database fails (2026-12-29: a three-hour database outage outlasted the old five-minute window).
 */
export const STALE_SECONDS = 86_400;
export const edgeCacheValue = (seconds: number) =>
  `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${STALE_SECONDS}, stale-if-error=${STALE_SECONDS}`;
const edgeCache = (res: Response, seconds: number) => res.setHeader('Cache-Control', edgeCacheValue(seconds));

function guarded(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (!(error instanceof CatalogError)) logger.error({ err: error }, 'Catalogue request failed');
      res.setHeader('Cache-Control', 'no-store');
      res.status(error instanceof CatalogError ? error.status : 503).json({ error: error instanceof CatalogError ? error.message : 'The catalogue is temporarily unavailable.' });
    }
  };
}

const queryOf = (req: Request) => parseCatalogQuery(new URLSearchParams(req.url.split('?')[1] ?? ''));

/** The scalable catalogue (TASK-0005): every list is a small, indexed, cached page. */
export function mountCatalog(app: Express, catalog: CatalogStore, knownCategories: () => string[]) {
  // Distributor feeds (admin; the access policy defaults to admin). One part of at most 4 MB per request.
  const feed = express.text({ type: ['text/csv', 'text/plain', 'application/xml', 'text/xml'], limit: '4mb' });
  app.post('/api/admin/catalog/import', feed, guarded(async (req, res) => {
    const kind = req.query.format === 'onix' ? 'onix' : req.query.format === 'csv' ? 'csv' : null;
    if (!kind) throw new CatalogError('Choose format=csv or format=onix.', 400);
    if (typeof req.body !== 'string' || !req.body.trim()) throw new CatalogError('Send the feed as text/csv or application/xml.', 415);
    const { books, errors } = feedToBooks(kind, req.body, new Set(knownCategories()));
    if (books.length) await catalog.upsert(books);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ imported: books.length, errors: errors.slice(0, 100), moreErrors: Math.max(0, errors.length - 100) });
  }));

  app.get('/api/catalog/search', guarded(async (req, res) => {
    edgeCache(res, 60);
    res.json(await catalog.search(queryOf(req)));
  }));

  app.get('/api/catalog/books/:id', guarded(async (req, res) => {
    const id = String(req.params.id);
    if (!/^[\w.-]{1,80}$/.test(id)) throw new CatalogError('Book not found.', 404);
    // An audiobook bundle (owner request 2026-12-22) answers too, while it is on sale; the cart refreshes its price here.
    const book = isBundleId(id) ? await bundleProduct(id, (b) => catalog.get(b)) : await catalog.get(id);
    if (!book) throw new CatalogError('Book not found.', 404);
    edgeCache(res, 60);
    res.json({ book });
  }));

  app.get('/api/catalog/bundles', guarded(async (_req, res) => {
    // One read of the list views (2026-12-31): the full books, chapters included, were 100 times what this shows.
    const cards = new Map((await catalog.getMany([...new Set(AUDIO_BUNDLES.flatMap((b) => b.books.map((x) => x.id)))])).map((c) => [c.id, c as Book]));
    const bundles = await bundleViews(async (id) => cards.get(id));
    edgeCache(res, 120);
    res.json({ bundles });
  }));

  app.get('/api/catalog/facets', guarded(async (_req, res) => {
    edgeCache(res, 300);
    res.json(await catalog.facets());
  }));

  app.get('/api/catalog/shelves', guarded(async (req, res) => {
    const requested = String(req.query.ids ?? '').split(',').filter((id): id is ShelfId => Object.hasOwn(SHELVES, id)).slice(0, 12);
    const pages = await Promise.all(requested.map((id) => catalog.search(SHELVES[id])));
    edgeCache(res, 120);
    res.json({ shelves: Object.fromEntries(requested.map((id, i) => [id, pages[i]!.books])) });
  }));
}
