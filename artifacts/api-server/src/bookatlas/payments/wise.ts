import { logger } from '../../lib/logger.js';
import { PaymentError } from './purchases.js';

/**
 * Wise (2026-12-07): royalties to authors with a bank account in the United States or Canada, in USD or CAD.
 *
 * The API prepares the payout: a recipient (the author's account), a quote and a transfer. BooksAtlas is a Dutch
 * business, so PSD2 strong customer authentication applies: a transfer made with an API token cannot be funded by
 * the API. The owner approves and pays the waiting transfers in the Wise app or website, as with the SEPA bank file.
 * Wise's transfer status then decides when a payout counts as paid.
 *
 * Settings: WISE_API_TOKEN (a personal API token), WISE_PROFILE_ID (the business profile) and WISE_ENV=sandbox for
 * Wise's test environment.
 */

export interface WiseQuote { id: string; rate: number; sourceAmount?: number; targetAmount?: number }
export interface WiseTransfer { id: number; status: string }
export interface WiseClient {
  createRecipient(body: Record<string, unknown>): Promise<{ id: number }>;
  quote(body: Record<string, unknown>): Promise<WiseQuote>;
  createTransfer(body: Record<string, unknown>): Promise<WiseTransfer>;
  transfer(id: string): Promise<WiseTransfer | null>;
}

/** Wise refused the request (a 4xx answer): the message is safe to show the owner. */
export class WiseRefusal extends Error {}

let clientOverride: WiseClient | null = null;
export function setWiseClient(c: WiseClient | null) { clientOverride = c; }

export const wiseProfile = () => Number(process.env.WISE_PROFILE_ID?.trim() || 0);
export const wiseConfigured = () => !!clientOverride || (!!process.env.WISE_API_TOKEN?.trim() && wiseProfile() > 0);

export function wise(): WiseClient {
  if (clientOverride) return clientOverride;
  const token = process.env.WISE_API_TOKEN?.trim();
  const profile = wiseProfile();
  if (!token || !profile) throw new PaymentError('Wise is not set up yet (WISE_API_TOKEN and WISE_PROFILE_ID).', 503);
  const base = process.env.WISE_ENV === 'sandbox' ? 'https://api.sandbox.transferwise.tech' : 'https://api.wise.com';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = async (path: string, init: RequestInit = {}): Promise<any> => {
    const res = await fetch(`${base}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers ?? {}) }, signal: AbortSignal.timeout(20_000) });
    const body = (await res.json().catch(() => ({}))) as { errors?: { message?: string; path?: string }[]; message?: string };
    if (res.status === 404 && init.method !== 'POST') return null;
    if (!res.ok) {
      const message = body.errors?.map((e) => [e.path, e.message].filter(Boolean).join(': ')).join('; ') || body.message || `HTTP ${res.status}`;
      logger.warn({ event: 'payments.wise_error', path: path.replace(/\d{4,}/g, ':id'), status: res.status, message }, 'Wise request failed');
      if (res.status >= 400 && res.status < 500) throw new WiseRefusal(`Wise: ${message}`.slice(0, 300));
      throw new PaymentError('Wise is unavailable for a moment. Please retry.', 503);
    }
    return body;
  };
  return {
    createRecipient: async (body) => ({ id: Number((await call('/v1/accounts', { method: 'POST', body: JSON.stringify({ ...body, profile }) })).id) }),
    quote: async (body) => {
      const q = await call(`/v3/profiles/${profile}/quotes`, { method: 'POST', body: JSON.stringify(body) });
      return { id: String(q.id), rate: Number(q.rate), sourceAmount: q.sourceAmount, targetAmount: q.targetAmount };
    },
    createTransfer: async (body) => {
      const t = await call('/v1/transfers', { method: 'POST', body: JSON.stringify(body) });
      return { id: Number(t.id), status: String(t.status) };
    },
    transfer: async (id) => {
      const t = await call(`/v1/transfers/${encodeURIComponent(id)}`);
      return t ? { id: Number(t.id), status: String(t.status) } : null;
    },
  };
}

/** Wise transfer statuses, in BooksAtlas payout terms. */
export function payoutStatusOfWise(status: string): 'pending' | 'sent' | 'paid' | 'failed' {
  if (status === 'outgoing_payment_sent') return 'paid';
  if (['cancelled', 'funds_refunded', 'bounced_back', 'charged_back'].includes(status)) return 'failed';
  if (['processing', 'funds_converted', 'incoming_payment_initiated'].includes(status)) return 'sent';
  return 'pending';
}
