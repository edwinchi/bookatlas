import express, { type Express, type Request, type Response } from 'express';
import { langFromCookie, localize } from '@workspace/bookatlas-catalog/server-text';
import { logger } from '../../lib/logger.js';
import { confirmCheckout } from '../payments/checkout.js';
import { PaymentError } from '../payments/purchases.js';
import { paysInnerAtlas } from '../innerAtlas/plus.js';
import { createUnlimitedCheckout, membershipOf, openInvoiceUrl, setUnlimitedCancelled, withdrawUnlimited } from './unlimited.js';
import { sendWithdrawalConfirmation } from './withdrawalEmail.js';

/** BooksAtlas Plus Unlimited (TASK-0033): the signed-in reader's own membership. Signed-in readers only (auth/policy.ts). */
export function mountPlus(app: Express, appUrl: string) {
  const json = express.json({ limit: '4kb' });
  const langOf = (v: unknown) => (['en', 'nl', 'fr'].includes(String(v)) ? (v as 'en' | 'nl' | 'fr') : undefined);
  const guarded = (what: string, handler: (req: Request) => Promise<unknown>) => async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const lang = langFromCookie(req.headers.cookie);
    if (!req.bookatlasIdentity) { res.status(401).json({ error: localize('Please sign in with a verified email address.', lang) }); return; }
    try { res.json(await handler(req)); } catch (err) {
      if (err instanceof PaymentError) { res.status(err.status).json({ error: localize(err.message, lang) }); return; }
      logger.error({ err }, `[plus-unlimited] ${what} failed`);
      res.status(503).json({ error: localize('Payments are not available just now. Please try again later.', lang) });
    }
  };
  /** The membership with what its page also needs: a separate Inner Atlas subscription, and where to pay a failed renewal. */
  const page = async (req: Request) => {
    const who = req.bookatlasIdentity!;
    const membership = await membershipOf(who);
    const quiet = <T>(work: Promise<T>, otherwise: T) => work.catch((err) => { logger.warn({ err, event: 'membership.detail_failed' }, 'A membership detail could not be read'); return otherwise; });
    const [innerAtlasSeparate, payUrl] = await Promise.all([quiet(paysInnerAtlas(who.id), false), membership.paymentProblem ? quiet(openInvoiceUrl(who.id), null) : null]);
    return { ...membership, innerAtlasSeparate, payUrl };
  };
  app.get('/api/plus/membership', guarded('membership', page));
  app.post('/api/plus/checkout', json, guarded('checkout', (req) => createUnlimitedCheckout(req.bookatlasIdentity!, appUrl, req.body?.startNow, langOf(req.body?.lang))));
  app.post('/api/plus/confirm', json, guarded('confirmation', async (req) => {
    await confirmCheckout(req.bookatlasIdentity!, String(req.body?.sessionId ?? ''));
    return page(req);
  }));
  app.post('/api/plus/cancel', json, guarded('cancel', async (req) => { await setUnlimitedCancelled(req.bookatlasIdentity!, req.body?.cancel !== false); return page(req); }));
  app.post('/api/plus/withdraw', json, guarded('withdrawal', async (req) => {
    const who = req.bookatlasIdentity!;
    const done = await withdrawUnlimited(who);
    const emailed = await sendWithdrawalConfirmation(who, done, langFromCookie(req.headers.cookie), appUrl);
    return { ...done, emailed, membership: await page(req) };
  }));
}
