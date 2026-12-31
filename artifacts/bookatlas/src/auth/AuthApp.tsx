import { lazyPage } from '../utils/lazyPage';
import { ClerkProvider, SignIn, SignUp, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { Router as WouterRouter, Switch, Route, Redirect, Link, useLocation } from 'wouter';
import App from '../App';
import { AccountProvider, useAccount } from './AuthContext';
import { HeaderAccountSlot } from './headerAccountSlot';
import { PhoneAccountMenu } from './PhoneAccountMenu';
import { ReadingUpdatePreferences } from '../components/ReadingUpdatePreferences';
import { readerReturnUrl, signInIntent, safeReaderReturnPath, clerkRouterPath, likelySignedIn } from './navigation';
import { AccountPrivacy } from '../components/AccountPrivacy';
import { AccountInvoices } from '../components/AccountInvoices';
import { LegalNotice } from '../components/LegalNotice';
import { PrivacyNotice } from '../components/PrivacyNotice';
import { RefundPolicy } from '../components/RefundPolicy';
import { readSignupConsent, saveSignupConsent } from './signupConsent';
import React, { useEffect, useState } from 'react';
import { BookOpen, Crown, LayoutDashboard, LifeBuoy, LogIn, LogOut, UserPlus, type LucideIcon } from 'lucide-react';
import { utilityPill, utilityPillActive } from '../components/UtilityMenu';
import { enquiryHref } from '../components/StartBookDialog';

import { CheckBox } from '../components/ui/select-box';
import { rich, useT } from '../i18n';
import { langFromPath } from '../i18n/core';
/** The pricing calculator (owner request 2026-11-23), loaded only when visited. */
const PricingPage = lazyPage(() => import('../components/pricing/PricingPage').then((m) => m.default));
/** Reading Intelligence (owner request 2026-11-25): the reading tools and the reader's progress, loaded only when visited. */
const ReadingIntelligencePage = lazyPage(() => import('../components/reading/ReadingIntelligencePage').then((m) => m.default));
/** Study Together (owner request 2026-12-30): exam papers, the Study Companion, questions, groups and invites. */
const StudyPage = lazyPage(() => import('../components/study/StudyPage').then((m) => m.default));
const PlusPage = lazyPage(() => import('../components/plus/PlusPage').then((m) => m.default));
const InnerAtlasPage = lazyPage(() => import('../components/inner-atlas/InnerAtlasPage').then((m) => m.default));
/** Young readers (Reading Intelligence phase 2): stories, letter sounds and word games for children. */
const YoungReadersPage = lazyPage(() => import('../components/reading/YoungReadersPage').then((m) => m.default));
const LittleOnesPage = lazyPage(() => import('../components/reading/LittleOnesPage').then((m) => m.default));
// The admin workspace (manager portal, subscriber tools, reader preview) loads only on /admin.
const AdminEntry = lazyPage(() => import('./AdminWorkspace').then((m) => m.AdminEntry));
const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
function stripBase(path: string): string {
  return clerkRouterPath(path, window.location.origin, basePath);
}

const appearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo-192.webp`,
  },
  variables: {
    colorPrimary: '#4338ca', colorForeground: '#0f172a', colorMutedForeground: '#475569',
    colorDanger: '#b91c1c', colorBackground: '#ffffff', colorInput: '#f8fafc',
    colorInputForeground: '#0f172a', colorNeutral: '#475569',
    fontFamily: '"Plus Jakarta Sans", sans-serif', borderRadius: '0.75rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-white rounded-2xl w-[440px] max-w-full overflow-hidden shadow-xl border border-slate-200',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-slate-950 font-bold', headerSubtitle: 'text-slate-600',
    socialButtonsBlockButtonText: 'text-slate-800 font-semibold', formFieldLabel: 'text-slate-800',
    footerActionLink: 'text-indigo-700 font-bold', footerActionText: 'text-slate-600',
    dividerText: 'text-slate-500', identityPreviewEditButton: 'text-indigo-700',
    formFieldSuccessText: 'text-emerald-700', alertText: 'text-red-800',
    logoBox: 'mb-4', logoImage: 'max-w-[190px] h-12',
    socialButtonsBlockButton: 'border border-slate-300 bg-white',
    formButtonPrimary: 'bg-indigo-700 text-white', formFieldInput: 'bg-slate-50 text-slate-900 border-slate-300',
    footerAction: 'bg-slate-50', dividerLine: 'bg-slate-200', alert: 'bg-red-50',
    otpCodeFieldInput: 'text-slate-900 border-slate-300', formFieldRow: 'mb-4', main: 'gap-5',
  },
};

const AUTH_LOAD_TIMEOUT_MS = 6000;

// Utility row above the site header: account status on the left, account links and menus on the right.
function SessionLink({ href, icon: Icon, children }: { href: string; icon: LucideIcon; children: React.ReactNode }) {
  const [location] = useLocation();
  const active = location === href || location.startsWith(`${href}/`);
  return <Link href={href} aria-current={active ? 'page' : undefined}
    className={`${utilityPill} ${active ? utilityPillActive : ''}`}>
    <Icon className="h-3.5 w-3.5" aria-hidden />{children}
  </Link>;
}

function SessionBar({ authUnavailable = false }: { authUnavailable?: boolean }) {
  const { account, signOut } = useAccount();
  const { t } = useT();
  const initial = (account?.name?.trim() || account?.email || '?').charAt(0).toUpperCase();
  // On phones everything here lives in the account menu beside the basket (PhoneAccountMenu), so the strip is hidden.
  return <div className="hidden border-b border-slate-200/80 bg-gradient-to-r from-slate-50 via-white to-indigo-50/70 px-3 sm:block sm:px-6">
    <div className="mx-auto flex min-h-11 max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-1.5 text-xs text-slate-600">
      {authUnavailable
        ? <span role="status" className="inline-flex items-center gap-2 text-slate-700"><span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />{t('Sign-in is temporarily unavailable. You can keep browsing the bookstore as a guest.')}</span>
        : account
          ? <div role="status" className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden className="relative grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-[11px] font-bold text-white shadow-sm ring-2 ring-white">
              {initial}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-[10px] uppercase tracking-wider text-slate-400">{t('Signed in')}</span>
              <span className="block max-w-[14rem] truncate font-semibold text-slate-800" title={account.email}>{account.email}</span>
            </span>
            {account.role === 'admin' && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 ring-1 ring-amber-200"><Crown className="h-3 w-3" aria-hidden />{t('Admin')}</span>}
          </div>
          : <span role="status" className="font-medium text-slate-700">{t('Your next chapter starts here.')}</span>}
      <nav aria-label={t('Account')} className="-mx-3 flex w-[calc(100%+1.5rem)] snap-x items-center gap-1 overflow-x-auto px-3 pb-1 scrollbar-none [mask-image:linear-gradient(to_right,#000_92%,transparent)] sm:mx-0 sm:ml-auto sm:w-auto sm:flex-wrap sm:overflow-visible sm:rounded-full sm:bg-white/80 sm:p-1 sm:shadow-sm sm:ring-1 sm:ring-slate-200 sm:[mask-image:none]">
        {authUnavailable ? <a href={enquiryHref('help')} className={utilityPill}><LifeBuoy className="h-3.5 w-3.5" aria-hidden />{t('Help')}</a>
          : account ? <>
            <SessionLink href="/user-portal" icon={BookOpen}>{t('My Bookshelf')}</SessionLink>
            {account.role === 'admin' && <SessionLink href="/admin" icon={LayoutDashboard}>{t('Admin')}</SessionLink>}
            <ReadingUpdatePreferences />
            <AccountInvoices />
            <AccountPrivacy />
            <span aria-hidden className="mx-0.5 hidden h-5 w-px shrink-0 bg-slate-300/80 sm:block" />
            <button type="button" onClick={signOut} className={`${utilityPill} hover:!bg-rose-50 hover:!text-rose-700 hover:!ring-rose-200`}><LogOut className="h-3.5 w-3.5" aria-hidden />{t('Sign out')}</button>
          </>
          : <>
            <Link href="/sign-in" className={utilityPill}><LogIn className="h-3.5 w-3.5" aria-hidden />{t('Sign in')}</Link>
            <Link href="/sign-up" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-indigo-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"><UserPlus className="h-3.5 w-3.5" aria-hidden />{t('Create account')}</Link>
          </>}
      </nav>
    </div>
  </div>;
}

function Store({ portal = false, resumeCheckout = false }: { portal?: boolean; resumeCheckout?: boolean }) {
  const { isLoaded, isSignedIn } = useUser();
  const { account, loading, error, refresh, signOut } = useAccount();
  const { t } = useT();
  // A failed or unreachable auth provider must not block the public storefront; fall through as a guest.
  // Clerk retries an unreachable script for about 15 seconds before reporting an error.
  const clerkStatus = useClerk().status;
  const [authSlow, setAuthSlow] = useState(false);
  useEffect(() => {
    if (isLoaded) return;
    const timer = setTimeout(() => setAuthSlow(true), AUTH_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isLoaded]);
  const authUnavailable = clerkStatus === 'error' || (authSlow && !isLoaded);
  // Signed-out visitors see the store at once instead of waiting for Clerk's script (measured 2026-11-19: the
  // largest image appeared at 4 s on a phone). Clerk keeps a non-zero __client_uat cookie while someone is signed in,
  // so they, account pages and checkout still wait; a wrong guess only means the store re-draws once.
  const waiting = !isLoaded ? portal || resumeCheckout || likelySignedIn() : !!isSignedIn && loading;
  if (!authUnavailable && waiting) return <div className="flex min-h-screen items-center justify-center text-indigo-950" role="status">{t('Loading your BooksAtlas account…')}</div>;
  if (portal && !isSignedIn) {
    // A link to the Publish page (the audiobook-ready email) signs the author in first and then continues there.
    const wanted = safeReaderReturnPath(`/user-portal${window.location.search}`, window.location.origin, basePath);
    const publish = !authUnavailable && wanted.startsWith('/user-portal?view=publish');
    return <Redirect replace to={publish ? `/sign-in?feature=${encodeURIComponent('eBook publishing')}&returnTo=${encodeURIComponent(wanted)}` : '/'} />;
  }
  if (isSignedIn && (!account || error)) return <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-5 p-6 text-center">
    <img src={`${basePath}/logo-192.webp`} alt="BooksAtlas" width={687} height={192} className="h-12 w-auto max-w-full" />
    <h1 className="text-2xl font-bold">{t('We couldn’t verify your account')}</h1>
    <p className="text-slate-600">{error || t('Please finish verifying your email address, then try again.')}</p>
    <button onClick={refresh} className="rounded-xl bg-indigo-700 px-5 py-3 font-bold text-white">{t('Try again')}</button>
    <button onClick={signOut} className="text-indigo-700 underline">{t('Sign out')}</button>
  </main>;
  const returnTo = safeReaderReturnPath(
    new URLSearchParams(window.location.search).get('returnTo'),
    window.location.origin,
    basePath,
  );
  const currentPath = stripBase(window.location.pathname);
  const isAdmin = currentPath === '/admin';
  if (isAdmin) return <React.Suspense fallback={<p role="status" className="py-16 text-center text-sm text-slate-500">{t('Loading…')}</p>}><AdminEntry /></React.Suspense>;
  const libraryTab = portal && new URLSearchParams(window.location.search).get('view') === 'wishlist' ? 'wishlist' as const : 'reading' as const;
  const pendingReaderService = portal && new URLSearchParams(window.location.search).get('view') === 'ai'
    ? new URLSearchParams(window.location.search).get('service') || 'studio' : undefined;
  return <HeaderAccountSlot.Provider value={<PhoneAccountMenu authUnavailable={authUnavailable} />}><SessionBar authUnavailable={authUnavailable} /><App key={account?.id || 'guest'} initialTab={portal ? (new URLSearchParams(window.location.search).get('view') === 'publish' ? 'publish' : 'library') : 'store'} initialLibraryTab={libraryTab} resumeCheckout={resumeCheckout || currentPath === '/checkout'} pendingReaderService={pendingReaderService} /></HeaderAccountSlot.Provider>;
}

/** Age and privacy-notice confirmation shown before the sign-up form; recorded on the first profile sync. */
function SignupConsentStep({ onAccept }: { onAccept: () => void }) {
  const [checked, setChecked] = useState(false);
  const { t } = useT();
  return <form
    onSubmit={(e) => { e.preventDefault(); if (checked) { saveSignupConsent(); onAccept(); } }}
    className="mx-auto w-[440px] max-w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8"
  >
    <h2 className="font-serif text-xl font-bold text-slate-950">{t('Before you create your account')}</h2>
    <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('BooksAtlas accounts are for readers aged 16 or older. Marketing emails stay off unless you opt in later.')}</p>
    <label className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
      <CheckBox checked={checked} onChange={(e) => setChecked(e.target.checked)} required className="mt-0.5 h-5 w-5 shrink-0 accent-indigo-700" />
      <span>{rich(t('I am 16 or older and I have read the <0>Privacy Notice</0>.'), [(c) => <a href={`${basePath}/privacy`} target="_blank" rel="noreferrer" className="font-semibold text-indigo-700 underline">{c}</a>])}</span>
    </label>
    <button type="submit" disabled={!checked} className="mt-5 min-h-12 w-full rounded-xl bg-indigo-700 px-5 font-bold text-white disabled:opacity-50">{t('Continue to sign up')}</button>
  </form>;
}

function AuthPage({ signup = false }: { signup?: boolean }) {
  const [consented, setConsented] = useState(() => !!readSignupConsent());
  const { t } = useT();
  // Kept from the first sign-in step: the next steps' addresses no longer carry it.
  const [intent] = useState(() => {
    let store: Storage | null = null;
    try { store = window.sessionStorage; } catch { /* storage blocked */ }
    return signInIntent(window.location.pathname, window.location.search, store);
  });
  const returnTo = safeReaderReturnPath(intent.returnTo, window.location.origin, basePath);
  const feature = intent.feature;
  const descriptions: Record<string, string> = {
    wishlist: t('Sign in to save your wishlist to your account.'),
    library: t('Sign in to open your personal library.'),
    progress: t('Sign in to keep your reading progress.'),
    checkout: t('Sign in to continue to your saved cart. We will return you to review checkout; nothing will be purchased automatically.'),
    membership: t('Sign in or create a free account to start or manage your BooksAtlas Plus Unlimited membership.'),
    preferences: t('Sign in to manage your reading preferences.'),
    study: t('Sign in or create a free account to study together. We bring you back to where you were.'),
    ai: t('Sign in to continue. BooksAtlas Plus membership is also required for these reading tools.'),
    admin: t('Sign in with your administrator account. Reader accounts will be denied access to this private workspace.'),
  };
  const destination = readerReturnUrl(returnTo, window.location.origin, basePath);
  const preservedIntent = `?${new URLSearchParams({ feature: feature || '', returnTo }).toString()}`;
  return <main className="min-h-[100dvh] bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 px-4 py-10">
    <div className="mx-auto mb-8 max-w-md text-center text-white">
      <Link href={returnTo.startsWith('/user-portal') ? '/' : returnTo} className="inline-flex min-h-11 items-center text-sm text-indigo-100 underline underline-offset-4">{t('← Cancel and return to BooksAtlas')}</Link>
      <h1 className="mt-7 font-serif text-3xl font-bold">{signup ? t('A bookshelf of your own.') : t('Continue with BooksAtlas')}</h1>
      <p className="mt-3 text-sm leading-relaxed text-indigo-100">{feature && descriptions[feature] ? descriptions[feature] : signup ? t('Create your BooksAtlas account to save your wishlist, build your library, and pick up where you left off.') : t('Sign in to continue. You can still browse the bookstore without an account.')}</p>
    </div>
    {signup && !consented ? <SignupConsentStep onAccept={() => setConsented(true)} /> : signup ? <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in${preservedIntent}`} forceRedirectUrl={destination} /> :
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up${preservedIntent}`} forceRedirectUrl={destination} />}
  </main>;
}

function ProviderWithRoutes() {
  const [, setLocation] = useLocation();
  const { t } = useT();
  return <ClerkProvider
    publishableKey={clerkPubKey}
    proxyUrl={clerkProxyUrl}
    appearance={appearance}
    signInUrl={`${basePath}/sign-in`}
    signUpUrl={`${basePath}/sign-up`}
    signInFallbackRedirectUrl={`${basePath}/`}
    signUpFallbackRedirectUrl={`${basePath}/`}
    localization={{
      signIn: { start: { title: t('Welcome back to BooksAtlas'), subtitle: t('Sign in to access your bookshelf') } },
      signUp: { start: { title: t('Join BooksAtlas'), subtitle: t('Create your personal reading account') } },
    }}
    routerPush={(to) => setLocation(stripBase(to))}
    routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
  >
    <AccountProvider>
      <Switch>
        <Route path="/sign-in/*?"><AuthPage /></Route>
        <Route path="/sign-up/*?"><AuthPage signup /></Route>
        <Route path="/privacy"><PrivacyNotice /></Route>
        <Route path="/legal"><LegalNotice /></Route>
        <Route path="/refunds"><RefundPolicy /></Route>
        <Route path="/reading-intelligence/little-ones"><React.Suspense fallback={<main className="min-h-[100dvh] bg-[#fffaf0]" />}><LittleOnesPage /></React.Suspense></Route>
        <Route path="/reading-intelligence/young-readers"><React.Suspense fallback={<main className="min-h-[100dvh] bg-[#fffaf0]" />}><YoungReadersPage /></React.Suspense></Route>
        <Route path="/study-together"><React.Suspense fallback={<main className="min-h-[100dvh] bg-slate-50" />}><StudyPage /></React.Suspense></Route>
        <Route path="/plus"><React.Suspense fallback={<main className="min-h-[100dvh] bg-slate-50" />}><PlusPage /></React.Suspense></Route>
        <Route path="/inner-atlas"><React.Suspense fallback={<main className="min-h-[100dvh] bg-slate-50" />}><InnerAtlasPage /></React.Suspense></Route>
        <Route path="/reading-intelligence"><React.Suspense fallback={<main className="min-h-[100dvh] bg-slate-50" />}><ReadingIntelligencePage /></React.Suspense></Route>
        <Route path="/pricing"><React.Suspense fallback={<main className="min-h-[100dvh] bg-slate-50" />}><PricingPage /></React.Suspense></Route>
        <Route path="/user-portal"><Store portal resumeCheckout={new URLSearchParams(window.location.search).get('resume') === 'checkout'} /></Route>
        <Route path="/checkout"><Store resumeCheckout /></Route>
        <Route path="/admin"><Store /></Route>
        <Route path="/books/:id"><Store /></Route>
        <Route path="/author/:slug"><Store /></Route>
        <Route path="/"><Store /></Route>
        <Route><NotFound /></Route>
      </Switch>
    </AccountProvider>
  </ClerkProvider>;
}

/** An address the app does not know: say so, and keep it out of search results (the host serves every path the app). */
function NotFound() {
  const { t } = useT();
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    const title = document.title;
    document.title = t('Page not found | BooksAtlas');
    return () => { meta.remove(); document.title = title; };
  }, [t]);
  return <main className="p-10 text-center"><h1 className="text-2xl font-bold">{t('Page not found')}</h1><Link href="/">{t('Return to BooksAtlas')}</Link></main>;
}

export default function AuthApp() {
  // A Dutch or French address (/nl/pricing) shows the same pages under its prefix (2026-12-11).
  const langPrefix = langFromPath(window.location.pathname, basePath);
  return <WouterRouter base={langPrefix ? `${basePath}/${langPrefix}` : basePath}><ProviderWithRoutes /></WouterRouter>;
}
