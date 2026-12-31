import React from 'react';
import { AppModal } from './ui/app-modal';
import { Link } from 'wouter';
import { X } from 'lucide-react';
import { PLUS_DAYS, PLUS_PRICE } from './plus/plus';
import { useT } from '../i18n';

interface AIAccessGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  featureTitle: string;
  featureDescription: string;
}

// Shown instead of a members' reading tool when the reader has no BooksAtlas Plus Unlimited membership.
export const AIAccessGateModal: React.FC<AIAccessGateModalProps> = ({
  isOpen,
  onClose,
  featureTitle,
  featureDescription,
}) => {
  const { t, formatPrice } = useT();
  if (!isOpen) return null;

  return (
    <AppModal onClose={onClose} label={t('Membership information')} overlayClassName="z-[60] grid place-items-center bg-slate-950/80 p-4 backdrop-blur-xs">
      <section aria-labelledby="access-gate-title" className="relative w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-slate-950 shadow-2xl">
        <button
          onClick={onClose}
          aria-label={t('Close membership information')}
          className="absolute right-3 top-3 grid min-h-11 min-w-11 place-items-center rounded-full text-slate-600 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
        <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">{t('BooksAtlas Plus membership required')}</p>
        <h2 id="access-gate-title" className="pr-8 text-2xl font-bold">{featureTitle}</h2>
        <p className="text-sm leading-relaxed text-slate-700">{featureDescription}</p>
        <p className="rounded-xl bg-indigo-50 p-4 text-sm leading-relaxed text-indigo-950">
          {t('Plus Unlimited is {price} every {days} days. It opens the reading tools, every book marked Plus with its audiobook, and Inner Atlas. Cancel online at any time.', { price: formatPrice(PLUS_PRICE), days: PLUS_DAYS })}
        </p>
        <Link href="/plus" onClick={onClose} data-testid="gate-plus" className="grid min-h-12 w-full place-items-center rounded-xl bg-indigo-700 px-4 font-bold text-white hover:bg-indigo-600">{t('See Plus Unlimited')}</Link>
        <button type="button" onClick={onClose} className="min-h-11 w-full rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{t('Back to browsing')}</button>
      </section>
    </AppModal>
  );
};
