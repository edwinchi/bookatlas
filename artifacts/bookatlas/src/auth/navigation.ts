/** A published book's id, as in the audiobook-ready email's link. */
export const AUDIOBOOK_ID = /^atlas-ebook-[0-9a-f]{8}$/;

const privateReturnPaths = new Set(['/user-portal', '/checkout', '/plus', '/inner-atlas', '/study-together']);

/** The deployed base path as a prefix: '' at the root, whether it is written '/', '' or 'bookatlas/'. */
const prefixOf = (basePath: string) => { const clean = basePath.replace(/^\/+|\/+$/g, ''); return clean ? `/${clean}` : ''; };

/** Accept only same-origin BooksAtlas destinations that have a rendered route. */
export function safeReaderReturnPath(
  candidate: string | null | undefined,
  origin = 'https://bookatlas.invalid',
  basePath = '/',
): string {
  const base = prefixOf(basePath);
  if (!candidate?.startsWith('/') || candidate.startsWith('//') || /[\\\u0000-\u001f]/.test(candidate)) return '/';
  let url: URL;
  try { url = new URL(candidate, origin); } catch { return '/'; }
  if (url.origin !== origin) return '/';
  let pathname = url.pathname;
  if (base) {
    // Wouter navigation targets are unprefixed app paths, whereas URLs
    // returned by the identity provider can include the deployed base path.
    if (pathname.startsWith(`${base}/`) || pathname === base) pathname = pathname.slice(base.length) || '/';
  }
  if (pathname !== '/' && pathname !== '/admin' && !privateReturnPaths.has(pathname)) return '/';
  if (pathname === '/user-portal') {
    const allowed = new URLSearchParams();
    const resume = url.searchParams.get('resume');
    const view = url.searchParams.get('view');
    const service = url.searchParams.get('service');
    if (resume === 'checkout') allowed.set('resume', resume);
    if (view === 'wishlist' || view === 'ai' || view === 'publish') allowed.set('view', view);
    // "Set your audiobook price" in the audiobook-ready email: the book whose price box opens on the Publish page.
    const audiobook = url.searchParams.get('audiobook') ?? '';
    if (view === 'publish' && AUDIOBOOK_ID.test(audiobook)) allowed.set('audiobook', audiobook);
    if (view === 'ai' && ['studio', 'chat', 'voice', 'matchmaker', 'search'].includes(service || '')) allowed.set('service', service!);
    return `/user-portal${allowed.size ? `?${allowed.toString()}` : ''}`;
  }
  if (pathname === '/checkout' || pathname === '/plus' || pathname === '/inner-atlas') return pathname;
  if (pathname === '/study-together') {
    const allowed = new URLSearchParams();
    // The part of the page, the exam paper to open and the study group to join.
    for (const [key, shape] of [['part', /^[a-z]{4,20}$/], ['paper', /^20\d\d\/[a-z-]{3,10}\/\d\/[a-z0-9-]{4,60}$/], ['join', /^[A-Z0-9]{10}$/]] as const) {
      const value = url.searchParams.get(key);
      if (value && shape.test(value)) allowed.set(key, value);
    }
    return `/study-together${allowed.size ? `?${allowed.toString()}` : ''}`;
  }
  if (pathname === '/admin') return '/admin';
  // Preserve existing, server-verified unsubscribe links when a sign-in flow
  // is explicitly initiated from a public message.
  if (url.searchParams.get('action') === 'unsubscribe' || url.searchParams.get('unsub') === 'true') {
    const allowed = new URLSearchParams();
    for (const key of ['action', 'unsub', 'email', 'token']) {
      const value = url.searchParams.get(key);
      if (value) allowed.set(key, value);
    }
    return `/${allowed.size ? `?${allowed.toString()}` : ''}`;
  }
  return '/';
}

const RETURN_KEY = 'bookatlas:sign-in-return';
/**
 * Where to go after signing in, and for what. The sign-in form moves on to further steps (/sign-in/factor-one, a code by
 * email, back from Google) whose addresses no longer say so: those steps use what the first one asked for, for 30 minutes.
 */
export function signInIntent(pathname: string, search: string, store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null, now = Date.now()): { returnTo: string | null; feature: string | null } {
  const params = new URLSearchParams(search);
  const asked = { returnTo: params.get('returnTo'), feature: params.get('feature') };
  try {
    if (asked.returnTo) { store?.setItem(RETURN_KEY, JSON.stringify({ ...asked, at: now })); return asked; }
    if (!/\/sign-(?:in|up)\/./.test(pathname)) { store?.removeItem(RETURN_KEY); return asked; }
    const saved = JSON.parse(store?.getItem(RETURN_KEY) ?? 'null') as { returnTo?: unknown; feature?: unknown; at?: unknown } | null;
    if (saved && typeof saved.returnTo === 'string' && now - Number(saved.at) < 30 * 60_000) return { returnTo: saved.returnTo, feature: typeof saved.feature === 'string' ? saved.feature : null };
  } catch { /* storage blocked: only the address counts */ }
  return asked;
}

export function readerReturnUrl(path: string, origin: string, basePath: string): string {
  const safePath = safeReaderReturnPath(path, origin, basePath);
  const base = prefixOf(basePath);
  return `${origin}${base}${safePath === '/' ? '/' : safePath}`;
}

/** Clerk may pass absolute same-origin URLs to its router callbacks. */
export function clerkRouterPath(candidate: string, origin: string, basePath: string): string {
  const url = new URL(candidate, origin);
  if (url.origin !== origin) throw new Error('Authentication navigation must stay on this origin.');
  const base = basePath.replace(/\/$/, '');
  const pathname = base && (url.pathname === base || url.pathname.startsWith(`${base}/`))
    ? url.pathname.slice(base.length) || '/' : url.pathname;
  return `${pathname}${url.search}${url.hash}`;
}

/** True when Clerk's cookie says someone may be signed in (or cookies cannot be read). */
export const likelySignedIn = (cookie = typeof document === 'undefined' ? '' : document.cookie) => {
  try { return cookie.split(/;\s*/).some((c) => /^__client_uat(_[^=]+)?=[1-9]\d*$/.test(c)); } catch { return true; }
};
