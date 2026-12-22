import type { Express, Request, Response } from 'express';
import { logger } from '../../lib/logger.js';
import type { CatalogStore } from '../catalog/store.js';
import { listSubmissions } from '../ebookPrep/submissions.js';
import { kitBook, socialKitAccess, type SocialKitBook } from './socialKit.js';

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
      res.json({ ...access, books: books satisfies SocialKitBook[] });
    } catch (error) {
      logger.error({ err: error }, 'Social media kit could not load the books');
      res.status(503).json({ error: 'Your books could not be loaded. Please try again in a minute.' });
    }
  });
}
