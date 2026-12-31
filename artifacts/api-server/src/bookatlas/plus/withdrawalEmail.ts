import { st, translator, type ServerLang } from '@workspace/bookatlas-catalog/server-text';
import type { Identity } from '../../auth/policy.js';
import { logger } from '../../lib/logger.js';

const LOCALE: Record<ServerLang, string> = { en: 'en-GB', nl: 'nl-NL', fr: 'fr-FR' };

/** The confirmation of a withdrawal on a durable medium, with its date and time (BW 6:230oa). */
export function withdrawalEmail(name: string, done: { refundCents: number; at: string }, lang: ServerLang, appUrl: string) {
  const t = translator(lang);
  const amount = new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency: 'EUR' }).format(done.refundCents / 100);
  const date = new Date(done.at).toLocaleString(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
  return {
    subject: t(st('You have withdrawn from BooksAtlas Plus Unlimited')),
    text: [
      t(st('Hello {name},'), { name }),
      t(st('We received your withdrawal from BooksAtlas Plus Unlimited on {date}. Your subscription has ended and nothing more will be charged.'), { date }),
      t(st('You get back {amount} for the days you did not use, within 14 days, on the payment method you used.'), { amount }),
      appUrl,
    ].join('\n\n'),
  };
}

/** Never throws; returns whether the email was accepted for sending. */
export async function sendWithdrawalConfirmation(who: Identity, done: { refundCents: number; at: string }, lang: ServerLang, appUrl: string): Promise<boolean> {
  const from = process.env.EMAIL_FROM?.trim(), apiKey = process.env.RESEND_API_KEY?.trim();
  if (!from || !apiKey) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `plus-withdrawal/${who.id}/${done.at}` },
      body: JSON.stringify({ from, to: [who.email], ...withdrawalEmail(who.name || who.email, done, lang, appUrl) }), signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) logger.warn({ status: res.status, event: 'membership.withdrawal_email_rejected' }, 'Withdrawal confirmation rejected');
    return res.ok;
  } catch (err) { logger.warn({ err, event: 'membership.withdrawal_email_failed' }, 'Withdrawal confirmation could not be sent'); return false; }
}
