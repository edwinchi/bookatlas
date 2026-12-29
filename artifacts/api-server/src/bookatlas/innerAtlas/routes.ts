import express, { type Express, type Request, type Response } from 'express';
import { logger } from '../../lib/logger.js';
import { langFromCookie, localize } from '@workspace/bookatlas-catalog/server-text';
import { readInnerAtlas, saveInnerAtlas } from './service.js';
import { accessOf, createPlusCheckout, hasAccess, setPlusCancelled } from './plus.js';
import { isRecordingId, recordingLink } from './recordings.js';
import { confirmCheckout } from '../payments/checkout.js';
import { PaymentError } from '../payments/purchases.js';

/** Inner Atlas (TASK-0027): the signed-in reader's own affirmation progress. Signed-in readers only (auth/policy.ts). */
export function mountInnerAtlas(app: Express, appUrl: string) {
  const json = express.json({ limit: '512kb' });
  const who = (req: Request, res: Response) => {
    const id = req.bookatlasIdentity?.id;
    if (!id) res.status(401).json({ error: 'Please sign in to save to your account.' });
    return id;
  };
  /** After the 13-day trial, saving and loading need Inner Atlas Plus (the administrator always has access). */
  const allowed = async (req: Request, res: Response) => {
    const access = await accessOf(req.bookatlasIdentity!);
    if (hasAccess(access)) return true;
    res.status(402).json({ error: localize('Your free trial has ended. Subscribe to Inner Atlas Plus to keep using it.', langFromCookie(req.headers.cookie)), access });
    return false;
  };
  app.get('/api/inner-atlas', async (req, res) => {
    const id = who(req, res); if (!id) return;
    res.setHeader('Cache-Control', 'private, no-store');
    try { if (!(await allowed(req, res))) return; res.json(await readInnerAtlas(id)); } catch (err) {
      logger.error({ err }, '[inner-atlas] read failed');
      res.status(503).json({ error: 'Your Inner Atlas could not be loaded just now.' });
    }
  });
  app.put('/api/inner-atlas', json, async (req, res) => {
    const id = who(req, res); if (!id) return;
    try { if (!(await allowed(req, res))) return; res.json(await saveInnerAtlas(id, req.body)); } catch (err) {
      logger.error({ err }, '[inner-atlas] save failed');
      res.status(503).json({ error: 'Your Inner Atlas could not be saved just now.' });
    }
  });

  // Recorded voice for a script (owner request 2026-12-30): a short-lived link, for readers with access only.
  app.get('/api/inner-atlas/recordings/:id', async (req, res) => {
    const id = who(req, res); if (!id) return;
    res.setHeader('Cache-Control', 'private, no-store');
    const recording = String(req.params.id);
    if (!isRecordingId(recording)) { res.status(404).json({ error: localize('There is no recording for this script.', langFromCookie(req.headers.cookie)) }); return; }
    try {
      if (!(await allowed(req, res))) return;
      const url = await recordingLink(recording);
      if (!url) { res.status(503).json({ error: localize('The recording is not available just now.', langFromCookie(req.headers.cookie)) }); return; }
      res.json({ url });
    } catch (err) {
      logger.error({ err }, '[inner-atlas] recording link failed');
      res.status(503).json({ error: localize('The recording is not available just now.', langFromCookie(req.headers.cookie)) });
    }
  });

  // Inner Atlas Plus (TASK-0028): access (starts the trial on the first visit), subscribe, confirm, cancel.
  const fail = (req: Request, res: Response, err: unknown, what: string) => {
    if (err instanceof PaymentError) { res.status(err.status).json({ error: localize(err.message, langFromCookie(req.headers.cookie)) }); return; }
    logger.error({ err }, `[inner-atlas-plus] ${what} failed`);
    res.status(503).json({ error: localize('Payments are not available just now. Please try again later.', langFromCookie(req.headers.cookie)) });
  };
  const langOf = (v: unknown) => (['en', 'nl', 'fr'].includes(String(v)) ? (v as 'en' | 'nl' | 'fr') : undefined);
  app.get('/api/inner-atlas/access', async (req, res) => {
    if (!who(req, res)) return;
    res.setHeader('Cache-Control', 'private, no-store');
    try { res.json(await accessOf(req.bookatlasIdentity!)); } catch (err) { fail(req, res, err, 'access'); }
  });
  app.post('/api/inner-atlas/plus/checkout', json, async (req, res) => {
    if (!who(req, res)) return;
    try { res.json(await createPlusCheckout(req.bookatlasIdentity!, appUrl, req.body?.withdrawalWaiver, langOf(req.body?.lang))); } catch (err) { fail(req, res, err, 'checkout'); }
  });
  app.post('/api/inner-atlas/plus/confirm', json, async (req, res) => {
    if (!who(req, res)) return;
    try { await confirmCheckout(req.bookatlasIdentity!, String(req.body?.sessionId ?? '')); res.json(await accessOf(req.bookatlasIdentity!)); } catch (err) { fail(req, res, err, 'confirmation'); }
  });
  app.post('/api/inner-atlas/plus/cancel', json, async (req, res) => {
    if (!who(req, res)) return;
    try { res.json(await setPlusCancelled(req.bookatlasIdentity!, req.body?.cancel !== false)); } catch (err) { fail(req, res, err, 'cancel'); }
  });
}
