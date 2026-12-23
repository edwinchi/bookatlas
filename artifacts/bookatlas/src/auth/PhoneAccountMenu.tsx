import React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Link } from 'wouter';
import { BookOpen, Crown, HelpCircle, LayoutDashboard, LogIn, LogOut, UserPlus, UserRound } from 'lucide-react';
import { useAccount } from './AuthContext';
import { ReadingUpdatePreferences } from '../components/ReadingUpdatePreferences';
import { AccountInvoices } from '../components/AccountInvoices';
import { AccountPrivacy } from '../components/AccountPrivacy';
import { enquiryHref } from '../components/StartBookDialog';
import { useT } from '../i18n';

const rowLink = 'flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-600';

/**
 * The account menu on phones (owner request 2026-12-23): one icon beside the basket instead of a strip above the
 * header. Signed out: Create account, Sign in and Help. Signed in: the address, My Bookshelf, Admin, reading
 * updates, orders and invoices, privacy and data, and Sign out, all in one place.
 */
export function PhoneAccountMenu({ authUnavailable = false }: { authUnavailable?: boolean }) {
  const { account, signOut } = useAccount();
  const { t } = useT();
  const initial = (account?.name?.trim() || account?.email || '?').charAt(0).toUpperCase();
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger
        className="grid min-h-12 min-w-12 place-items-center rounded-full text-slate-700 hover:bg-slate-100 data-[state=open]:bg-slate-100 sm:hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        aria-label={account ? t('Account') : t('Sign in or create an account')}
        data-testid="header-account">
        {account
          ? <span aria-hidden className="relative grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white shadow-sm">
            {initial}
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
          </span>
          : <UserRound className="h-6 w-6" aria-hidden />}
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="end" sideOffset={6} collisionPadding={8}
          className="z-50 max-h-[var(--radix-popover-content-available-height)] w-[min(18rem,calc(100vw-1rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-xl">
          {account
            ? <>
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-sm font-bold text-white">{initial}</span>
                <span className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('Signed in')}</span>
                  <span className="block truncate text-sm font-semibold text-slate-900" title={account.email}>{account.email}</span>
                </span>
                {account.role === 'admin' && <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 ring-1 ring-amber-200"><Crown className="h-3 w-3" aria-hidden />{t('Admin')}</span>}
              </div>
              <nav aria-label={t('Account')} className="mt-2 grid gap-0.5 [&_button]:!h-11 [&_button]:!w-full [&_button]:!justify-start [&_button]:!px-2 [&_button]:!text-sm [&_button]:!rounded-lg [&_button_svg]:!h-4 [&_button_svg]:!w-4 [&_button>svg:first-child]:text-indigo-600 [&_button>svg:last-child]:ms-auto [&_button]:!font-semibold [&_button]:!text-slate-800">
                <PopoverPrimitive.Close asChild>
                  <Link href="/user-portal" className={rowLink}><BookOpen className="h-4 w-4 text-indigo-600" aria-hidden />{t('My Bookshelf')}</Link>
                </PopoverPrimitive.Close>
                {account.role === 'admin' && <PopoverPrimitive.Close asChild>
                  <Link href="/admin" className={rowLink}><LayoutDashboard className="h-4 w-4 text-indigo-600" aria-hidden />{t('Admin')}</Link>
                </PopoverPrimitive.Close>}
                <ReadingUpdatePreferences />
                <AccountInvoices />
                <AccountPrivacy />
              </nav>
              <div className="my-2 h-px bg-slate-200" />
              <a href={enquiryHref('help')} className={rowLink}><HelpCircle className="h-4 w-4 text-slate-500" aria-hidden />{t('Help')}</a>
              <button type="button" onClick={signOut} className={`${rowLink} w-full text-rose-700 hover:bg-rose-50`}><LogOut className="h-4 w-4" aria-hidden />{t('Sign out')}</button>
            </>
            : <>
              {!authUnavailable && <div className="space-y-2.5">
                <PopoverPrimitive.Close asChild>
                  <Link href="/sign-up" className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-indigo-600 px-4 font-semibold text-white hover:bg-indigo-500"><UserPlus className="h-4 w-4" aria-hidden />{t('Create account')}</Link>
                </PopoverPrimitive.Close>
                <PopoverPrimitive.Close asChild>
                  <Link href="/sign-in" className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-slate-100 px-4 font-semibold text-slate-900 hover:bg-slate-200"><LogIn className="h-4 w-4" aria-hidden />{t('Sign in')}</Link>
                </PopoverPrimitive.Close>
              </div>}
              {authUnavailable && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">{t('Sign-in is temporarily unavailable. You can keep browsing the bookstore as a guest.')}</p>}
              <div className="my-3 h-px bg-slate-200" />
              <PopoverPrimitive.Close asChild>
                <a href={enquiryHref('help')} className={rowLink}><HelpCircle className="h-5 w-5 text-slate-500" aria-hidden />{t('Help')}</a>
              </PopoverPrimitive.Close>
            </>}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
