import { useAuth } from '@clerk/react';
import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n/core';

export interface InvoiceSummary {
  method?: 'card' | 'crypto' | 'mobile-money';
  seq: number; number: string; issuedAt: string; status: 'issued' | 'refunded'; currency: string;
  grossCents: number; vatCents: number; books: { bookId: string; title: string }[];
  refund: { state: 'available' | 'requested' | 'declined' | 'refunded' | 'expired'; until: string; requestedAt: string | null; decision: 'approved' | 'declined' | null; statutoryWithdrawal: boolean };
}
export interface RefundRequest extends InvoiceSummary { buyerEmail: string | null; reason: string | null; decidedAt: string | null }

export class PaymentRequestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

/** Whether payments are live: asked once per page load and shared by every user of the hook (the store and the cart
 * each asked on their own, 2026-11-28). A failed answer is not kept, so the next mount asks again. */
export interface MobileMoneyCountry { code: string; currency: string; wallets: string }
let configOnce: Promise<{ enabled: boolean; crypto: boolean; mobileMoney: MobileMoneyCountry[] }> | null = null;
export function paymentsConfig() {
  configOnce ??= fetch('/api/payments/config').then((r) => (r.ok ? r.json() : Promise.reject(new Error(`config ${r.status}`))))
    .then((d: { enabled?: boolean; crypto?: boolean; mobileMoney?: MobileMoneyCountry[] }) => ({ enabled: !!d.enabled, crypto: !!d.crypto, mobileMoney: Array.isArray(d.mobileMoney) ? d.mobileMoney : [] }))
    .catch((e: unknown) => { configOnce = null; throw e; });
  return configOnce;
}

/** Stripe Checkout (TASK-0004): whether payments are live, starting a checkout, and the buyer's books. */
export function usePayments() {
  const { getToken } = useAuth();
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;
  const [enabled, setEnabled] = useState(false);
  const [crypto, setCrypto] = useState(false);
  const [mobileMoney, setMobileMoney] = useState<MobileMoneyCountry[]>([]);

  useEffect(() => {
    paymentsConfig().then((d) => { setEnabled(d.enabled); setCrypto(d.crypto); setMobileMoney(d.mobileMoney); }).catch(() => { setEnabled(false); setCrypto(false); });
  }, []);

  const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    let token: string | null = null;
    try { token = await tokenRef.current(); } catch { token = null; }
    const res = await fetch(path, {
      ...init, credentials: 'include',
      headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new PaymentRequestError(body.error ?? t('Request failed ({status}).', { status: res.status }), res.status);
    return body as T;
  };

  return {
    enabled,
    /** Crypto through CoinGate (BTC, ETH, USDC, …), priced in euros. */
    crypto,
    startCryptoCheckout: (bookIds: string[], withdrawalWaiver: boolean) => request<{ url: string; id: string }>('/api/crypto/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookIds, withdrawalWaiver }),
    }),
    /** Mobile money through pawaPay (M-Pesa, MTN MoMo, Orange Money, Airtel Money …): the countries offered. */
    mobileMoney,
    mobileMoneyQuote: (cents: number, country: string) => request<{ currency: string; amount: string; wallets: string }>(`/api/mobile-money/quote?cents=${cents}&country=${encodeURIComponent(country)}`),
    startMobileMoneyCheckout: (bookIds: string[], country: string, withdrawalWaiver: boolean) => request<{ url: string; id: string }>('/api/mobile-money/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookIds, country, withdrawalWaiver }),
    }),
    mobileMoneyStatus: (orderId: string) => request<{ paid: boolean; pending: boolean; status: string; bookIds: string[] }>(`/api/mobile-money/orders/${encodeURIComponent(orderId)}`),
    cryptoStatus: (orderId: string) => request<{ paid: boolean; pending: boolean; status: string; bookIds: string[] }>(`/api/crypto/orders/${encodeURIComponent(orderId)}`),
    startCheckout: (bookIds: string[], withdrawalWaiver: boolean) => request<{ url: string }>('/api/checkout/sessions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookIds, withdrawalWaiver }),
    }),
    status: (sessionId: string) => request<{ paid: boolean; pending: boolean; bookIds: string[] }>(`/api/checkout/sessions/${encodeURIComponent(sessionId)}`),
    purchases: () => request<{ bookIds: string[] }>('/api/purchases').then((r) => r.bookIds),
    confirmNarration: (sessionId: string) => request<{ paid: boolean }>('/api/narration/confirm', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId }),
    }),
    invoices: () => request<{ invoices: InvoiceSummary[] }>('/api/invoices').then((r) => r.invoices),
    requestRefund: (seq: number, reason: string) => request<InvoiceSummary>(`/api/invoices/${seq}/refund-request`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }),
    }),
    refundRequests: () => request<{ requests: RefundRequest[] }>('/api/manager/refund-requests').then((r) => r.requests),
    decideRefund: (seq: number, decision: 'approve' | 'decline') => request<InvoiceSummary>(`/api/manager/refund-requests/${seq}/${decision}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    }),
    /** Opens the printable invoice in a new tab. The tab is opened first, inside the click, so it is not blocked. */
    openInvoice: async (seq: number) => {
      const tab = window.open('', '_blank');
      try {
        let token: string | null = null;
        try { token = await tokenRef.current(); } catch { token = null; }
        const res = await fetch(`/api/invoices/${seq}`, { credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (!res.ok) throw new PaymentRequestError(t('The invoice could not be opened.'), res.status);
        const url = URL.createObjectURL(new Blob([await res.text()], { type: 'text/html' }));
        if (tab) tab.location.href = url; else window.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } catch (err) {
        tab?.close();
        throw err;
      }
    },
  };
}
