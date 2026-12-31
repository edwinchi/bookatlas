export type Identity = { id: string; email: string; name: string; role: 'reader' | 'admin' };

const publicGets = new Set(['/api/health', '/api/healthz', '/api/healthz/ready', '/api/books', '/api/categories', '/api/payments/config']);
const selfService = new Set(['/api/subscribers/unsubscribe-info', '/api/subscribers/unsubscribe']);
const accountPaths = new Set(['/api/auth/me', '/api/users/register', '/api/account/membership', '/api/account', '/api/account/export']);

/** Explicit public allowlist; unknown API routes fail closed. */
export function accessFor(method: string, path: string): 'public' | 'self-service' | 'reader' | 'admin' {
  const normalized = path.replace(/\/+$/, '') || '/';
  if (normalized === '/api/account/reading-updates') return 'reader';
  if (normalized === '/api/reader-unsubscribe' && ['GET', 'POST'].includes(method)) return 'self-service';
  if (method === 'GET' && /^\/api\/reader\/books\/[^/]+\/(?:publication|assets\/[^/]+)$/.test(normalized)) return 'reader';
  if (method === 'GET' && publicGets.has(normalized)) return 'public';
  // eBook submissions (TASK-0003): authors are signed-in readers; publish and reject stay admin.
  if (method === 'GET' && /^\/api\/catalog\/covers\/[^/]+$/.test(normalized)) return 'public';
  // The scalable catalogue (TASK-0005): search, categories, shelves and book pages are public.
  if (method === 'GET' && /^\/api\/catalog\/(?:search|facets|shelves|bundles|books\/[^/]+)$/.test(normalized)) return 'public';
  // Reviews and author pages (TASK-0009): reading is public; writing needs a signed-in reader.
  if (method === 'GET' && /^\/api\/catalog\/(?:books\/[^/]+\/reviews|authors\/[a-z0-9-]+)$/.test(normalized)) return 'public';
  if (/^\/api\/reviews\/books\/[^/]+(?:\/mine)?$/.test(normalized) && ['GET', 'PUT', 'DELETE'].includes(method)) return 'reader';
  // Follow authors (cycle 5c); the unsubscribe link is checked by its signed token.
  if (normalized === '/api/follows/unsubscribe' && ['GET', 'POST'].includes(method)) return 'self-service';
  // Reading e-mails (Reading Intelligence phase 5): settings for readers, the signed unsubscribe link, the daily cron.
  if (normalized === '/api/reader/digest/unsubscribe' && ['GET', 'POST'].includes(method)) return 'self-service';
  if (normalized === '/api/reader/digest' && ['GET', 'PUT'].includes(method)) return 'reader';
  if (normalized === '/api/internal/reader/digest' && method === 'GET') return 'self-service';
  if (/^\/api\/follows\/[a-z0-9-]+(?:\/mine)?$/.test(normalized) && ['GET', 'POST', 'DELETE'].includes(method)) return 'reader';
  // Everyone may read a prepared book's preview; the route decides who gets the whole book.
  if (method === 'GET' && /^\/api\/reader\/catalog\/[^/]+\/(?:content|images\/[^/]+)$/.test(normalized)) return 'self-service';
  if (normalized === '/api/ebook-submissions' && ['GET', 'POST'].includes(method)) return 'reader';
  // Editing a published book's text in the reader (2026-12-04): the service checks the reader is its author or an admin.
  if (/^\/api\/book-text\/atlas-ebook-[0-9a-f]{8}$/.test(normalized) && ['GET', 'PUT'].includes(method)) return 'reader';
  if (/^\/api\/book-text\/atlas-ebook-[0-9a-f]{8}\/publish$/.test(normalized) && method === 'POST') return 'reader';
  if (/^\/api\/ebook-submissions\/[^/]+$/.test(normalized) && method === 'GET') return 'reader';
  if (/^\/api\/ebook-submissions\/[^/]+\/upload\/\d+$/.test(normalized) && method === 'PUT') return 'reader';
  if (/^\/api\/ebook-submissions\/[^/]+\/(?:prepare|reupload|new-version)$/.test(normalized) && method === 'POST') return 'reader';
  if (/^\/api\/ebook-submissions\/[^/]+\/(?:intake|print-links|price)$/.test(normalized) && method === 'PUT') return 'reader';
  if (/^\/api\/ebook-submissions\/[^/]+\/cover$/.test(normalized) && ['PUT', 'DELETE'].includes(method)) return 'reader';
  if (/^\/api\/ebook-submissions\/[^/]+\/cover\/enlarge$/.test(normalized) && method === 'POST') return 'reader';
  if (/^\/api\/ebook-submissions\/[^/]+\/files\/(?:epub|cover)(?:\/parts\/\d+)?$/.test(normalized) && method === 'GET') return 'reader';
  if (/^\/api\/ebook-submissions\/[^/]+\/readiness$/.test(normalized) && method === 'GET') return 'reader';
  // Payments (TASK-0004): Stripe signs its webhook; buyers are signed-in readers.
  if (normalized === '/api/stripe/webhook' && method === 'POST') return 'self-service';
  if (normalized === '/api/checkout/sessions' && method === 'POST') return 'reader';
  if (/^\/api\/checkout\/sessions\/[^/]+$/.test(normalized) && method === 'GET') return 'reader';
  if (normalized === '/api/purchases' && method === 'GET') return 'reader';
  // Crypto (CoinGate): the callback proves itself with the order's token and is re-checked with CoinGate's API.
  if (normalized === '/api/crypto/callback' && method === 'POST') return 'self-service';
  if (normalized === '/api/mobile-money/callback' && method === 'POST') return 'self-service';
  if (normalized === '/api/mobile-money/payout-callback' && method === 'POST') return 'self-service';
  if (normalized === '/api/mobile-money/quote' && method === 'GET') return 'self-service';
  if (normalized === '/api/mobile-money/orders' && method === 'POST') return 'reader';
  if (/^\/api\/mobile-money\/orders\/[^/]+$/.test(normalized) && method === 'GET') return 'reader';
  if (normalized === '/api/crypto/orders' && method === 'POST') return 'reader';
  if (/^\/api\/crypto\/orders\/[^/]+$/.test(normalized) && method === 'GET') return 'reader';
  if (normalized === '/api/author/sales' && method === 'GET') return 'reader';
  // Author hub (cycle 6): CSV export, royalty statements, payout details.
  if ((normalized === '/api/author/sales.csv' || /^\/api\/author\/statements\/[^/]+$/.test(normalized)) && method === 'GET') return 'reader';
  if (normalized === '/api/author/payout' && ['GET', 'PUT'].includes(method)) return 'reader';
  if (normalized === '/api/author/payouts' && method === 'GET') return 'reader';
  // BooksAtlas Reader sync (cycle 7): progress, highlights, bookmarks, notes, settings, sessions and stats.
  if (method === 'GET' && (/^\/api\/reader\/state\/[^/]+$/.test(normalized) || ['/api/reader/annotations', '/api/reader/preferences', '/api/reader/stats'].includes(normalized))) return 'reader';
  if (method === 'PUT' && (/^\/api\/reader\/progress\/[^/]+$/.test(normalized) || normalized === '/api/reader/preferences')) return 'reader';
  if (method === 'POST' && (normalized === '/api/reader/annotations' || normalized === '/api/reader/sessions')) return 'reader';
  // Family reading (Reading Intelligence phase 2, 2026-11-25): an account's own reader profiles.
  if (normalized === '/api/reader/family' && ['GET', 'PUT'].includes(method)) return 'reader';
  if (normalized === '/api/reader/family/activity' && method === 'POST') return 'reader';
  // Schools and teams (Reading Intelligence phase 3, 2026-11-25).
  if (normalized === '/api/reader/classes' && ['GET', 'POST'].includes(method)) return 'reader';
  if (normalized === '/api/reader/classes/join' && method === 'POST') return 'reader';
  if (normalized === '/api/reader/young/stories' && method === 'POST') return 'reader';
  // Comprehension checkpoints (master build plan M4).
  if (normalized === '/api/reader/checkpoints' && ['GET', 'POST'].includes(method)) return 'reader';
  // Reading insights for authors (phase 9): own books only, aggregates only.
  if (normalized === '/api/author/insights' && method === 'GET') return 'reader';
  // Social media kit for authors (TASK-0021): own published books only.
  if (normalized === '/api/author/social-kit' && method === 'GET') return 'reader';
  // Vocabulary growth: a reader's own word list.
  if (normalized === '/api/reader/vocabulary' && method === 'GET') return 'reader';
  if (/^\/api\/reader\/vocabulary\/[^/]{1,180}$/.test(normalized) && method === 'DELETE') return 'reader';
  // Flashcards with spaced repetition (master build plan M8).
  if (normalized === '/api/reader/flashcards' && ['GET', 'POST'].includes(method)) return 'reader';
  if (/^\/api\/reader\/flashcards\/[\w-]{6,64}\/review$/.test(normalized) && method === 'POST') return 'reader';
  if (/^\/api\/reader\/flashcards\/[\w-]{6,64}$/.test(normalized) && method === 'DELETE') return 'reader';
  if (/^\/api\/reader\/classes\/[0-9a-f-]{36}$/.test(normalized) && method === 'GET') return 'reader';
  if (/^\/api\/reader\/classes\/[0-9a-f-]{36}\/report$/.test(normalized) && method === 'GET') return 'reader';
  if (/^\/api\/reader\/classes\/[0-9a-f-]{36}\/books$/.test(normalized) && method === 'PUT') return 'reader';
  if (/^\/api\/reader\/classes\/[0-9a-f-]{36}\/members\/[\w-]{1,80}$/.test(normalized) && method === 'DELETE') return 'reader';
  if (/^\/api\/reader\/classes\/[0-9a-f-]{36}\/quizzes$/.test(normalized) && method === 'POST') return 'reader';
  if (/^\/api\/reader\/classes\/[0-9a-f-]{36}\/quizzes\/[0-9a-f-]{36}$/.test(normalized) && method === 'DELETE') return 'reader';
  if (/^\/api\/reader\/classes\/[0-9a-f-]{36}\/quizzes\/[0-9a-f-]{36}\/answers$/.test(normalized) && method === 'POST') return 'reader';
  // Reader Phase 3 (cycle 10): achievements, shared notes, reports, reading groups; moderation for administrators.
  if (method === 'GET' && (normalized === '/api/reader/achievements' || normalized === '/api/reader/groups' || /^\/api\/reader\/social\/[^/]+\/\d+$/.test(normalized) || /^\/api\/reader\/groups\/[0-9a-f-]{36}$/.test(normalized))) return 'reader';
  if (method === 'PATCH' && /^\/api\/reader\/annotations\/[^/]+\/share$/.test(normalized)) return 'reader';
  if (method === 'POST' && (['/api/reader/reports', '/api/reader/groups', '/api/reader/groups/join'].includes(normalized) || /^\/api\/reader\/groups\/[0-9a-f-]{36}\/posts$/.test(normalized))) return 'reader';
  if (method === 'DELETE' && /^\/api\/reader\/groups\/[0-9a-f-]{36}\/(?:posts\/[0-9a-f-]{36}|membership)$/.test(normalized)) return 'reader';
  if (/^\/api\/manager\/reader-reports(?:\/|$)/.test(normalized)) return 'admin';
  if (['PATCH', 'DELETE'].includes(method) && /^\/api\/reader\/annotations\/[^/]+$/.test(normalized)) return 'reader';
  // Reader Phase 2 (cycle 8): AI tools for signed-in readers; the language list is public.
  if (method === 'POST' && /^\/api\/reader\/ai\/(?:ask|study|explain|translate|define|checkpoint|flashcards|map|proofread)$/.test(normalized)) return 'reader';
  if (method === 'GET' && normalized === '/api/reader/ai/config') return 'public';
  // Narration (TASK-0008): authors order and listen to samples; the step authenticates with its own key.
  if (method === 'GET' && /^\/api\/narration\/(?:books\/[^/]+|samples\/[^/]+)$/.test(normalized)) return 'reader';
  if (method === 'POST' && (/^\/api\/narration\/books\/[^/]+\/order$/.test(normalized) || normalized === '/api/narration/confirm')) return 'reader';
  if (method === 'PUT' && /^\/api\/narration\/books\/[^/]+\/sale$/.test(normalized)) return 'reader';
  if (method === 'POST' && normalized === '/api/internal/narration/step') return 'self-service';
  // The daily narration schedule (Vercel Cron); the route checks CRON_SECRET itself.
  if (method === 'GET' && normalized === '/api/internal/narration/cron') return 'self-service';
  // Book enquiries (owner request 2026-11-18): anyone may send one; reading them stays with administrators.
  if (method === 'POST' && normalized === '/api/book-enquiries') return 'public';
  if (method === 'GET' && normalized === '/api/author-reviews') return 'public';
  // Inner Atlas (TASK-0027): a signed-in reader's own affirmation progress.
  if (normalized === '/api/inner-atlas' && ['GET', 'PUT'].includes(method)) return 'reader';
  // Inner Atlas Plus (TASK-0028): the reader's own trial and subscription.
  if (normalized === '/api/inner-atlas/access' && method === 'GET') return 'reader';
  if (method === 'GET' && /^\/api\/inner-atlas\/recordings\/[a-z-]+$/.test(normalized)) return 'reader';
  if (['/api/inner-atlas/plus/checkout', '/api/inner-atlas/plus/confirm', '/api/inner-atlas/plus/cancel'].includes(normalized) && method === 'POST') return 'reader';
  // BooksAtlas Plus Unlimited (TASK-0033): the reader's own membership.
  if (normalized === '/api/plus/membership' && method === 'GET') return 'reader';
  if (['/api/plus/checkout', '/api/plus/confirm', '/api/plus/cancel', '/api/plus/withdraw'].includes(normalized) && method === 'POST') return 'reader';
  // Study Together (TASK-0034): lists, questions and official papers can be seen by everyone; opening a file, writing,
  // the Study Companion and invites need an account. The administrator's desk (/api/manager/…) stays closed by default.
  if (method === 'GET' && (/^\/api\/study\/(?:papers|sources)$/.test(normalized))) return 'public';
  // Everyone may read these; whoever is signed in also sees what is their own.
  if (method === 'GET' && /^\/api\/study\/(?:items|questions(?:\/[0-9a-f-]{36})?)$/.test(normalized)) return 'self-service';
  if (method === 'GET' && (normalized === '/api/study/papers/file' || normalized === '/api/study/groups' || /^\/api\/study\/items\/[0-9a-f-]{36}\/file$/.test(normalized))) return 'reader';
  if (method === 'POST' && (/^\/api\/study\/(?:items|reports|companion|questions|groups)$/.test(normalized) || /^\/api\/study\/questions\/[0-9a-f-]{36}\/(?:answers|best)$/.test(normalized))) return 'reader';
  if (method === 'PUT' && /^\/api\/study\/items\/[0-9a-f-]{36}\/file$/.test(normalized)) return 'reader';
  if (method === 'DELETE' && /^\/api\/study\/(?:items|posts)\/[0-9a-f-]{36}$/.test(normalized)) return 'reader';
  if (normalized === '/api/invite' && method === 'GET') return 'reader';
  if (['/api/invite/claim', '/api/invite/start-days'].includes(normalized) && method === 'POST') return 'reader';
  // The route itself asks for CRON_SECRET.
  if (method === 'GET' && normalized === '/api/internal/study/check') return 'self-service';
  // Visits from shared book links (TASK-0021): counts only, rate-limited.
  if (method === 'POST' && normalized === '/api/social/visits') return 'public';
  // Audio samples of every book, for everyone (owner request 2026-11-16).
  if (method === 'GET' && /^\/api\/audio-samples\/[\w.-]{1,120}$/.test(normalized)) return 'public';
  if (method === 'GET' && /^\/api\/book-outline\/atlas-ebook-[0-9a-f]{8}$/.test(normalized)) return 'public';
  // The local Kokoro narrator authenticates with NARRATION_WORKER_TOKEN inside the routes.
  if (method === 'GET' && normalized === '/api/internal/narration/local/samples') return 'self-service';
  if (method === 'PUT' && /^\/api\/internal\/narration\/local\/samples\/[\w.-]{1,120}$/.test(normalized)) return 'self-service';
  if (method === 'GET' && normalized === '/api/internal/narration/local') return 'self-service';
  if (method === 'POST' && /^\/api\/internal\/narration\/local\/[0-9a-f-]{36}\/(?:claim|release)$/.test(normalized)) return 'self-service';
  // Record a published book again (2026-12-22); the route checks NARRATION_WORKER_TOKEN.
  if (method === 'POST' && /^\/api\/internal\/narration\/local\/redo\/atlas-ebook-[0-9a-f]{8}$/.test(normalized)) return 'self-service';
  if (method === 'PUT' && /^\/api\/internal\/narration\/local\/[0-9a-f-]{36}\/parts\/\d{1,5}$/.test(normalized)) return 'self-service';
  if (method === 'GET' && /^\/api\/reader\/catalog\/[^/]+\/narration(?:\/\d+|\/stream\/\d+)?$/.test(normalized)) return 'self-service';
  if (method === 'GET' && /^\/api\/invoices(?:\/\d+)?$/.test(normalized)) return 'reader';
  if (method === 'POST' && /^\/api\/invoices\/\d+\/refund-request$/.test(normalized)) return 'reader';
  // The EPUBCheck worker authenticates with its bearer token inside the route.
  if (/^\/api\/internal\/ebook-checks\/(?:claim|[^/]+\/(?:parts\/\d+|result))$/.test(normalized)) return 'self-service';
  if ((method === 'GET' && normalized.endsWith('/unsubscribe-info')) ||
      (method === 'POST' && normalized.endsWith('/unsubscribe'))) {
    if (selfService.has(normalized)) return 'self-service';
  }
  if (accountPaths.has(normalized)) return 'reader';
  if (normalized.startsWith('/api/ai/')) return 'reader';
  if (normalized.startsWith('/api/gemini/') &&
      !['/api/gemini/generate-video', '/api/gemini/video-status'].includes(normalized)) return 'reader';
  return 'admin';
}

export function canBootstrapOwner(email: string, verified: boolean, configuredEmail: string | undefined, alreadyBootstrapped: unknown) {
  return verified && !alreadyBootstrapped && !!configuredEmail?.trim() &&
    email.toLowerCase() === configuredEmail.trim().toLowerCase();
}

export function authorizationStatus(access: ReturnType<typeof accessFor>, identity?: Identity): 200 | 401 | 403 {
  if (access === 'public' || access === 'self-service') return 200;
  if (!identity) return 401;
  return access === 'admin' && identity.role !== 'admin' ? 403 : 200;
}

type HeaderValue = string | string[] | undefined;

/**
 * CSRF guard for cookie-authenticated mutations. A request carrying a session cookie must prove it
 * came from this app: a matching Origin, or Sec-Fetch-Site: same-origin when Origin is absent.
 * Requests without session cookies hold no ambient credentials, and signed-token self-service
 * links (one-click unsubscribe from mail providers) are validated by their token instead.
 */
export function isCrossSiteMutation(
  method: string, path: string, headers: { origin?: HeaderValue; cookie?: HeaderValue; 'sec-fetch-site'?: HeaderValue },
  appHost: string | undefined,
): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) return false;
  const origin = typeof headers.origin === 'string' ? headers.origin : undefined;
  if (origin) {
    try { return new URL(origin).host !== appHost; } catch { return true; }
  }
  if (accessFor(method, path) === 'self-service') return false;
  const cookie = typeof headers.cookie === 'string' ? headers.cookie : '';
  if (!/(?:^|;\s*)__session(?:_[\w-]+)?=/.test(cookie)) return false;
  return headers['sec-fetch-site'] !== 'same-origin';
}
