import express, { type Express, type Request, type Response } from 'express';
import { logger } from '../../lib/logger.js';
import { readInnerAtlas, saveInnerAtlas } from './service.js';

/** Inner Atlas (TASK-0027): the signed-in reader's own affirmation progress. Signed-in readers only (auth/policy.ts). */
export function mountInnerAtlas(app: Express) {
  const json = express.json({ limit: '512kb' });
  const who = (req: Request, res: Response) => {
    const id = req.bookatlasIdentity?.id;
    if (!id) res.status(401).json({ error: 'Please sign in to save to your account.' });
    return id;
  };
  app.get('/api/inner-atlas', async (req, res) => {
    const id = who(req, res); if (!id) return;
    res.setHeader('Cache-Control', 'private, no-store');
    try { res.json(await readInnerAtlas(id)); } catch (err) {
      logger.error({ err }, '[inner-atlas] read failed');
      res.status(503).json({ error: 'Your Inner Atlas could not be loaded just now.' });
    }
  });
  app.put('/api/inner-atlas', json, async (req, res) => {
    const id = who(req, res); if (!id) return;
    try { res.json(await saveInnerAtlas(id, req.body)); } catch (err) {
      logger.error({ err }, '[inner-atlas] save failed');
      res.status(503).json({ error: 'Your Inner Atlas could not be saved just now.' });
    }
  });
}
