import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { rich, useT } from '../i18n';
import { LegalDocument, OPERATOR, OperatorAddress } from './LegalDocument';

export const LEGAL_NOTICE_VERSION = '2026-11-08';

const linkClass = 'font-semibold text-indigo-700 underline underline-offset-4';

export function LegalNotice() {
  const { t } = useT();
  const sections: { title: string; body: ReactNode }[] = [
    {
      title: t('Who operates BooksAtlas'),
      body: <>
        <p>{t('BooksAtlas, its eBook store and in-browser reader are operated by:')}</p>
        <OperatorAddress />
      </>,
    },
    {
      title: t('Using the store'),
      body: <ul className="list-disc space-y-1.5 pl-5">
        <li>{t('You may browse the store and read samples without an account. Accounts are for people aged 16 or older.')}</li>
        <li>{t("Keep your sign-in details to yourself. Don't misuse the service, for example by automated scraping, attempts to bypass rate limits or security controls, or interfering with other readers.")}</li>
        <li>{t('We may suspend accounts used in breach of these terms or the law.')}</li>
      </ul>,
    },
    {
      title: t('Books and content'),
      body: <p>{t("Book texts, covers, audio samples and the BooksAtlas name and design are protected by copyright and other intellectual property rights of {name}, its authors or licensors. Purchases and samples are for your personal, non-commercial reading. You may not copy, redistribute or resell them unless the law allows it. If you believe a book on BooksAtlas uses your work without permission, use “Report a copyright problem” on the book's page; we review every report, may take a book down while we check, and tell you what we decide.", { name: OPERATOR.name })}</p>,
    },
    {
      title: t('AI features'),
      body: <p>{rich(t('Summaries, recommendations and other text produced by the AI reading companion are generated automatically. They can be incomplete or wrong and are no substitute for the book itself or for professional advice. Only submit text you are entitled to share. See the <0>Privacy Notice</0> for how that text is processed.'), [
        (c) => <Link href="/privacy" className={linkClass}>{c}</Link>,
      ])}</p>,
    },
    {
      title: t('Accuracy and liability'),
      body: <p>{t('We take care to keep book details, prices and availability correct, but errors can occur and we may correct them. Links to other websites are provided for convenience; we are not responsible for their content. Nothing in these terms limits your rights as a consumer under mandatory law, or our liability where the law does not allow it to be limited.')}</p>,
    },
    {
      title: t('Questions and complaints'),
      body: <p>{rich(t("Email <0>{email}</0>. We aim to answer within 14 days. If we can't resolve a complaint together, you may take it to the competent Dutch court or, as a consumer, to the court where you live.", { email: OPERATOR.email }), [
        (c) => <a href={`mailto:${OPERATOR.email}`} className={linkClass}>{c}</a>,
      ])}</p>,
    },
    {
      title: t('Applicable law'),
      body: <p>{t('These terms are governed by Dutch law. If you are a consumer living elsewhere in the EU, you also keep the protection of the mandatory consumer law of your country.')}</p>,
    },
  ];
  return <LegalDocument title={t('Legal Notice')} version={LEGAL_NOTICE_VERSION} sections={sections} />;
}
