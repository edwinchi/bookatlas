import express, { type Express, type Request, type Response } from 'express';
import { logger } from '../../lib/logger.js';
import type { CatalogStore } from '../catalog/store.js';
import { listSubmissions } from '../ebookPrep/submissions.js';
import { kitBook, socialKitAccess, type SocialKitBook } from './socialKit.js';
import { BOOK_ID, channelOf, countVisit, visitsFor } from './visits.js';

/** GET /api/author/social-kit: whether the kit is on for the signed-in author, and their published books. */
export function mountSocialKit(app: Express, catalog: Pick<CatalogStore, 'get'>) {
  app.get('/api/author/social-kit', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const who = req.bookatlasIdentity;
    if (!who) { res.status(401).json({ error: 'Sign in to use the social media kit.' }); return; }
    const access = socialKitAccess(who);
    if (!access.enabled) { res.json({ ...access, books: [] }); return; }
    try {
      const subs = (await listSubmissions(who.id)).filter((s) => s.status === 'published' && s.book_id);
      const ids = [...new Set(subs.map((s) => s.book_id!))];
      const books = (await Promise.all(ids.map((id) => catalog.get(id)))).filter((b): b is NonNullable<typeof b> => !!b).map(kitBook);
      // Visits per app (null until the visits table exists).
      const visits = await visitsFor(books.map((b) => b.id)).catch(() => null);
      res.json({ ...access, books: books satisfies SocialKitBook[], visits });
    } catch (error) {
      logger.error({ err: error }, 'Social media kit could not load the books');
      res.status(503).json({ error: 'Your books could not be loaded. Please try again in a minute.' });
    }
  });

  // A visit from a shared link (public; sent once by the visitor's browser). Counts only, nothing about the visitor.
  app.post('/api/social/visits', express.json({ limit: '1kb' }), async (req: Request, res: Response) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const bookId = typeof b.bookId === 'string' ? b.bookId : '';
    const channel = channelOf(b.via, b.ch);
    if (!BOOK_ID.test(bookId) || !channel) { res.status(400).json({ error: 'Not a shared book link.' }); return; }
    try {
      if (!(await catalog.get(bookId))) { res.status(404).json({ error: 'Book not found.' }); return; }
      await countVisit(bookId, channel);
    } catch (error) {
      logger.warn({ err: error }, 'Social visit not counted');
    }
    res.status(204).end();
  });
}
