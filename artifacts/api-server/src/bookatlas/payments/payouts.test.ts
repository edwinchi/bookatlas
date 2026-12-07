import test from 'node:test';
import assert from 'node:assert/strict';
import { createSubmission, saveSubmission } from '../ebookPrep/submissions.js';
import { issueInvoice, markInvoiceRefunded, memoryInvoices } from './invoices.js';
import { setPawaPayClient } from './mobileMoney.js';
import { HOLD_DAYS, markBatchPaid, markPayoutFailed, payoutBalance, payoutOverview, runPayouts, savePayout, sepaFile, validIban } from './payouts.js';

/** A valid IBAN for any country: the check digits computed with mod 97. */
function iban(country: string, bban: string) {
  const digits = (bban + country + '00').replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
  return `${country}${String(98 - rest).padStart(2, '0')}${bban}`;
}

const payouts: Record<string, unknown>[] = [];
let payoutState = 'ACCEPTED';
setPawaPayClient({
  paymentPage: async () => ({ redirectUrl: 'https://paywith.pawapay.io/' }),
  deposit: async () => null,
  refund: async () => ({ status: 'ACCEPTED' }),
  rate: async (c) => ({ KES: 151.2 } as Record<string, number>)[c]!,
  predictProvider: async (phone) => (phone.startsWith('254') ? { country: 'KEN', provider: 'MPESA_KEN', phoneNumber: phone } : phone.startsWith('233') ? { country: 'GHA', provider: 'MTN_MOMO_GHA', phoneNumber: phone } : null),
  payout: async (body) => { payouts.push(body); return { status: 'ACCEPTED' }; },
  payoutStatus: async () => ({ status: payoutState }),
});
process.env.PAYOUT_DEBTOR_IBAN = 'NL91ABNA0417164300';

let n = 0;
async function authorWithSales(userId: string, bookId: string, sales: { country: string; gross: number }[]) {
  const sub = await createSubmission(userId, `${userId}@example.com`, { title: `Book of ${userId}`, author: userId } as never, null as never);
  await saveSubmission(sub, { status: 'published', book_id: bookId });
  for (const s of sales) {
    n += 1;
    await issueInvoice({
      checkoutSessionId: `cs_p${n}`, paymentIntentId: `pi_p${n}`, userId: `buyer_${n}`, buyerEmail: null, buyerName: null, buyerCountry: s.country,
      currency: 'eur', withdrawalWaiverAt: new Date().toISOString(), lines: [{ bookId, title: 'x', gross: s.gross }],
    });
  }
  return n;
}
const address = { address: 'Keizerstraat 1, 8011 HE Zwolle', country: 'NL', business: false };
const later = new Date(Date.now() + (HOLD_DAYS + 1) * 86_400_000);

test('payout details: a European IBAN, or a mobile money number that pawaPay recognises for the chosen country', async () => {
  assert.equal(validIban('NL91 ABNA 0417 1643 00'), 'NL91ABNA0417164300');
  await assert.rejects(savePayout('user_x', { method: 'bank', accountHolder: 'Ada', iban: iban('BR', '00360305000010009795493P1'), ...address }), /SEPA/);
  await assert.rejects(savePayout('user_x', { method: 'mobile_money', accountHolder: 'Ada', mobileCountry: 'KE', phone: '+233 24 123 4567', ...address }), /another country/);
  await assert.rejects(savePayout('user_x', { method: 'mobile_money', accountHolder: 'Ada', mobileCountry: 'KE', phone: '12' , ...address }), /country code/);
  const saved = await savePayout('user_x', { method: 'mobile_money', accountHolder: 'Wanjiru Kamau', mobileCountry: 'KE', phone: '+254 712 345 678', ...address, country: 'KE' });
  assert.equal(saved.configured && saved.phone, '+254 •••• 678');
});

test('a payout run pays sales older than 30 days: one SEPA file for bank accounts, M-Pesa through pawaPay; refunds after a payout come off the next one', async () => {
  // Amara (Dutch bank account): ten €4.99 sales in the Netherlands, one refunded: 9 × 81% of €4.58 = €33.39.
  const last = await authorWithSales('user_amara', 'atlas-ebook-a0a0a0a0', Array.from({ length: 10 }, () => ({ country: 'NL', gross: 499 })));
  await markInvoiceRefunded(`pi_p${last}`);
  await savePayout('user_amara', { method: 'bank', accountHolder: 'Amara Ọkàfor', iban: 'NL91 ABNA 0417 1643 00', bic: 'ABNANL2A', ...address });
  // Wanjiru (M-Pesa, Kenya): three €4.99 sales in Kenya, no VAT: 3 × 81% of €4.99 = €12.12.
  await authorWithSales('user_wanjiru', 'atlas-ebook-b0b0b0b0', [{ country: 'KE', gross: 499 }, { country: 'KE', gross: 499 }, { country: 'KE', gross: 499 }]);
  await savePayout('user_wanjiru', { method: 'mobile_money', accountHolder: 'Wanjiru Kamau', mobileCountry: 'KE', phone: '+254712345678', ...address, country: 'KE' });
  // Kofi: one sale, €3.71, under the €10 minimum.
  await authorWithSales('user_kofi', 'atlas-ebook-c0c0c0c0', [{ country: 'NL', gross: 499 }]);
  await savePayout('user_kofi', { method: 'bank', accountHolder: 'Kofi Mensah', iban: iban('BE', '539007547034'), ...address });

  // Today everything is still in the 30-day refund window.
  const now = await payoutBalance('user_amara', memoryInvoices);
  assert.equal(now.availableCents, 0);
  assert.equal(now.heldCents, 3339);

  const before = await payoutOverview(memoryInvoices, later);
  assert.deepEqual(before.authors.filter((a) => a.userId !== 'user_x').map((a) => [a.userId, a.availableCents, a.due]), [['user_amara', 3339, true], ['user_wanjiru', 1212, true], ['user_kofi', 371, false]]);

  const run = await runPayouts(memoryInvoices, later);
  assert.deepEqual(run.bank, { count: 1, totalCents: 3339 });
  assert.equal(run.mobileMoney.length, 1);
  assert.deepEqual(payouts[0]!.recipient, { type: 'MMO', accountDetails: { phoneNumber: '254712345678', provider: 'MPESA_KEN' } });
  assert.equal(payouts[0]!.amount, '1832', '€12.12 at 151.2 KES, rounded down');
  assert.equal(payouts[0]!.currency, 'KES');

  // Nothing is paid twice: the balance is spoken for until the payout succeeds or fails.
  assert.equal((await payoutBalance('user_amara', memoryInvoices, later)).availableCents, 0);
  const again = await runPayouts(memoryInvoices, later);
  assert.equal(again.bank.count + again.mobileMoney.length, 0);

  // The bank file: one transfer from the BooksAtlas account to Amara, accents removed for SEPA.
  const file = await sepaFile(run.batchId!, 'Atlantean Globals Services', later);
  assert.match(file.xml, /<NbOfTxs>1<\/NbOfTxs>/);
  assert.match(file.xml, /<CtrlSum>33\.39<\/CtrlSum>/);
  assert.match(file.xml, /<DbtrAcct><Id><IBAN>NL91ABNA0417164300<\/IBAN>/);
  assert.match(file.xml, /<Cdtr><Nm>Amara Okafor<\/Nm><\/Cdtr>/);
  assert.match(file.xml, /<InstdAmt Ccy="EUR">33\.39<\/InstdAmt>/);
  await markBatchPaid(run.batchId!);
  assert.equal((await payoutBalance('user_amara', memoryInvoices, later)).paidCents, 3339);

  // M-Pesa counts as paid only when pawaPay's API says COMPLETED.
  assert.equal((await payoutBalance('user_wanjiru', memoryInvoices, later)).paidCents, 0);
  payoutState = 'COMPLETED';
  await payoutOverview(memoryInvoices, later);
  const w = await payoutBalance('user_wanjiru', memoryInvoices, later);
  assert.deepEqual([w.paidCents, w.availableCents, w.payouts[0]!.localAmount, w.payouts[0]!.status], [1212, 0, '1832', 'paid']);
  await assert.rejects(markPayoutFailed(w.payouts[0]!.id, 'x'), /pawaPay decides/);

  // A refund after the payout: the €3.71 comes off Amara's next payout.
  await markInvoiceRefunded(`pi_p${last - 1}`);
  assert.equal((await payoutBalance('user_amara', memoryInvoices, later)).availableCents, -371);
});

test('a bank payout that comes back returns to the balance', async () => {
  await authorWithSales('user_bounce', 'atlas-ebook-d0d0d0d0', Array.from({ length: 4 }, () => ({ country: 'NL', gross: 499 })));
  await savePayout('user_bounce', { method: 'bank', accountHolder: 'Ngozi Adichie', iban: iban('DE', '370400440532013000'), ...address });
  const run = await runPayouts(memoryInvoices, later);
  assert.equal(run.bank.totalCents, 1484);
  const [p] = (await payoutBalance('user_bounce', memoryInvoices, later)).payouts;
  await markPayoutFailed(p!.id, 'Account closed');
  assert.equal((await payoutBalance('user_bounce', memoryInvoices, later)).availableCents, 1484);
});

test('Wise: a US or Canadian bank account is checked, paid from €25 in USD or CAD, and counts as paid when Wise has sent it', async () => {
  const { setWiseClient } = await import('./wise.js');
  const calls: { kind: string; body: Record<string, unknown> }[] = [];
  const transfers = new Map<string, string>();
  setWiseClient({
    createRecipient: async (body) => { calls.push({ kind: 'recipient', body }); return { id: 70001 + calls.length }; },
    quote: async (body) => { calls.push({ kind: 'quote', body }); return { id: `q-${calls.length}`, rate: body.targetCurrency === 'USD' ? 1.0834 : 1.4712 }; },
    createTransfer: async (body) => { calls.push({ kind: 'transfer', body }); const id = String(90000 + transfers.size); transfers.set(id, 'incoming_payment_waiting'); return { id: Number(id), status: 'incoming_payment_waiting' }; },
    transfer: async (id) => (transfers.has(id) ? { id: Number(id), status: transfers.get(id)! } : null),
  });
  const us = { method: 'wise', accountHolder: 'Maya Johnson', bankCountry: 'US', accountType: 'CHECKING', street: '100 Main Street', city: 'Atlanta', state: 'GA', postCode: '30303', country: 'US', business: false };
  await assert.rejects(savePayout('user_maya', { ...us, routingNumber: '026009594', accountNumber: '12345678' }), /routing number/, 'a wrong ABA check digit');
  await assert.rejects(savePayout('user_maya', { ...us, routingNumber: '026009593', accountNumber: '12345678', state: 'ZZ' }), /state/);
  await assert.rejects(savePayout('user_maya', { ...us, routingNumber: '026009593', accountNumber: '12345678', postCode: '3030' }), /ZIP/);
  const saved = await savePayout('user_maya', { ...us, routingNumber: '026 009 593', accountNumber: '1234 5678' });
  assert.deepEqual(saved.configured && saved.wise, { bankCountry: 'US', account: '•••• 5678', accountType: 'CHECKING', street: '100 Main Street', city: 'Atlanta', state: 'GA', postCode: '30303' });
  assert.equal(saved.configured && saved.address, '100 Main Street, Atlanta, GA 30303');
  await assert.rejects(savePayout('user_luc', { method: 'wise', accountHolder: 'Luc Tremblay', bankCountry: 'CA', institutionNumber: '01', transitNumber: '12345', accountNumber: '1234567', street: '1 rue Sainte-Catherine', city: 'Montréal', state: 'QC', postCode: 'H2X 1Z4' }), /institution number/);
  await savePayout('user_luc', { method: 'wise', accountHolder: 'Luc Tremblay', bankCountry: 'CA', institutionNumber: '001', transitNumber: '12345', accountNumber: '1234567', accountType: 'SAVINGS', street: '1 rue Sainte-Catherine', city: 'Montréal', state: 'QC', postCode: 'h2x1z4' });

  // Maya: eight €4.99 sales in the US (no VAT): 8 × 81% of €4.99 = €32.32. Luc: four, €16.16, under the €25 Wise minimum.
  await authorWithSales('user_maya', 'atlas-ebook-e0e0e0e0', Array.from({ length: 8 }, () => ({ country: 'US', gross: 499 })));
  await authorWithSales('user_luc', 'atlas-ebook-f0f0f0f0', Array.from({ length: 4 }, () => ({ country: 'CA', gross: 499 })));
  const before = await payoutOverview(memoryInvoices, later);
  const row = (id: string) => before.authors.find((a) => a.userId === id)!;
  assert.deepEqual([row('user_maya').availableCents, row('user_maya').due, row('user_maya').destination], [3232, true, 'United States •••• 5678']);
  assert.deepEqual([row('user_luc').availableCents, row('user_luc').due, row('user_luc').minimumCents], [1616, false, 2500]);
  assert.equal((await payoutBalance('user_luc', memoryInvoices, later)).minimumCents, 2500);

  const run = await runPayouts(memoryInvoices, later);
  assert.equal(run.wise.length, 1);
  assert.deepEqual(run.wise[0]!.currency, 'USD');
  assert.equal(run.wise[0]!.localAmount, '35.01', '€32.32 at 1.0834, rounded down; Wise’s fee comes on top, paid by BooksAtlas');
  const recipient = calls.find((c) => c.kind === 'recipient')!.body as { type: string; details: Record<string, unknown> };
  assert.equal(recipient.type, 'aba');
  assert.deepEqual([recipient.details.abartn, recipient.details.accountNumber, recipient.details.legalType], ['026009593', '12345678', 'PRIVATE']);
  assert.deepEqual(recipient.details.address, { country: 'US', state: 'GA', city: 'Atlanta', postCode: '30303', firstLine: '100 Main Street' });
  const quotes = calls.filter((c) => c.kind === 'quote').map((c) => c.body);
  assert.deepEqual([quotes[0]!.sourceAmount, quotes[1]!.targetAmount, quotes[1]!.targetAccount], [32.32, 35.01, 70002]);
  const transfer = calls.find((c) => c.kind === 'transfer')!.body;
  assert.equal(transfer.customerTransactionId, run.wise[0]!.id, 'the payout id: Wise never makes the same transfer twice');

  // Waiting for the owner to approve it in Wise: on its way, not paid, and not paid again by a second run.
  const waiting = await payoutOverview(memoryInvoices, later);
  assert.deepEqual(waiting.wiseAwaitingApproval, { count: 1, totalCents: 3232 });
  assert.equal((await runPayouts(memoryInvoices, later)).wise.length, 0);
  await assert.rejects(markPayoutFailed(run.wise[0]!.id, 'x'), /Wise decides/);
  transfers.set('90000', 'outgoing_payment_sent');
  await payoutOverview(memoryInvoices, later);
  const maya = await payoutBalance('user_maya', memoryInvoices, later);
  assert.deepEqual([maya.paidCents, maya.availableCents, maya.payouts[0]!.status, maya.payouts[0]!.localAmount], [3232, 0, 'paid', '35.01']);

  // Three more sales take Luc past €25 (7 × €4.04 = €28.28): paid in CAD to his Canadian account. The owner cancels it in Wise: back in his balance.
  await authorWithSales('user_luc', 'atlas-ebook-f0f0f0f0', [{ country: 'CA', gross: 499 }, { country: 'CA', gross: 499 }, { country: 'CA', gross: 499 }]);
  const second = await runPayouts(memoryInvoices, later);
  assert.deepEqual([second.wise[0]!.currency, second.wise[0]!.amountCents], ['CAD', 2828]);
  assert.equal((calls.filter((c) => c.kind === 'recipient').at(-1)!.body as { type: string }).type, 'canadian');
  transfers.set('90001', 'cancelled');
  await payoutOverview(memoryInvoices, later);
  assert.equal((await payoutBalance('user_luc', memoryInvoices, later)).availableCents, 2828);
  setWiseClient(null);
});
