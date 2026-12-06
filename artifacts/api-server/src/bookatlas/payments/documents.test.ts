import test from 'node:test';
import assert from 'node:assert/strict';
import { localize } from '@workspace/bookatlas-catalog/server-text';
import { issueInvoice, renderInvoiceHtml } from './invoices.js';
import { renderRoyaltyStatement } from './authorSales.js';

const sale = (id: string, country: string, ref: string) => issueInvoice({
  checkoutSessionId: `cs_${id}`, paymentIntentId: ref, userId: `buyer_${id}`, buyerEmail: 'reader@example.com', buyerName: 'Awa', buyerCountry: country,
  currency: 'eur', withdrawalWaiverAt: '2026-12-06T10:15:00.000Z', lines: [{ bookId: 'atlas-ebook-d0c0d0c0', title: 'Le Souffle des ancêtres', gross: 199 }],
});

test('invoices in Dutch and French name the real payment method and the VAT reason', async () => {
  const nl = renderInvoiceHtml(await sale('nl', 'NL', 'pi_docnl'), 'nl');
  assert.match(nl, /<html lang="nl">/);
  assert.match(nl, /<h1>(Factuur|Kwitantie)<\/h1>/);
  assert.match(nl, /Gefactureerd aan/);
  assert.match(nl, /Land: Nederland/);
  assert.match(nl, /Nederlandse btw/);
  assert.match(nl, /Betaald met kaart of een lokale betaalmethode via Stripe\. Betalingskenmerk pi_docnl\./);
  assert.match(nl, /€ 1,99/);
  assert.doesNotMatch(nl, /Billed to|Paid by|withdrawal/);

  const fr = renderInvoiceHtml(await sale('ke', 'KE', 'pp_00000000-0000-4000-8000-00000000d0c0'), 'fr');
  assert.match(fr, /<html lang="fr">/);
  assert.match(fr, /Pays : Kenya/);
  assert.match(fr, /Pas de TVA néerlandaise : l’acheteur se trouve hors de l’UE\./);
  assert.match(fr, /Payé par mobile money via pawaPay\./, 'a pawaPay order no longer says "via Stripe"');
  assert.match(fr, /1,99 €/);
  assert.match(fr, /droit de rétractation de 14 jours/);

  // English stays English, with the payment method right too.
  assert.match(renderInvoiceHtml(await sale('cg', 'US', 'cg_123'), 'en'), /Paid in cryptocurrency via CoinGate\./);
});

test('payment messages reach the reader in their language, values included', () => {
  assert.equal(localize('You already own "Le Souffle des ancêtres".', 'fr'), 'Vous possédez déjà « Le Souffle des ancêtres ».');
  assert.equal(localize('Choose between 1 and 20 books.', 'nl'), 'Kies tussen 1 en 20 boeken.');
  assert.equal(localize('Payments are temporarily unavailable. You have not been charged; please retry.', 'nl'), 'Betalen is tijdelijk niet mogelijk. Er is niets afgeschreven; probeer het opnieuw.');
});

test('the royalty statement in Dutch and French', () => {
  const statement = {
    month: '2026-12', author: 'Awa Diallo', currency: 'EUR', authorShare: 0.81, final: false,
    lines: [{ bookId: 'atlas-ebook-d0c0d0c0.audio', title: 'Le Souffle (natural audiobook)', units: 2, refunds: 0, grossCents: 998, vatCents: 173, netCents: 825, shareCents: 668 }],
    totals: { units: 2, refunds: 0, grossCents: 998, vatCents: 173, netCents: 825, shareCents: 668 },
  };
  const seller = { name: 'Atlantean Globals Services', lines: ['8031 DJ Zwolle', 'The Netherlands', 'VAT NL004725111B38 · KvK 89423496'] };
  const nl = renderRoyaltyStatement(statement, seller, 'nl');
  assert.match(nl, /Royaltyoverzicht van BooksAtlas/);
  assert.match(nl, /december 2026/);
  assert.match(nl, /Le Souffle \(natuurlijk audioboek\)/);
  assert.match(nl, /Uw aandeel is 81% van de prijs exclusief btw; BooksAtlas houdt 19% commissie\./);
  assert.match(nl, /Nederland<br>Btw NL004725111B38/);
  assert.match(nl, /€ 6,68/);
  const fr = renderRoyaltyStatement(statement, seller, 'fr');
  assert.match(fr, /Votre part est de 81 % du prix hors TVA ; BooksAtlas conserve une commission de 19 %\./);
  assert.match(fr, /Mois en cours/);
  assert.match(fr, /6,68 €/);
});

test('reading and new-book e-mails go out in the language the reader chose on the site', async () => {
  const { cookieLang, rememberLang, langOf } = await import('../reader/service.js');
  const { weeklyEmail, streakEmail } = await import('../reader/digest.js');
  const { newBookEmail } = await import('../follows/service.js');
  assert.equal(cookieLang('theme=dark; ba_lang=fr'), 'fr');
  assert.equal(cookieLang('theme=dark'), null, 'no choice made: nothing is stored');
  await rememberLang('user_mail_fr', 'fr');
  await rememberLang('user_mail_fr', null);
  assert.equal(await langOf('user_mail_fr'), 'fr');
  assert.equal(await langOf('user_never_chose'), 'en');

  const d = { weekly: true, streak: true, email: 'awa@example.com', name: 'Awa' };
  const week = { minutes: 95, daysRead: 1, goalMinutes: 15, goalDays: 1, streak: 3, bestStreak: 8, booksFinished: 2, family: [] };
  const fr = weeklyEmail(d as never, week, 'https://booksatlas.app', 'https://booksatlas.app/api/reader/digest/unsubscribe?token=x', 'fr');
  assert.equal(fr.subject, 'Votre semaine de lecture : 95 minutes, 3 jours d’affilée');
  assert.match(fr.html, /Bonjour Awa,/);
  assert.match(fr.html, /Vous avez lu <strong>95 minutes<\/strong> cette semaine, sur 1 jour\./);
  assert.match(fr.html, /token=x&lang=fr/, 'the unsubscribe page opens in French too');
  assert.match(streakEmail(d as never, 4, 'https://booksatlas.app', 'u?t=1', 'nl').subject, /^Houd uw leesreeks van 4 dagen vast$/);

  const book = { id: 'atlas-ebook-d0c0d0c0', title: 'Le Souffle des ancêtres', author: 'Awa Diallo', synopsis: 'Un récit.', coverImage: '' };
  const nl = newBookEmail(book as never, { user_id: 'u1', author_slug: 'awa-diallo', email: 'reader@example.com' } as never, 'https://booksatlas.app', 'nl');
  assert.equal(nl.subject, 'Nieuw van Awa Diallo: Le Souffle des ancêtres');
  assert.match(nl.html, /Lees een gratis voorproefje/);
  assert.match(nl.html, /Geen e-mails meer over Awa Diallo/);
  assert.match(newBookEmail(book as never, { user_id: 'u1', author_slug: 'awa-diallo', email: 'r@example.com' } as never, 'https://booksatlas.app').subject, /^New from Awa Diallo/);
});
