import type { ReactNode } from 'react';
import { PRIVACY_NOTICE_VERSION } from '../auth/signupConsent';
import { rich, useT } from '../i18n';
import { LegalDocument, OPERATOR, OperatorAddress } from './LegalDocument';

const mailLink = (c: ReactNode) => <a href={`mailto:${OPERATOR.email}`} className="font-semibold text-indigo-700 underline underline-offset-4">{c}</a>;
const strong = (c: ReactNode) => <strong>{c}</strong>;
const em = (c: ReactNode) => <em>{c}</em>;

export function PrivacyNotice() {
  const { t } = useT();
  const sections: { title: string; body: ReactNode }[] = [
    {
      title: t('Who is responsible'),
      body: <>
        <p>{t('BooksAtlas is operated by {name}, registered in the Netherlands, which is the controller of the personal data described here. You can contact us about your data at:', { name: OPERATOR.name })}</p>
        <OperatorAddress />
      </>,
    },
    {
      title: t('What we collect'),
      body: <ul className="list-disc space-y-1.5 pl-5">
        <li>{rich(t('<0>Account:</0> your name, email address and whether it is verified, held by our sign-in provider.'), [strong])}</li>
        <li>{rich(t('<0>Reader profile:</0> when you joined, when you were last active, your reading streak and books read.'), [strong])}</li>
        <li>{rich(t('<0>Sign-up confirmations:</0> that you confirmed you are 16 or older and which version of this notice you read, with the time.'), [strong])}</li>
        <li>{rich(t('<0>Email preferences:</0> only if you opt in to reading updates, the time and source of that consent, plus delivery status of emails we send you.'), [strong])}</li>
        <li>{rich(t('<0>Orders:</0> when you buy an eBook, which books you bought, the amount, VAT, your name, email address and country as Stripe reports them, the invoice and any refund request with its reason. Card details are handled by Stripe and never reach us. If you pay in crypto, CoinGate handles the payment and your wallet; we receive only the order status and amount in euros.'), [strong])}</li>
        <li>{rich(t('<0>Reading:</0> if you are signed in, your place in each book, your highlights, bookmarks and notes, your reader settings, and how long you read (time, words and device type such as “Phone”), so they follow you across devices and you can see your reading statistics. Only you can see them, unless you choose to share one (below); you can delete marks at any time and everything is erased with your account.'), [strong])}</li>
        <li>{rich(t('<0>Reading with others:</0> a highlight or note you choose to share is shown to other signed-in readers of that book with your first name and the initial of your last name; you can stop sharing at any time. “Popular highlights” count how many readers highlighted a passage and are shown only once at least three readers did, without names. In a reading group, the other members see your first name and initial, the members list and what you post; leaving a group removes your posts from it, and when its creator leaves, the group is deleted. If you report a note or post we keep the report (who reported what, and the reason you give) to review it; three reports hide the item until an administrator decides.'), [strong])}</li>
        <li>{rich(t('<0>Author payouts:</0> if you sell books, the bank account (IBAN, account holder, BIC), address, country and optional tax and VAT numbers you enter under Author hub → Payout setup. We use them only to pay your share and for the yearly seller report to the Dutch tax authority required by EU Directive 2021/514 (DAC7), and keep them while you sell and as long as tax law requires afterwards.'), [strong])}</li>
        <li>{rich(t('<0>Reviews:</0> if you review a book, your rating and text are public with your first name and initial; you can edit or delete them at any time.'), [strong])}</li>
        <li>{rich(t('<0>Authors you follow:</0> which authors you follow and your email address, with the time you chose to follow, so we can email you once when they publish a new book. Every email has a one-click unsubscribe link.'), [strong])}</li>
        <li>{rich(t('<0>Study Together:</0> questions, answers, files and links you post are public with your first name and the initial of your last name; you can delete them at any time. What you ask the Study Companion, with the text and picture of that page, goes to an AI provider for the answer; we do not store it and the provider may not train on it. If you join with a friend’s invite, we keep who invited whom, and count your study days and minutes to give you both the free days. After you delete your account, only an unreadable code of your email address stays for 13 months, so that an invite counts once.'), [strong])}</li>
        <li>{rich(t('<0>Book enquiries:</0> if you send the “Start my book” or contact form, your name, email address, what you tell us about your book and the time, so we can reply. We do not use them for anything else and delete them 12 months after you send them.'), [strong])}</li>
        <li>{rich(t('<0>On your device only:</0> your cart, wishlist, reading progress and reader settings are stored in your browser, not on our servers.'), [strong])}</li>
      </ul>,
    },
    {
      title: t('Why we use it'),
      body: <>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>{t('To provide your account, bookshelf and reader (performance of our contract with you).')}</li>
          <li>{rich(t('To send reading-update emails, only with your consent, which you can withdraw at any time from <0>Reading updates</0> or the link in every email.'), [em])}</li>
          <li>{t('To keep the service secure, for example rate limiting and abuse prevention (our legitimate interest). Security logs mask your email address.')}</li>
        </ul>
        <p className="mt-3">{t('You need to provide your name and email address to create an account. Everything else is optional, and you can browse the store without an account.')}</p>
      </>,
    },
    {
      title: t('Who processes it for us'),
      body: <>
        <p>{t('Clerk (sign-in and email verification), Stripe (card payments and refunds), CoinGate UAB, Lithuania (crypto payments, only if you choose them), Supabase (database hosting), Vercel (application hosting), Resend (email delivery: e-mails you opt in to, and forwarding your enquiry to our team), and AI providers (OpenRouter, Google Gemini) for text you choose to submit to AI features. Pages load fonts from Google Fonts and cover images from Unsplash, which receive your IP address. We do not sell your personal data, use advertising trackers or run third-party analytics.')}</p>
        <p className="mt-3">{t("Some of these providers are based in the United States. Transfers outside the European Economic Area rely on the safeguards the GDPR requires, such as the EU–US Data Privacy Framework or the European Commission's standard contractual clauses.")}</p>
      </>,
    },
    {
      title: t('How long we keep it'),
      body: <p>{t('Orders and invoices are kept for 7 years, as Dutch tax law requires; if you delete your account they no longer show your name or email address. We keep your account data until you delete your account. Deleting your account immediately erases your reader profile, email preferences, email delivery records and your sign-in account. Data held only in your browser stays until you clear it.')}</p>,
    },
    {
      title: t('Your rights'),
      body: <>
        <p>{rich(t('You can access, export, correct or delete your data, object to or restrict its use, and withdraw consent at any time. When signed in, open <0>Privacy & data</0> at the top of the store to download everything we hold about you or to delete your account. For any other request, email <1>{email}</1>. We answer within one month.', { email: OPERATOR.email }), [em, mailLink])}</p>
        <p className="mt-3">{rich(t('If you are unhappy with how we handle your data, you can complain to the Dutch data protection authority, the <0>Autoriteit Persoonsgegevens</0>, or to the authority where you live.'), [
          (c) => <a href="https://autoriteitpersoonsgegevens.nl" target="_blank" rel="noreferrer" className="font-semibold text-indigo-700 underline underline-offset-4">{c}</a>,
        ])}</p>
      </>,
    },
    {
      title: t('Age'),
      body: <p>{t('BooksAtlas accounts are for people aged 16 or older.')}</p>,
    },
    {
      title: t('Changes to this notice'),
      body: <p>{t('When this notice changes, we update the version date above. Earlier versions are available on request.')}</p>,
    },
  ];
  return <LegalDocument title={t('Privacy Notice')} version={PRIVACY_NOTICE_VERSION} sections={sections} />;
}
