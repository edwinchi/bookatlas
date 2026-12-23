import React, { useState } from 'react';
import * as Accordion from '@radix-ui/react-accordion';
import { ChevronDown, Mail } from 'lucide-react';
import { Link } from 'wouter';
import { useT } from '../i18n';
import { LanguagePicker } from '../i18n/LanguagePicker';
import { OPERATOR } from './LegalDocument';
import { SocialLinks } from './SocialLinks';

export interface FooterLink { label: string; onSelect?: () => void; href?: string; accent?: React.ReactNode }
export interface FooterSection { title: string; links: FooterLink[]; note?: string }

const row = 'flex min-h-14 w-full items-center justify-between px-5 text-left text-sm font-semibold text-slate-200 hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-400';

/**
 * The footer on phones (owner request 2026-12-23, laid out like a large publisher's site): one fold-out row per
 * section, the language, an e-mail sign-up for new books, then the logo, legal links and the copyright line.
 * Tablets and computers keep the four-column footer.
 */
export function MobileFooter({ sections, signedIn, newBookEmails, onEmailPreferences }: {
  sections: FooterSection[];
  signedIn: boolean;
  /** Switches on new-book e-mails for the signed-in reader; resolves when saved. */
  newBookEmails: () => Promise<void>;
  onEmailPreferences: () => void;
}) {
  const { t } = useT();
  const [state, setState] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
  const base = import.meta.env.BASE_URL;
  const turnOn = async () => {
    setState('saving');
    try { await newBookEmails(); setState('done'); } catch { setState('error'); }
  };
  return (
    <div className="sm:hidden" data-testid="mobile-footer">
      <Accordion.Root type="single" collapsible className="divide-y divide-slate-800 border-y border-slate-800">
        {sections.map((s) => (
          <Accordion.Item key={s.title} value={s.title}>
            <Accordion.Header>
              <Accordion.Trigger className={`${row} group`}>
                {s.title}
                <ChevronDown className="h-5 w-5 text-slate-400 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Content className="px-5 pb-4">
              {s.note && <p className="mb-2 text-[13px] leading-relaxed text-slate-400">{s.note}</p>}
              <ul className="space-y-1">
                {s.links.map((l) => (
                  <li key={l.label}>
                    {l.href
                      ? <a href={l.href} className="flex min-h-11 items-center gap-2 text-sm text-slate-300 hover:text-white">{l.accent}{l.label}</a>
                      : <button type="button" onClick={l.onSelect} className="flex min-h-11 w-full items-center gap-2 text-left text-sm text-slate-300 hover:text-white">{l.accent}{l.label}</button>}
                  </li>
                ))}
              </ul>
            </Accordion.Content>
          </Accordion.Item>
        ))}
        <a href={`mailto:${OPERATOR.email}`} className={row}>{t('Contact us')}</a>
        <div><LanguagePicker variant="footer" /></div>
      </Accordion.Root>

      <div className="px-8 pt-8 text-[15px] leading-relaxed text-slate-300">
        <p>{t('Get an e-mail when new books come out on BooksAtlas. Unsubscribe at any time.')}</p>
        {signedIn
          ? state === 'done'
            ? <p role="status" className="mt-4 rounded-lg bg-emerald-950/60 px-4 py-3 text-sm text-emerald-200 ring-1 ring-emerald-800">{t('Done. You will get an e-mail when a new book comes out.')}</p>
            : <button type="button" onClick={() => void turnOn()} disabled={state === 'saving'}
              className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">
              <Mail className="h-4 w-4" aria-hidden />{t('E-mail me about new books')}
            </button>
          : <Link href="/sign-up" className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 font-semibold text-white hover:bg-indigo-500">
            <Mail className="h-4 w-4" aria-hidden />{t('Create a free account to sign up')}
          </Link>}
        {state === 'error' && <p role="alert" className="mt-2 text-sm text-rose-300">{t('That did not save. Please retry.')}</p>}
      </div>

      <SocialLinks className="mt-8 px-6" />

      <div className="mt-10 flex justify-center">
        <img src={`${base}logo-96.webp`} srcSet={`${base}logo-96.webp 1x, ${base}logo-192.webp 2x`} alt="BooksAtlas" width={344} height={96} loading="lazy" className="h-10 w-auto drop-shadow-[0_0_10px_rgba(250,204,21,0.45)]" />
      </div>
      <nav aria-label={t('Legal')} className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-1 px-4 text-[13px] font-medium text-slate-300">
        <a href={`${base}privacy`} className="inline-flex min-h-11 items-center hover:text-white">{t('Privacy Notice')}</a>
        <a href={`${base}legal`} className="inline-flex min-h-11 items-center hover:text-white">{t('Legal Notice')}</a>
        <a href={`${base}refunds`} className="inline-flex min-h-11 items-center hover:text-white">{t('Refund Policy')}</a>
        <button type="button" onClick={onEmailPreferences} className="inline-flex min-h-11 items-center hover:text-white">{t('Email preferences')}</button>
      </nav>
      <p className="mt-2 px-6 text-center text-[11px] leading-relaxed text-slate-500">{t('© 2026 Atlantean Globals Services (Netherlands), KvK 89423496. All rights reserved. BooksAtlas™ eBook Store & Reader.')}</p>
    </div>
  );
}
