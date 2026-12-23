import React from 'react';
import { FaFacebook, FaInstagram, FaLinkedin, FaTiktok, FaWhatsapp, FaXTwitter, FaYoutube } from 'react-icons/fa6';
import { useT } from '../i18n';

/**
 * BooksAtlas's own social media profiles, shown as round icons in the footer (owner request 2026-12-23). Fill in
 * the real profile address for each account that exists; an empty href is left out, and the row stays hidden while
 * none are set (never link to a guessed or someone else's profile).
 */
export const SOCIAL_LINKS: { network: keyof typeof ICONS; label: string; href: string }[] = ([
  { network: 'facebook', label: 'Facebook', href: '' },
  { network: 'instagram', label: 'Instagram', href: '' },
  { network: 'tiktok', label: 'TikTok', href: '' },
  { network: 'youtube', label: 'YouTube', href: '' },
  { network: 'x', label: 'X', href: '' },
  { network: 'linkedin', label: 'LinkedIn', href: '' },
  { network: 'whatsapp', label: 'WhatsApp', href: '' },
] as const).filter((l) => !!l.href).map((l) => ({ ...l }));

const ICONS = { facebook: FaFacebook, instagram: FaInstagram, tiktok: FaTiktok, youtube: FaYoutube, x: FaXTwitter, linkedin: FaLinkedin, whatsapp: FaWhatsapp };

/** A centred row of round icons on the dark footer; nothing at all while no profile is set. */
export function SocialLinks({ className = '' }: { className?: string }) {
  const { t } = useT();
  if (!SOCIAL_LINKS.length) return null;
  return (
    <nav aria-label={t('Follow BooksAtlas')} className={className}>
      <ul className="flex flex-wrap justify-center gap-3">
        {SOCIAL_LINKS.map((l) => {
          const Icon = ICONS[l.network];
          return (
            <li key={l.network}>
              <a href={l.href} target="_blank" rel="noopener noreferrer" aria-label={l.label} title={l.label}
                className="grid h-11 w-11 place-items-center rounded-full bg-slate-800 text-slate-200 ring-1 ring-slate-700 transition hover:bg-indigo-600 hover:text-white hover:ring-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">
                <Icon className="h-5 w-5" aria-hidden />
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
