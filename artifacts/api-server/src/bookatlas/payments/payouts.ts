import { randomUUID } from 'node:crypto';
import { bookatlasDb, readAllPages } from '../db/supabaseClient.js';
import { logger } from '../../lib/logger.js';
import { PaymentError } from './purchases.js';
import type { Invoice } from './invoices.js';
import { authorSaleRows, authorShareOf } from './authorSales.js';
import { MOBILE_MONEY_COUNTRIES, mobileMoneyConfigured, pawaPay } from './mobileMoney.js';
import { MIN_WISE_PAYOUT_CENTS, WISE_CURRENCY, regionsOf, validAba, validPostCode, type WiseCountry } from '@workspace/bookatlas-catalog/payouts';
import { payoutStatusOfWise, wise, wiseConfigured, WiseRefusal } from './wise.js';
import { isSealed, payoutEncryptionConfigured, seal, sealJson, unseal, unsealJson } from './fieldCrypto.js';

/**
 * Author payouts (cycle 6 details; step 12 payouts, 2026-12-06).
 *
 * Where the author's share goes: a SEPA bank account (IBAN); for authors in Africa without one, a mobile money
 * wallet paid through pawaPay; or a bank account in the United States or Canada, paid through Wise (2026-12-07). Stored server-side only; the author sees it masked. Tax details let BooksAtlas
 * report payouts (DAC7, Directive (EU) 2021/514: platforms report sellers' name, address, tax ID and earnings).
 *
 * The balance: the author's share of every sale that is at least HOLD_DAYS old (so a refund in that time never
 * has to be clawed back), minus every payout made or under way. A refund after a payout lowers the balance and is
 * settled from the next payout. BooksAtlas pays the transfer fees; nothing is deducted from the author's share.
 *
 * A payout run (admin) pays every author whose balance reaches MIN_PAYOUT_CENTS: bank payouts become one SEPA
 * credit-transfer file (pain.001) for the owner to upload to the bank, marked paid once the bank has sent it;
 * mobile money payouts go straight to pawaPay and count as paid only when pawaPay's API reports them COMPLETED;
 * Wise payouts become transfers the owner approves and pays in Wise, paid once Wise reports them sent. Wise payouts
 * start at MIN_WISE_PAYOUT_CENTS, so the Wise fee stays below the commission earned.
 */

export const HOLD_DAYS = 30;
export const MIN_PAYOUT_CENTS = 1000;

export type PayoutMethod = 'bank' | 'mobile_money' | 'wise';
/** A bank account in the United States (ABA routing number) or Canada (institution and transit number), for Wise. */
export interface WiseDetails {
  country: WiseCountry; routing: string | null; institution: string | null; transit: string | null; account: string;
  accountType: 'CHECKING' | 'SAVINGS'; street: string; city: string; state: string; postCode: string;
  /** Wise's id for this account, created at the first payout; a change of details starts over. */
  recipientId: number | null;
}
export interface PayoutDetails {
  user_id: string;
  method: PayoutMethod;
  account_holder: string;
  iban: string | null;
  bic: string | null;
  mm_country: string | null;
  mm_phone: string | null;
  mm_provider: string | null;
  wise: WiseDetails | null;
  address: string;
  country: string;
  tax_id: string | null;
  vat_id: string | null;
  business: boolean;
  updated_at: string;
}

export type PayoutStatus = 'pending' | 'sent' | 'paid' | 'failed';
export interface Payout {
  id: string; user_id: string; amount_cents: number; method: PayoutMethod; destination: string; account_holder: string;
  /** Bank payouts: the full IBAN and BIC for the transfer file (never shown to anyone but the admin's file). */
  iban: string | null; bic: string | null;
  currency: string; local_amount: string | null; status: PayoutStatus; batch_id: string | null; failure: string | null;
  /** Wise payouts: the Wise transfer id. */
  provider_ref?: string | null;
  created_at: string; updated_at: string;
}

const memory = new Map<string, PayoutDetails>();
const memoryPayouts = new Map<string, Payout>();
const db = () => bookatlasDb;

/** SEPA credit transfers reach accounts in the EU/EEA and these other SEPA countries. */
const SEPA = new Set(('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE '
  + 'IS LI NO CH GB MC SM VA AD GI AL MD ME MK RS').split(' '));

/** ISO 13616 IBAN check: country, length 15–34 and the mod-97 checksum. */
export function validIban(raw: string) {
  const iban = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return null;
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
  return rest === 1 ? iban : null;
}
export const maskIban = (iban: string) => `${iban.slice(0, 4)} •••• •••• ${iban.slice(-4)}`;
export const maskPhone = (phone: string) => `+${phone.slice(0, 3)} •••• ${phone.slice(-3)}`;
export const maskAccount = (account: string) => `•••• ${account.slice(-4)}`;
/** The smallest payout for a payout method. */
export const minimumFor = (method: PayoutMethod | undefined) => (method === 'wise' ? MIN_WISE_PAYOUT_CENTS : MIN_PAYOUT_CENTS);

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max) : '');

/** Rows saved before mobile money existed have no method: they are bank accounts. */
const normalise = (p: PayoutDetails | null): PayoutDetails | null => (p ? { ...p, iban: p.iban || null, method: p.method ?? 'bank', mm_country: p.mm_country ?? null, mm_phone: p.mm_phone ?? null, mm_provider: p.mm_provider ?? null, wise: p.wise ?? null } : null);

/** The stored form of payout details: the account numbers, tax id and phone number are sealed (fieldCrypto.ts). */
const sealedRow = (row: PayoutDetails) => ({
  ...row, iban: (seal(row.iban ?? '') as string) ?? '', tax_id: seal(row.tax_id), mm_phone: seal(row.mm_phone), wise: sealJson(row.wise),
});
const openedRow = (row: PayoutDetails): PayoutDetails => ({
  ...row, iban: unseal(row.iban) as string | null, tax_id: unseal(row.tax_id) as string | null,
  mm_phone: unseal(row.mm_phone) as string | null, wise: unsealJson<WiseDetails>(row.wise),
});
const hasPlainSecrets = (row: PayoutDetails) => [row.iban, row.tax_id, row.mm_phone].some((v) => !!v && !isSealed(v)) || (!!row.wise && !isSealed(row.wise));
/** Rows saved before encryption are sealed when they are first read with the key configured. */
function sealLater(rows: PayoutDetails[]) {
  if (!db() || !payoutEncryptionConfigured()) return;
  const plain = rows.filter(hasPlainSecrets);
  if (!plain.length) return;
  void Promise.all(plain.map((row) => db()!.from('author_payouts').upsert(sealedRow(openedRow(row)))))
    .then((results) => logger.info({ event: 'payouts.sealed', rows: plain.length, failed: results.filter((r) => r.error).length }, 'Payout details encrypted'))
    .catch((err) => logger.warn({ err, event: 'payouts.seal_failed' }, 'Payout details not encrypted yet'));
}

export async function getPayout(userId: string): Promise<PayoutDetails | null> {
  if (!db()) return normalise(structuredClone(memory.get(userId) ?? null));
  const r = await db()!.from('author_payouts').select('*').eq('user_id', userId).maybeSingle();
  if (r.error) throw new PaymentError('Payout details could not be read.', 503);
  if (!r.data) return null;
  sealLater([r.data as PayoutDetails]);
  return normalise(openedRow(r.data as PayoutDetails));
}

export function publicPayout(p: PayoutDetails | null) {
  if (!p) return { configured: false as const };
  return {
    configured: true as const, method: p.method, accountHolder: p.account_holder,
    iban: p.iban ? maskIban(p.iban) : null, bic: p.bic,
    mobileCountry: p.mm_country, phone: p.mm_phone ? maskPhone(p.mm_phone) : null,
    wise: p.wise ? { bankCountry: p.wise.country, account: maskAccount(p.wise.account), accountType: p.wise.accountType, street: p.wise.street, city: p.wise.city, state: p.wise.state, postCode: p.wise.postCode } : null,
    address: p.address, country: p.country, taxId: p.tax_id ? `•••${p.tax_id.slice(-3)}` : null, vatId: p.vat_id, business: p.business, updatedAt: p.updated_at,
  };
}

export async function savePayout(userId: string, body: Record<string, unknown>) {
  const method: PayoutMethod = body.method === 'mobile_money' ? 'mobile_money' : body.method === 'wise' ? 'wise' : 'bank';
  const accountHolder = text(body.accountHolder, 120);
  let address = text(body.address, 300);
  let country = text(body.country, 2).toUpperCase();
  const taxId = text(body.taxId, 30) || null;
  const vatId = text(body.vatId, 20).toUpperCase().replace(/\s+/g, '') || null;
  const business = body.business === true;
  const errors: Record<string, string> = {};
  let iban: string | null = null, bic: string | null = null, mmCountry: string | null = null, mmPhone: string | null = null, mmProvider: string | null = null;
  let wiseDetails: WiseDetails | null = null;
  if (method === 'wise') {
    if (accountHolder.length < 2) errors.accountHolder = 'Enter the name on the bank account.';
    const bankCountry = text(body.bankCountry, 2).toUpperCase();
    if (bankCountry !== 'US' && bankCountry !== 'CA') errors.bankCountry = 'Choose the country of your bank: the United States or Canada.';
    const wc: WiseCountry = bankCountry === 'CA' ? 'CA' : 'US';
    let routing: string | null = null, institution: string | null = null, transit: string | null = null;
    if (wc === 'US') {
      routing = validAba(text(body.routingNumber, 20));
      if (!routing) errors.routingNumber = 'Enter the 9-digit routing number (ABA) of your bank.';
    } else {
      institution = text(body.institutionNumber, 10).replace(/\D/g, '');
      transit = text(body.transitNumber, 10).replace(/\D/g, '');
      if (!/^\d{3}$/.test(institution)) errors.institutionNumber = 'The institution number has 3 digits.';
      if (!/^\d{5}$/.test(transit)) errors.transitNumber = 'The transit number has 5 digits.';
    }
    const account = text(body.accountNumber, 30).replace(/[\s-]/g, '');
    if (!(wc === 'US' ? /^\d{4,17}$/ : /^\d{7,12}$/).test(account)) errors.accountNumber = wc === 'US' ? 'Enter the account number (4 to 17 digits).' : 'Enter the account number (7 to 12 digits).';
    const accountType = body.accountType === 'SAVINGS' ? 'SAVINGS' : 'CHECKING';
    const street = text(body.street, 120), city = text(body.city, 60), state = text(body.state, 2).toUpperCase();
    const postCode = validPostCode(wc, text(body.postCode, 12));
    if (street.length < 3) errors.street = 'Enter the street and number of your address.';
    if (city.length < 2) errors.city = 'Enter your city.';
    if (!regionsOf(wc).some(([c]) => c === state)) errors.state = wc === 'US' ? 'Choose your state.' : 'Choose your province or territory.';
    if (!postCode) errors.postCode = wc === 'US' ? 'Enter the ZIP code, e.g. 10001.' : 'Enter the postal code, e.g. M5V 2T6.';
    wiseDetails = { country: wc, routing, institution, transit, account, accountType, street, city, state, postCode: postCode ?? '', recipientId: null };
    // The bank's country is the author's address for Wise, and the tax address.
    if (!address) address = `${street}, ${city}, ${state} ${postCode ?? ''}`.trim();
    if (!country) country = wc;
  } else if (method === 'bank') {
    if (accountHolder.length < 2) errors.accountHolder = 'Enter the name on the bank account.';
    iban = validIban(text(body.iban, 50));
    if (!iban) errors.iban = 'Enter a valid IBAN (check the digits).';
    else if (!SEPA.has(iban.slice(0, 2))) errors.iban = 'BooksAtlas pays by SEPA transfer, which reaches banks in Europe only. Choose a US or Canadian bank account, mobile money, or contact us.';
    const bicRaw = text(body.bic, 11).toUpperCase().replace(/\s+/g, '');
    if (bicRaw && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bicRaw)) errors.bic = 'A BIC has 8 or 11 letters and digits.';
    bic = bicRaw || null;
  } else {
    if (accountHolder.length < 2) errors.accountHolder = 'Enter the name on the mobile money account.';
    mmCountry = text(body.mobileCountry, 2).toUpperCase();
    const wallet = MOBILE_MONEY_COUNTRIES[mmCountry];
    if (!wallet) errors.mobileCountry = 'Choose the country of your mobile money account.';
    mmPhone = text(body.phone, 30).replace(/[\s()+-]/g, '').replace(/^00/, '');
    if (!/^\d{9,15}$/.test(mmPhone)) errors.phone = 'Enter the phone number with its country code, e.g. +254 712 345 678.';
    else if (wallet && mobileMoneyConfigured()) {
      // pawaPay names the wallet's provider and cleans the number; a number from another country is refused.
      const predicted = await pawaPay().predictProvider?.(mmPhone).catch(() => null);
      if (!predicted) errors.phone = 'This number is not a mobile money number we can pay. Check it, with its country code.';
      else if (predicted.country && predicted.country !== wallet.iso3) errors.phone = 'This number belongs to another country than the one chosen.';
      else { mmPhone = predicted.phoneNumber; mmProvider = predicted.provider; }
    }
  }
  if (address.length < 5) errors.address = 'Enter your address (needed for tax reporting).';
  if (!/^[A-Z]{2}$/.test(country)) errors.country = 'Choose your country of residence.';
  if (vatId && !/^[A-Z]{2}[A-Z0-9]{2,14}$/.test(vatId)) errors.vatId = 'A VAT number starts with the country code, e.g. NL123456789B01.';
  if (Object.keys(errors).length) throw Object.assign(new PaymentError(Object.values(errors)[0]!, 400), { fields: errors });
  const row: PayoutDetails = {
    user_id: userId, method, account_holder: accountHolder, iban, bic, mm_country: mmCountry, mm_phone: mmPhone, mm_provider: mmProvider, wise: wiseDetails,
    address, country, tax_id: taxId, vat_id: vatId, business, updated_at: new Date().toISOString(),
  };
  if (!db()) memory.set(userId, row);
  else {
    // The iban column is not null: a mobile money or Wise row stores ''.
    const r = await db()!.from('author_payouts').upsert(sealedRow(row));
    if (r.error) throw new PaymentError('Payout details could not be saved.', 503);
  }
  return publicPayout(row);
}

export async function erasePayout(userId: string) {
  if (!db()) { memory.delete(userId); return; }
  const r = await db()!.from('author_payouts').delete().eq('user_id', userId);
  if (r.error) throw new PaymentError('Payout details could not be erased.', 503);
}

// ------------------------------------------------------------------------------------------- the payout ledger

const openedPayout = (p: Payout): Payout => ({ ...p, iban: unseal(p.iban) as string | null });

async function savePayoutRow(p: Payout) {
  if (!db()) { memoryPayouts.set(p.id, structuredClone(p)); return; }
  const r = await db()!.from('payouts').upsert({ ...p, iban: seal(p.iban) });
  if (r.error) throw new PaymentError('The payout could not be saved.', 503);
}
async function payoutsWhere(filter: { userId?: string; status?: PayoutStatus[]; batchId?: string }): Promise<Payout[]> {
  if (!db()) {
    return [...memoryPayouts.values()].filter((p) => (!filter.userId || p.user_id === filter.userId) && (!filter.status || filter.status.includes(p.status)) && (!filter.batchId || p.batch_id === filter.batchId))
      .sort((a, b) => b.created_at.localeCompare(a.created_at)).map((p) => structuredClone(p));
  }
  const query = () => {
    let q = db()!.from('payouts').select('*');
    if (filter.userId) q = q.eq('user_id', filter.userId);
    if (filter.status) q = q.in('status', filter.status);
    if (filter.batchId) q = q.eq('batch_id', filter.batchId);
    return q.order('created_at', { ascending: false }).order('id', { ascending: true });
  };
  const r = await readAllPages((from, to) => query().range(from, to), 5000);
  if (r.error) throw new PaymentError('Payouts could not be loaded.', 503);
  return (r.data as Payout[]).map(openedPayout);
}
async function payoutById(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  if (!db()) return structuredClone(memoryPayouts.get(id) ?? null);
  const r = await db()!.from('payouts').select('*').eq('id', id).maybeSingle();
  if (r.error) throw new PaymentError('The payout could not be read.', 503);
  return r.data ? openedPayout(r.data as Payout) : null;
}
async function allPayoutDetails(): Promise<PayoutDetails[]> {
  if (!db()) return [...memory.values()].map((p) => normalise(structuredClone(p))!);
  const r = await db()!.from('author_payouts').select('*').limit(10_000);
  if (r.error) throw new PaymentError('Payout details could not be read.', 503);
  sealLater(r.data as PayoutDetails[]);
  return (r.data as PayoutDetails[]).map((p) => normalise(openedRow(p))!);
}

/** What each author has been paid or is being paid (for the owner's business view). */
export async function paidOutByUser() {
  const m = new Map<string, number>();
  for (const p of await payoutsWhere({ status: ['pending', 'sent', 'paid'] })) m.set(p.user_id, (m.get(p.user_id) ?? 0) + p.amount_cents);
  return m;
}

/** Paid, or on its way: counted against the balance. A failed payout returns to the balance. */
const COUNTED: PayoutStatus[] = ['pending', 'sent', 'paid'];

/** What the author can be paid now, what is still in the refund window, and what has been paid. */
export async function payoutBalance(userId: string, memoryInvoices: () => Invoice[], now = new Date()) {
  const { sales } = await authorSaleRows(userId, memoryInvoices);
  const cutoff = new Date(now.getTime() - HOLD_DAYS * 86_400_000).toISOString();
  const kept = sales.filter((s) => !s.refunded);
  const clearedCents = kept.filter((s) => s.at < cutoff).reduce((n, s) => n + authorShareOf(s.net, s.at), 0);
  const heldCents = kept.filter((s) => s.at >= cutoff).reduce((n, s) => n + authorShareOf(s.net, s.at), 0);
  const payouts = await payoutsWhere({ userId });
  const method = (await getPayout(userId).catch(() => null))?.method;
  const paidCents = payouts.filter((p) => p.status === 'paid').reduce((n, p) => n + p.amount_cents, 0);
  const inProgressCents = payouts.filter((p) => p.status === 'pending' || p.status === 'sent').reduce((n, p) => n + p.amount_cents, 0);
  const oldestHeld = kept.filter((s) => s.at >= cutoff).map((s) => s.at).sort()[0];
  return {
    currency: 'EUR', availableCents: clearedCents - paidCents - inProgressCents, heldCents, paidCents, inProgressCents,
    minimumCents: minimumFor(method), holdDays: HOLD_DAYS,
    /** When the oldest held sale can be paid. */
    nextReleaseAt: oldestHeld ? new Date(new Date(oldestHeld).getTime() + HOLD_DAYS * 86_400_000).toISOString() : null,
    payouts: payouts.map((p) => ({ id: p.id, at: p.created_at, amountCents: p.amount_cents, method: p.method, destination: p.destination, currency: p.currency, localAmount: p.local_amount, status: p.status })),
  };
}

// ------------------------------------------------------------------------------------------- payout runs (admin)

const complete = (d: PayoutDetails) => (d.method === 'bank' ? !!d.iban : d.method === 'wise' ? !!d.wise : !!(d.mm_country && d.mm_phone && MOBILE_MONEY_COUNTRIES[d.mm_country]));

/** Every author with payout details: balance, and whether a run would pay them. */
export async function payoutOverview(memoryInvoices: () => Invoice[], now = new Date()) {
  // Mobile money and Wise payouts on their way: ask pawaPay and Wise where they are first.
  for (const p of await payoutsWhere({ status: ['sent', 'pending'] })) {
    if (p.method === 'wise') await refreshWisePayout(p).catch(() => undefined);
    else await refreshMobileMoneyPayout(p).catch(() => undefined);
  }
  const authors = [];
  for (const d of await allPayoutDetails()) {
    const b = await payoutBalance(d.user_id, memoryInvoices, now);
    authors.push({
      userId: d.user_id, accountHolder: d.account_holder, method: d.method, destination: destinationOf(d), country: d.country,
      availableCents: b.availableCents, heldCents: b.heldCents, paidCents: b.paidCents, inProgressCents: b.inProgressCents,
      minimumCents: minimumFor(d.method),
      due: complete(d) && b.availableCents >= minimumFor(d.method),
    });
  }
  const recent = (await payoutsWhere({})).slice(0, 200).map(({ iban: _i, bic: _b, ...p }) => p);
  const batches = [...new Set((await payoutsWhere({ status: ['pending'] })).map((p) => p.batch_id).filter(Boolean))] as string[];
  const all = await payoutsWhere({ status: ['pending'] });
  const wiseWaiting = all.filter((p) => p.method === 'wise' && p.provider_ref);
  return {
    minimumCents: MIN_PAYOUT_CENTS, wiseMinimumCents: MIN_WISE_PAYOUT_CENTS, holdDays: HOLD_DAYS, authors: authors.sort((a, b) => b.availableCents - a.availableCents), recent, openBankBatches: batches,
    mobileMoney: mobileMoneyConfigured(), wise: wiseConfigured(), sepaDebtor: !!debtor(),
    /** Wise transfers the owner still has to approve and pay in Wise. */
    wiseAwaitingApproval: { count: wiseWaiting.length, totalCents: wiseWaiting.reduce((n, p) => n + p.amount_cents, 0) },
  };
}

const destinationOf = (d: PayoutDetails) => (d.method === 'bank' ? maskIban(d.iban ?? '')
  : d.method === 'wise' ? `${d.wise?.country === 'CA' ? 'Canada' : 'United States'} ${maskAccount(d.wise?.account ?? '')}`
  : `${MOBILE_MONEY_COUNTRIES[d.mm_country ?? '']?.name ?? d.mm_country} ${maskPhone(d.mm_phone ?? '')}`);

let running = false;
/**
 * Pays every author who is due: bank payouts go into one new batch (a SEPA file), mobile money payouts are sent
 * to pawaPay now. Each payout is recorded before any money moves, so a crash can never pay twice.
 */
export async function runPayouts(memoryInvoices: () => Invoice[], now = new Date()) {
  if (running) throw new PaymentError('A payout run is already in progress.', 409);
  running = true;
  try {
    const batchId = `BA-PAY-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${randomUUID().slice(0, 6)}`;
    const created: Payout[] = [];
    for (const d of await allPayoutDetails()) {
      if (!complete(d)) continue;
      const { availableCents } = await payoutBalance(d.user_id, memoryInvoices, now);
      if (availableCents < minimumFor(d.method)) continue;
      if (d.method === 'mobile_money' && !mobileMoneyConfigured()) continue;
      if (d.method === 'wise' && !wiseConfigured()) continue;
      const at = new Date().toISOString();
      const p: Payout = {
        id: randomUUID(), user_id: d.user_id, amount_cents: availableCents, method: d.method, destination: destinationOf(d), account_holder: d.account_holder,
        iban: d.iban, bic: d.bic, currency: 'EUR', local_amount: null, status: 'pending', batch_id: d.method === 'bank' ? batchId : null, failure: null,
        created_at: at, updated_at: at,
      };
      if (d.method === 'mobile_money') await sendMobileMoney(p, d);
      else if (d.method === 'wise') await sendWise(p, d);
      else await savePayoutRow(p);
      created.push(p);
    }
    const bank = created.filter((p) => p.method === 'bank');
    const viaWise = created.filter((p) => p.method === 'wise');
    logger.info({ event: 'payouts.run', bank: bank.length, wise: viaWise.length, mobileMoney: created.length - bank.length - viaWise.length }, 'Payout run');
    return {
      batchId: bank.length ? batchId : null,
      bank: { count: bank.length, totalCents: bank.reduce((n, p) => n + p.amount_cents, 0) },
      mobileMoney: created.filter((p) => p.method === 'mobile_money').map((p) => ({ id: p.id, amountCents: p.amount_cents, localAmount: p.local_amount, currency: p.currency, status: p.status, failure: p.failure })),
      wise: viaWise.map((p) => ({ id: p.id, amountCents: p.amount_cents, localAmount: p.local_amount, currency: p.currency, status: p.status, failure: p.failure })),
    };
  } finally { running = false; }
}

/** The euro amount in the wallet's currency, rounded down to a whole unit (pawaPay wallets often take no decimals). */
async function localPayoutAmount(cents: number, currency: string) {
  return String(Math.floor((cents / 100) * (await pawaPay().rate(currency)) + 1e-9));
}

async function sendMobileMoney(p: Payout, d: PayoutDetails) {
  const wallet = MOBILE_MONEY_COUNTRIES[d.mm_country!]!;
  const client = pawaPay();
  let provider = d.mm_provider, phone = d.mm_phone!;
  if (!provider) {
    const predicted = await client.predictProvider?.(phone).catch(() => null);
    if (predicted && (!predicted.country || predicted.country === wallet.iso3)) { provider = predicted.provider; phone = predicted.phoneNumber; }
  }
  p.currency = wallet.currency;
  p.local_amount = await localPayoutAmount(p.amount_cents, wallet.currency);
  if (!provider) { p.status = 'failed'; p.failure = 'The mobile money provider of this number is not known; ask the author to check the number.'; await savePayoutRow(p); return; }
  // Recorded before pawaPay is called: a repeat with the same payoutId is ignored by pawaPay.
  await savePayoutRow(p);
  try {
    const r = await client.payout!({
      payoutId: p.id, amount: p.local_amount, currency: wallet.currency, clientReferenceId: p.id,
      recipient: { type: 'MMO', accountDetails: { phoneNumber: phone, provider } }, customerMessage: 'BooksAtlas royalties',
    });
    if (r.status === 'ACCEPTED' || r.status === 'DUPLICATE_IGNORED') p.status = 'sent';
    else { p.status = 'failed'; p.failure = r.failureReason?.failureMessage ?? r.failureReason?.failureCode ?? `pawaPay: ${r.status}`; }
  } catch {
    // pawaPay's answer was lost: the payout may still exist; the status check decides (NOT_FOUND = failed).
    p.status = 'sent';
  }
  p.updated_at = new Date().toISOString();
  await savePayoutRow(p);
}

/** pawaPay's API, never a callback, decides whether a mobile money payout is paid. */
async function refreshMobileMoneyPayout(p: Payout) {
  if (p.method !== 'mobile_money' || (p.status !== 'sent' && p.status !== 'pending')) return p;
  const r = await pawaPay().payoutStatus?.(p.id);
  if (!r) return p;
  const age = Date.now() - new Date(p.created_at).getTime();
  if (r.status === 'COMPLETED') p.status = 'paid';
  else if (r.status === 'FAILED') { p.status = 'failed'; p.failure = r.failureReason?.failureMessage ?? r.failureReason?.failureCode ?? 'Failed at the provider.'; }
  else if (r.status === 'NOT_FOUND' && age > 20 * 60_000) { p.status = 'failed'; p.failure = 'pawaPay never received this payout.'; }
  else return p;
  p.updated_at = new Date().toISOString();
  await savePayoutRow(p);
  logger.info({ event: 'payouts.mobile_money', id: p.id, status: p.status }, 'Mobile money payout settled');
  return p;
}

// ------------------------------------------------------------------------------------------- Wise

async function saveRecipientId(userId: string, recipientId: number) {
  const d = await getPayout(userId);
  if (!d?.wise) return;
  const wiseDetails = { ...d.wise, recipientId };
  if (!db()) { memory.set(userId, { ...d, wise: wiseDetails }); return; }
  const r = await db()!.from('author_payouts').update({ wise: sealJson(wiseDetails) }).eq('user_id', userId);
  if (r.error) logger.warn({ event: 'payouts.wise_recipient_save_failed' }, 'Wise recipient id not saved');
}

const wiseRecipient = (d: PayoutDetails) => {
  const w = d.wise!;
  const address = { country: w.country, state: w.state, city: w.city, postCode: w.postCode, firstLine: w.street };
  const legalType = d.business ? 'BUSINESS' : 'PRIVATE';
  return w.country === 'US'
    ? { currency: 'USD', type: 'aba', accountHolderName: d.account_holder, details: { legalType, abartn: w.routing, accountNumber: w.account, accountType: w.accountType, address } }
    : { currency: 'CAD', type: 'canadian', accountHolderName: d.account_holder, details: { legalType, institutionNumber: w.institution, transitNumber: w.transit, accountNumber: w.account, accountType: w.accountType, address } };
};

/**
 * A Wise payout: the author receives the euro amount converted at Wise's rate; Wise's fee is added on top, paid by
 * BooksAtlas (a first quote gives the rate, a second asks for that exact amount in USD or CAD). The transfer then
 * waits for the owner to approve and pay it in Wise. The payout id is the transfer's customerTransactionId, so
 * Wise never makes the same transfer twice.
 */
async function sendWise(p: Payout, d: PayoutDetails) {
  const client = wise();
  const currency = WISE_CURRENCY[d.wise!.country];
  p.currency = currency;
  await savePayoutRow(p);
  try {
    let recipientId = d.wise!.recipientId;
    if (!recipientId) { recipientId = (await client.createRecipient(wiseRecipient(d))).id; await saveRecipientId(d.user_id, recipientId); }
    const euros = p.amount_cents / 100;
    const first = await client.quote({ sourceCurrency: 'EUR', targetCurrency: currency, sourceAmount: euros, targetAccount: recipientId, payOut: 'BANK_TRANSFER' });
    const target = Math.floor(euros * first.rate * 100 + 1e-6) / 100;
    const quote = await client.quote({ sourceCurrency: 'EUR', targetCurrency: currency, targetAmount: target, targetAccount: recipientId, payOut: 'BANK_TRANSFER' });
    p.local_amount = target.toFixed(2);
    const transfer = await client.createTransfer({ targetAccount: recipientId, quoteUuid: quote.id, customerTransactionId: p.id, details: { reference: 'BooksAtlas' } });
    p.provider_ref = String(transfer.id);
    p.status = payoutStatusOfWise(transfer.status);
  } catch (e) {
    // A refusal (wrong account details, for instance) returns the amount to the balance; anything else leaves the
    // payout pending for the owner to check in Wise and, if no transfer exists, mark as not delivered.
    if (e instanceof WiseRefusal) { p.status = 'failed'; p.failure = e.message; }
    else p.failure = 'Wise did not answer; check Wise for a transfer before marking this payout not delivered.';
  }
  p.updated_at = new Date().toISOString();
  await savePayoutRow(p);
}

/** Wise's transfer status decides whether a Wise payout is paid, still waiting, or came back. */
async function refreshWisePayout(p: Payout) {
  if (p.method !== 'wise' || !p.provider_ref || (p.status !== 'sent' && p.status !== 'pending')) return p;
  const t = await wise().transfer(p.provider_ref);
  if (!t) return p;
  const next = payoutStatusOfWise(t.status);
  if (next === p.status) return p;
  p.status = next;
  if (next === 'failed') p.failure = `Wise: ${t.status.replace(/_/g, ' ')}`;
  p.updated_at = new Date().toISOString();
  await savePayoutRow(p);
  logger.info({ event: 'payouts.wise', id: p.id, status: p.status }, 'Wise payout updated');
  return p;
}

/** pawaPay's payout callback: only a signal to check the payout through the API. Always acknowledged. */
export async function handlePayoutCallback(body: unknown) {
  const id = typeof (body as { payoutId?: unknown })?.payoutId === 'string' ? (body as { payoutId: string }).payoutId : '';
  const p = await payoutById(id).catch(() => null);
  if (p) await refreshMobileMoneyPayout(p).catch((e) => logger.warn({ event: 'payouts.callback_check_failed', error: (e as Error).message }, 'Payout check failed'));
  return { received: true };
}

/** The bank has carried out the SEPA file: the batch's payouts are paid. */
export async function markBatchPaid(batchId: string) {
  const rows = await payoutsWhere({ batchId, status: ['pending'] });
  if (!rows.length) throw new PaymentError('No open bank payouts in this batch.', 404);
  const at = new Date().toISOString();
  for (const p of rows) await savePayoutRow({ ...p, status: 'paid', updated_at: at });
  return { paid: rows.length };
}

/** A bank payout came back, or was never sent: it returns to the author's balance. */
export async function markPayoutFailed(id: string, reason: unknown) {
  const p = await payoutById(id);
  if (!p) throw new PaymentError('Payout not found.', 404);
  if (p.status === 'failed') return p;
  if (p.method === 'mobile_money' && p.status !== 'pending') throw new PaymentError('pawaPay decides the outcome of a mobile money payout.', 409);
  if (p.method === 'wise' && p.provider_ref) throw new PaymentError('Wise decides the outcome of this payout: cancel the transfer in Wise if it should not be paid.', 409);
  const next = { ...p, status: 'failed' as const, failure: text(reason, 200) || 'Marked failed by an administrator.', updated_at: new Date().toISOString() };
  await savePayoutRow(next);
  return next;
}

// ------------------------------------------------------------------------------------------- SEPA file

function debtor() {
  const iban = validIban(process.env.PAYOUT_DEBTOR_IBAN?.trim() ?? '');
  if (!iban) return null;
  const bic = (process.env.PAYOUT_DEBTOR_BIC?.trim() ?? '').toUpperCase();
  return { iban, bic: /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic) ? bic : null };
}

/** The SEPA character set (Latin letters, digits and a few signs); accents are dropped. */
const sepaText = (t: string, max: number) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9/?:().,'+\- ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) || 'NOTPROVIDED';
const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const euros = (cents: number) => (cents / 100).toFixed(2);

/**
 * The batch as an ISO 20022 pain.001.001.03 credit-transfer file, the format Dutch banks (Rabobank, ING, ABN AMRO)
 * accept for batch payments. The paying account is PAYOUT_DEBTOR_IBAN (and PAYOUT_DEBTOR_BIC, optional).
 */
export async function sepaFile(batchId: string, debtorName: string, now = new Date()) {
  const from = debtor();
  if (!from) throw new PaymentError('Set PAYOUT_DEBTOR_IBAN (the BooksAtlas business account) to create the bank file.', 503);
  const rows = (await payoutsWhere({ batchId, status: ['pending'] })).filter((p) => p.method === 'bank' && p.iban);
  if (!rows.length) throw new PaymentError('No open bank payouts in this batch.', 404);
  const total = rows.reduce((n, p) => n + p.amount_cents, 0);
  const created = now.toISOString().slice(0, 19);
  const execution = now.toISOString().slice(0, 10);
  const id = sepaText(batchId, 35);
  const agent = (bic: string | null) => (bic ? `<FinInstnId><BIC>${bic}</BIC></FinInstnId>` : '<FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId>');
  const tx = rows.map((p) => `
      <CdtTrfTxInf>
        <PmtId><EndToEndId>${sepaText(p.id.replace(/-/g, '').slice(0, 35), 35)}</EndToEndId></PmtId>
        <Amt><InstdAmt Ccy="EUR">${euros(p.amount_cents)}</InstdAmt></Amt>${p.bic ? `
        <CdtrAgt>${agent(p.bic)}</CdtrAgt>` : ''}
        <Cdtr><Nm>${xml(sepaText(p.account_holder, 70))}</Nm></Cdtr>
        <CdtrAcct><Id><IBAN>${p.iban}</IBAN></Id></CdtrAcct>
        <RmtInf><Ustrd>${xml(sepaText(`BooksAtlas royalties ${batchId}`, 140))}</Ustrd></RmtInf>
      </CdtTrfTxInf>`).join('');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>${id}</MsgId>
      <CreDtTm>${created}</CreDtTm>
      <NbOfTxs>${rows.length}</NbOfTxs>
      <CtrlSum>${euros(total)}</CtrlSum>
      <InitgPty><Nm>${xml(sepaText(debtorName, 70))}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${id}</PmtInfId>
      <PmtMtd>TRF</PmtMtd>
      <BtchBookg>true</BtchBookg>
      <NbOfTxs>${rows.length}</NbOfTxs>
      <CtrlSum>${euros(total)}</CtrlSum>
      <PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl></PmtTpInf>
      <ReqdExctnDt>${execution}</ReqdExctnDt>
      <Dbtr><Nm>${xml(sepaText(debtorName, 70))}</Nm></Dbtr>
      <DbtrAcct><Id><IBAN>${from.iban}</IBAN></Id></DbtrAcct>
      <DbtrAgt>${agent(from.bic)}</DbtrAgt>
      <ChrgBr>SLEV</ChrgBr>${tx}
    </PmtInf>
  </CstmrCdtTrfInitn>
</Document>
`;
  return { filename: `${id}.xml`, xml: body, count: rows.length, totalCents: total };
}
