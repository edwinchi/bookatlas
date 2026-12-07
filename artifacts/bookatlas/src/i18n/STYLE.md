# Translating BooksAtlas: Dutch and French style guide

Research of 2026-11-29 on how book stores, audiobook services and self-publishing platforms in the Netherlands, Belgium and France word their pages. Written in our own words; never copy another site's text, and never name other sites on BooksAtlas. The term list is in glossary.json (English, Dutch, French, note).

Owner decisions: Dutch uses formal "u", French "vous". Admin screens stay English unless the admin picks another language. The language choice stays hidden until every area is translated and tested.

## Dutch (formal u)

- Tone: formal 'u' / 'uw' everywhere, for readers and authors alike, with 'wij'/'ons' for BooksAtlas. Never mix in 'je/jij/jouw' in any flow: UI, emails, Stripe receipts, error messages, push texts and AI tool replies (set the AI system prompt to formal u for Dutch users). Most of the sector uses 'je', so 'u' is a deliberate trust signal.
- Pronoun-free controls: every button, menu item, tab and form label is a bare infinitive ('Afrekenen', 'Inloggen', 'Opslaan') or a noun phrase ('Mijn account', 'Winkelwagen'). u/uw appears only in full sentences: help, empty states, confirmations, emails and legal pages.
- Buttons with an object put the infinitive last: 'In winkelwagen', 'Aan verlanglijst toevoegen', 'Fragment lezen', 'Verder winkelen'. No imperatives in controls ('Voeg toe', 'Lees', 'Vraag het boek').
- Grammar: lowercase 'u'/'uw' mid-sentence (no reverential capital U). Use 'u heeft / heeft u' and 'u kunt' consistently. 'u hebt' and 'u kan' are also correct but are not used. Reflexive: imperative 'Meld u aan'; in statements prefer 'zich' ('u kunt zich afmelden').
- In sentences: 'Wilt u …?', 'U kunt …', 'Controleer uw e-mailadres.' Avoid 'gelieve' and 'Beste klant'. Email salutation: 'Beste [voornaam]'. Use 'Geachte heer/mevrouw' only for legal mail.
- Checkbox consents are in the first person ('Ik ga akkoord…', 'Ik wil direct toegang…') and are never pre-ticked.
- Capitalisation: sentence case for every label and heading ('Nieuw verschenen'). Product names keep their capitals (BooksAtlas Plus). No ALL CAPS.
- Spelling: 'e-book' / 'e-books' (menu included), 'luisterboek', 'e-mailadres'. Hyphen after a proper name or abbreviation: 'AI-stem', 'AI-hulpmiddelen', 'BooksAtlas Plus-abonnement'. Compounds are one word (auteurspagina, leesvoortgang, dyslexielettertype, uitbetalingsgegevens); split compounds are the typical machine-translation error, so check every string for them.
- Plurals: royalty's, cd's, baby's (apostrophe after a single vowel or y), but cookies, apps, e-books and quizzen take none. 'cookie's' is wrong.
- Use NL forms, not Flemish: winkelwagen, verlanglijst, klantenservice, accepteren, inloggen. Never use 'aanmelden' for signing in.
- Prices: '€ 9,99' with a non-breaking space, decimal comma and thousands dot ('€ 1.299,00'). In cart and checkout write '€ 10,00', not '€ 10,-'. Show 'incl. btw' next to prices and totals. Always format with Intl.NumberFormat('nl-NL', {style:'currency', currency:'EUR'}), never by joining strings.
- Dates: '29 november 2026' (lowercase month and day names), short form 29-11-2026. Use Intl.DateTimeFormat('nl-NL', {dateStyle:'long'}). Times: 14:30 or 14.30 uur. Weeks start on Monday.
- Numbers: decimal comma ('4,5 van 5 sterren'), speed '1,5×', percent with no space ('81%', '45% gelezen'), duration '5 uur 32 min' ('5 u 32 min' only where space is tight).
- Quotes: ‘ ’ or “ ”, never straight quotes. No space before punctuation.
- Length: Dutch runs 20-35% longer than English. Set lang='nl' and CSS hyphens:auto, test at 360 px, and pick shorter words on narrow buttons ('Leeshulp').
- AI transparency: label AI plainly ('AI-stem', 'AI-samenvatting', 'Gegenereerd met AI'). Never write 'ingesproken door' for a synthetic voice.
- Author-supplied titles and descriptions are shown exactly as entered, never translated or re-capitalised.
- Do not copy competitors' slogans or branded strings. Generic UI terms are fine.
- Terms marked as proposals (focusmodus, leerscore, vet woordbegin, lanceerlijst, snelle instellingen, flashcards) need a native reviewer before launch.

## French (vous)

- Tone: 'vous' throughout, with 'votre/vos' in help text. Navigation labels stay in the first person ('Mon compte', 'Ma bibliothèque', 'Mes commandes'), which is the established pattern.
- Buttons, menu items and form actions use the infinitive: 'Ajouter au panier', 'Se connecter', 'Essayer gratuitement', 'Publier'. Headlines and help steps use the vous imperative ('Découvrez…', 'Touchez le centre de l'écran'). Keep first-person buttons ('Je publie…') out of the core UI; first person is fine only for consent checkboxes ('Je souhaite…'), which are unticked.
- Capitalisation: sentence case for menus and headings. Accented capitals must render (É, À, Ç: 'Écouter', 'À propos'). No ALL CAPS; if CSS uppercase is used, accents must still show.
- Spaces: narrow non-breaking space (U+202F) before ; ? ! and a non-breaking space (U+00A0) before : and inside « ». Automate this in the formatting step, but skip URLs, times, ratios and code. Check that the web font renders U+202F and fall back to U+00A0 if it does not.
- Quotes: « » with inner “ ”, never straight quotes.
- Prices: '9,99 €' with a decimal comma and a non-breaking space before €, thousands with a narrow space ('1 299,00 €'), '12,00 €/mois'. Always use Intl.NumberFormat('fr-FR', {style:'currency', currency:'EUR'}). Consumer prices are TTC; HT appears only in author calculations.
- Percent: '81 %' and '45 % lu', with a non-breaking space.
- Dates: '29 novembre 2026' or 29/11/2026, lowercase day and month names. Times: '14 h 30' in text, 14:30 in the UI. Use Intl.DateTimeFormat('fr-FR').
- Durations and numbers: '7 h 32 min', '30 s', '4,5 sur 5', '1,5×'.
- Spelling: 'eBook' in the UI, 'livre numérique' in legal text, 'livre audio' / 'livres audio', 'adresse e-mail', 'liste d'envies'. Serve one French for France and Belgium; keep Québec forms (courriel, liste de souhaits) for a possible fr-CA.
- Choose one inclusive-writing policy: 'auteur / autrice' or neutral wording, never 'auteur·rice' in the UI.
- Word traps: 'Importer' for upload ('Télécharger' means download); 'Résilier' for a subscription; 'Suivi(e)' for the follow state (not 'Abonné', which clashes with Plus); 'annotation', not 'note', for reader notes; 'revenus' and 'versement' for author earnings and payouts, 'paiement' for buyers.
- Length: French runs 15-30% longer than English. Test buttons at phone width, and use a heart icon with an aria-label for 'Ajouter à ma liste d'envies'.
- AI transparency: 'Généré par IA', 'Voix de synthèse (IA)'. Never present synthetic narration as human.
- Author-supplied titles are shown as entered. Do not reuse competitors' marketing lines ('Profiter de l'offre').
- A native French reviewer checks every string before French goes live.

## Language versions of the site

- URLs: language prefixes /nl/… and /fr/…, with English at the root (or /en/, chosen once and kept). Translate the page slugs only if redirects are kept, or keep English slugs to keep it simple. One URL per language per page.
- hreflang: each page links all its language versions (en, nl, fr) plus x-default (English) in the <head> and in the sitemaps. Self-referencing canonical per language. Use 'nl', not 'nl-NL', so Flanders is covered too.
- Sitemaps per language, plus translated <title>, meta description and Open Graph tags. <html lang> is set per page (enables CSS hyphens:auto).
- Detection: on the first visit, read Accept-Language and show a dismissible suggestion ('Deze pagina is ook beschikbaar in het Nederlands'). No forced redirect, and never redirect crawlers. An explicit choice always wins.
- Remember the choice in a strictly necessary cookie (no consent needed) and, for signed-in users, on the account. The account setting drives e-mails, invoices, Stripe Checkout locale and AI tool replies (database change: a language field on the user).
- Picker: in the header and footer, language names in their own language ('English', 'Nederlands', 'Français'), no flags. It keeps the user on the same page in the other language.
- Release gate: show 'Nederlands' and 'Français' in the picker only when that language is fully translated, reviewed and tested (per your decision). Behind a feature flag until then; Dutch first, then French.
- Admin screens: English by default, with a per-user option to switch (per your decision).
- Authors' book titles and descriptions stay in the author's language and are labelled with the book's language ('Taal: Engels'). Offer a store filter by book language.
- Formatting: all prices, dates, percentages and durations go through Intl per locale. Charge in EUR everywhere; VAT follows the buyer's country (OSS).
- Process: string keys in per-language files, a CI check that fails when any nl or fr key is missing, screenshot sheets of every screen at 360 px and desktop in all three languages for native reviewers, and accessibility tests per language.

## Legal pages in Dutch

- Pages and titles: 'Algemene voorwaarden', 'Gebruiksvoorwaarden', 'Privacyverklaring', 'Cookieverklaring', 'Herroeping en terugbetaling' (not 'Retourbeleid'), 'Bedrijfsgegevens' (not 'Colofon'), 'Voorwaarden voor auteurs'. Formal u with 'wij' for BooksAtlas. Defined terms are capitalised on first use ('de Dienst', 'de Overeenkomst', 'het Account'). Structure: 'Artikel 1 – Definities' and so on.
- Bedrijfsgegevens (BW 3:15d, 6:230m; Handelsregisterbesluit art. 50): name and legal form exactly as in the KvK register (do not assume a BV), visiting address in Zwolle, e-mailadres, phone and when you can be reached, KvK-nummer, btw-identificatienummer (not a BSN-based number), complaints procedure, and the geschilleninstantie if affiliated. No ODR link: the platform closed on 20 July 2025.
- Algemene voorwaarden: offered before the contract in a form the customer can save or download (6:234, 6:227b), linked in checkout and in the order email. Check every clause against the black and grey lists (6:236/6:237). No exclusion of liability for intent or gross negligence, any cap moderate, and no forum clause that takes consumers away from their own court.
- Store terms in order: identity, definitions, applicability, offer and prices, the contract, herroepingsrecht (purchase versus subscription), BooksAtlas Plus (duration, stilzwijgende verlenging, opzeggen online at any time, price changes with the right to cancel), payment, usage licence (personal, non-exclusive, non-transferable; devices; what happens on account or store closure), AI tools (may contain errors, not professional advice), intellectual property, liability, klachten en geschillen, toepasselijk recht. Annex: modelformulier voor herroeping.
- E-books and audiobooks: the herroepingsrecht lapses only if the customer is told before purchase, gives consent and acknowledgement by ticking an unticked box, gets confirmation on a duurzame gegevensdrager no later than when access starts, and starts the download or stream. If a step is missing, the right remains and the customer owes nothing for content used (6:230s lid 4).
- BooksAtlas Plus is a service: the 14-day herroepingsrecht stays. After an express request to start right away, the customer owes a proportional amount. Record that request with the same consent and confirmation steps.
- Herroepingsfunctie (6:230oa BW, since 19 June 2026), required for Plus and for any purchase without a valid waiver. Two steps, working text 'Overeenkomst hier herroepen' then 'Herroeping bevestigen' (verify against the statutory wording). Available for the whole period, asks only for name, order and e-mail, no forced login, and an immediate confirmation with date and time.
- Order button: 'Bestellen en betalen' or 'Bestelling met betalingsverplichting' (6:230v lid 3). Show a summary in which errors can be corrected, with the total in EUR incl. btw (6:227b).
- Legal guarantee for digital content: BW 7:50aa and following (Title 7.1A), covering how to report a defect and the remedies.
- Reviews: say whether and how you check that reviewers bought the book (6:193g). Disclose personalised prices. The 30-day lowest reference price for discounts is good practice (probably not binding for digital content).
- Privacyverklaring (AVG): verwerkingsverantwoordelijke and contact; purposes with the rechtsgrond for each; bewaartermijnen; verwerkers (Stripe, hosting, e-mail, AI model and voice providers); transfers outside the EEA and the safeguard used; the rights in article order 15-22; withdrawing consent; complaints to the AP (BE: GBA); whether the learning score involves profiling; age 16 (BE 13) and parent accounts for children's pages.
- Cookies (Tw 11.7a): consent before non-essential cookies on the first visit, not only at sign-up. 'Alles weigeren' at the same level as 'Alles accepteren', no pre-ticked boxes, no cookie wall, a permanent link to change the choice, and stored proof of consent with the banner version.
- Voorwaarden voor auteurs (Aw 25b-25h): a niet-exclusieve licentie with each use listed separately (sale, Plus, samples, AI narration, AI processing in the reader, vertaling naast de tekst, marketing); the base for the 81% share stated precisely; inkomstenoverzichten; payout threshold and timing; takedown deadline and access for past buyers; garantie en vrijwaring; content policy; termination; changes announced in advance.
- DSA: a contactpunt (arts. 11-12), moderation rules in the terms (art. 14), a meldings- en actiemechanisme with an ontvangstbevestiging (art. 16), a motivering to the affected author (art. 17), and reporting of serious crimes (art. 18).
- Governing law is Dutch, but state that consumers keep the mandatory protection of their own country (Rome I art. 6) and can sue there (Brussels Ia arts. 17-18). Each language version has equal force.
- Belgian consumers: Boek VI WER has the same withdrawal regime. Belgian transposition of the withdrawal function may come later (one source says 14 Aug 2026; verify). Name the Consumentenombudsdienst (verify).
- No Thuiswinkel, WebwinkelKeur or Webshop Keurmerk logos, model terms or 'Geschillencommissie Thuiswinkel' without membership.
- Put a version date ('Versie van [datum]') on every page, keep an archive of earlier versions, and e-mail users and authors before material changes.
- AI: label AI narration, summaries and translations in the UI and terms, and name the AI providers in the privacy statement (AI Act art. 50 from 2 Aug 2026).
- VAT: the buyer's country rate via OSS (NL 9% for e-books and audiobooks; verify the 2027 status). Note: the Dutch fixed book price law does not cover e-books.
- A professional legal translator and lawyer review the terms, privacy statement, withdrawal page and consent strings before publishing.

## Legal pages in French

- Pages and titles: 'Mentions légales', 'Conditions générales de vente', 'Conditions générales d'utilisation' (never bare CGV/CGU), 'Politique de confidentialité', 'Politique relative aux cookies et autres traceurs', 'Droit de rétractation', 'Conditions de publication et de distribution' (authors, never 'contrat d'édition'). Structure: 'Article 1 – Objet', then Définitions, Compte, Offre et prix, Commande, Paiement, Accès au contenu, Droit de rétractation, Garanties légales, Propriété intellectuelle, Responsabilité, Données personnelles, Droit applicable, Litiges – Médiation.
- Mentions légales: dénomination and legal form as registered in NL, capital only if it applies, siège social, e-mail and phone, 'inscrite au registre du commerce néerlandais (KvK) sous le n° …', numéro de TVA intracommunautaire, a named directeur de la publication, and the hébergeur's name, address and phone.
- Toubon law and L221-5: all consumer-facing contract text, pre-contract information, checkout, e-mails and invoices for France must be in complete French, never a summary. Fines are EUR 750 for a natural person and up to EUR 3,750 for a legal person per breach. The French version is never subordinate to the English.
- CGV with 'vous': order steps with a summary and correction, a final button 'Commande avec obligation de paiement' or 'Payer 9,99 €' (L221-14), acknowledgement on a support durable, and the contract languages offered.
- Droit de rétractation (L221-18). Digital content exception (L221-28 13°): accord préalable exprès plus renoncement exprès, confirmed on a support durable. Without these the right remains. Include the formulaire type de rétractation.
- BooksAtlas Plus: rétractation within 14 days, with a proportional amount owed after an express request to start early. Résiliation en ligne in three clicks (L215-1-1). State renouvellement automatique and trial-to-paid conversion before purchase.
- Fonction de rétractation (ordonnance 2026-2, since 19 June 2026): two steps, working text 'Se rétracter du contrat ici' then 'Confirmer la rétractation' (sources also cite 'Renoncer au contrat ici'; verify). Asks for name, order and e-mail, with an immediate confirmation including date and time.
- Garantie légale de conformité des contenus numériques: L224-25-12 and following, not L217-4 or Code civil 1641.
- Médiation: name a médiateur de la consommation customers can actually use (name, website, conditions). Verify whether a CECMC-listed mediator is needed for a seller based in NL. No ODR link.
- Prix unique du livre numérique (loi 2011-590): the author as publisher sets the public price for buyers in France, so no reseller discounts or BooksAtlas coupons on those eBooks. Purchase and subscription are separate offers; check Plus against the Médiateur du livre's 2015 opinion. Audiobooks are probably outside the law.
- Avis: 'Achat vérifié' where true, plus an explanation of how reviews are checked (L111-7-2).
- Politique de confidentialité (RGPD and loi Informatique et Libertés): responsable du traitement, base légale per purpose, durées de conservation, sous-traitants (Stripe, hosting, e-mail, AI providers), transfers, the rights including directives relatives au sort des données après le décès, complaints to the CNIL (the AP is lead authority; BE: APD), and age 15 with parent accounts.
- Cookies (CNIL): 'Tout refuser' as easy as 'Tout accepter', a short first layer and a detailed second layer, purposes and who places each tracker, withdrawal as easy as consent, a new request when purposes change, proof of consent, re-asking after about 6 months (verify), and a cookie lifetime of at most 13 months. Avoid cookie walls.
- Conditions de publication et de distribution (CPI L131-3): each right listed with its scope, purpose, territory and duration, under a licence non exclusive (no 'cession'). Separate clauses for adaptation audio (voix de synthèse), traduction and traitement par IA; rémunération (revenus) and reddition des comptes.
- DSA in French: a mécanisme de notification et d'action for contenus illicites and atteintes au droit d'auteur, with an accusé de réception, an exposé des motifs, a point de contact and moderation rules.
- Droit applicable: Dutch law, plus the consumer keeps the mandatory protections of their country of residence and can sue there (Rome I art. 6, Brussels Ia).
- Belgium (French-speaking): Livre VI CDE has the same regime. Name the Service de Médiation pour le Consommateur (verify). FWB decree of 19-10-2017: for books sold in Wallonia or Brussels, the author sets the price and retailer discounts are capped (generally 5%; verify scope). APD complaints, age 13.
- VAT: TTC for consumers; FR 5,5 % for livres numériques and livres audio, BE 6 % for e-books (verify audiobooks).
- Put 'Version en vigueur au [date]' on each page, keep an archive, and notify users and authors before material changes.
- A qualified legal translator reviews all French legal pages and consent strings before publishing.
