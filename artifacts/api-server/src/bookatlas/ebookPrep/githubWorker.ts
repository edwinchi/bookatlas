/**
 * The EPUBCheck worker runs as a scheduled GitHub Actions job (.github/workflows/epubcheck.yml, 2026-12-03). It
 * proves who it is with GitHub's own short-lived OIDC token instead of a stored secret: the API checks GitHub's
 * signature, the audience, the expiry, and that the token comes from the configured repository's main branch and
 * that workflow file. EBOOK_CHECK_REPO (e.g. "edwinchi/bookatlas") turns this on.
 */
import { createPublicKey, verify, type JsonWebKeyInput } from 'node:crypto';
import { waitUntil } from '@vercel/functions';

export const GITHUB_ISSUER = 'https://token.actions.githubusercontent.com';
export const WORKER_AUDIENCE = 'booksatlas-epubcheck';
export const WORKFLOW_FILE = '.github/workflows/epubcheck.yml';

export const checkRepo = () => process.env.EBOOK_CHECK_REPO?.trim() || '';

type Jwk = { kid?: string; kty?: string; n?: string; e?: string; [k: string]: unknown };
let cache: { keys: Jwk[]; at: number } | null = null;
async function githubKeys(force = false): Promise<Jwk[]> {
  if (!force && cache && Date.now() - cache.at < 3_600_000) return cache.keys;
  const res = await fetch(`${GITHUB_ISSUER}/.well-known/jwks`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`GitHub keys: ${res.status}`);
  cache = { keys: ((await res.json()) as { keys: Jwk[] }).keys, at: Date.now() };
  return cache.keys;
}

const part = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8')) as Record<string, unknown>;

/** The claims a valid token must carry; exported for tests. */
export function claimsAllowed(claims: Record<string, unknown>, repo: string, now = Date.now() / 1000): boolean {
  const aud = claims.aud;
  return claims.iss === GITHUB_ISSUER
    && (aud === WORKER_AUDIENCE || (Array.isArray(aud) && aud.includes(WORKER_AUDIENCE)))
    && typeof claims.exp === 'number' && claims.exp > now
    && (typeof claims.nbf !== 'number' || claims.nbf <= now + 60)
    && claims.repository === repo
    && claims.ref === 'refs/heads/main'
    && typeof claims.job_workflow_ref === 'string' && claims.job_workflow_ref.startsWith(`${repo}/${WORKFLOW_FILE}@refs/heads/main`);
}

/** True when `token` is a GitHub Actions OIDC token from the configured repository's EPUBCheck workflow. */
export async function isGithubWorker(token: string): Promise<boolean> {
  const repo = checkRepo();
  const pieces = token.split('.');
  if (!repo || pieces.length !== 3) return false;
  try {
    const header = part(pieces[0]!);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return false;
    let jwk = (await githubKeys()).find((k) => k.kid === header.kid);
    if (!jwk) jwk = (await githubKeys(true)).find((k) => k.kid === header.kid);
    if (!jwk) return false;
    const signed = verify('RSA-SHA256', Buffer.from(`${pieces[0]}.${pieces[1]}`), createPublicKey({ key: jwk, format: 'jwk' } as JsonWebKeyInput), Buffer.from(pieces[2]!, 'base64url'));
    return signed && claimsAllowed(part(pieces[1]!), repo);
  } catch {
    return false;
  }
}

/**
 * Starts the EPUBCheck workflow now instead of waiting for GitHub's schedule, which runs late or not at all.
 * Needs GITHUB_DISPATCH_TOKEN: a fine-grained token for this repository with "Actions: read and write" only.
 * Without it, or if GitHub refuses, the schedule and the 2-hour fallback (service.ts) still apply.
 */
export function startCheckRun() {
  const token = process.env.GITHUB_DISPATCH_TOKEN?.trim();
  const repo = checkRepo();
  if (!token || !repo) return;
  const run = fetch(`https://api.github.com/repos/${repo}/actions/workflows/epubcheck.yml/dispatches`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'booksatlas-api' },
    body: JSON.stringify({ ref: 'main' }),
    signal: AbortSignal.timeout(8000),
  }).then((r) => { if (!r.ok) console.warn(`EPUBCheck workflow not started: GitHub answered ${r.status}`); })
    .catch(() => undefined);
  waitUntil(run);
}
