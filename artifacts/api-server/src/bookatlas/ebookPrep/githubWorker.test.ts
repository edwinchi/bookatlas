import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { GITHUB_ISSUER, WORKER_AUDIENCE, claimsAllowed, isGithubWorker } from './githubWorker.js';

const repo = 'edwinchi/bookatlas';
const now = 1_800_000_000;
const good = {
  iss: GITHUB_ISSUER, aud: WORKER_AUDIENCE, exp: now + 300, nbf: now - 5, repository: repo, ref: 'refs/heads/main',
  job_workflow_ref: `${repo}/.github/workflows/epubcheck.yml@refs/heads/main`,
};

test('only the EPUBCheck workflow on main of the configured repository is accepted', () => {
  assert.equal(claimsAllowed(good, repo, now), true);
  assert.equal(claimsAllowed({ ...good, repository: 'someone/fork' }, repo, now), false, 'a fork');
  assert.equal(claimsAllowed({ ...good, ref: 'refs/heads/feature' }, repo, now), false, 'another branch');
  assert.equal(claimsAllowed({ ...good, job_workflow_ref: `${repo}/.github/workflows/uptime.yml@refs/heads/main` }, repo, now), false, 'another workflow');
  assert.equal(claimsAllowed({ ...good, aud: 'https://github.com/edwinchi' }, repo, now), false, 'another audience');
  assert.equal(claimsAllowed({ ...good, exp: now - 1 }, repo, now), false, 'expired');
  assert.equal(claimsAllowed({ ...good, iss: 'https://evil.example' }, repo, now), false, 'another issuer');
});

test('a token not signed by GitHub is refused, even with the right claims', async () => {
  process.env.EBOOK_CHECK_REPO = repo;
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const body = `${enc({ alg: 'RS256', kid: 'not-a-github-key' })}.${enc({ ...good, exp: Date.now() / 1000 + 300 })}`;
  const forged = `${body}.${sign('RSA-SHA256', Buffer.from(body), privateKey).toString('base64url')}`;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ keys: [] }))) as typeof fetch;
  try {
    assert.equal(await isGithubWorker(forged), false);
    assert.equal(await isGithubWorker('not.a.token'), false);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.EBOOK_CHECK_REPO;
  }
});

test('a book waiting for EPUBCheck more than 2 hours goes on to review; one being checked right now does not', async () => {
  const { staleCheck } = await import('./service.js');
  const now = Date.parse('2026-12-03T12:00:00Z');
  const ago = (h: number) => new Date(now - h * 3_600_000).toISOString();
  assert.equal(staleCheck({ status: 'checking', lease_until: null, updated_at: ago(3) }, now), true);
  assert.equal(staleCheck({ status: 'checking', lease_until: null, updated_at: ago(1) }, now), false, 'still within the 2 hours');
  assert.equal(staleCheck({ status: 'checking', lease_until: new Date(now + 60_000).toISOString(), updated_at: ago(3) }, now), false, 'a worker holds it');
  assert.equal(staleCheck({ status: 'ready', lease_until: null, updated_at: ago(30) }, now), false);
});

test('editing the text changes words only: chapter and paragraph counts, headings and pictures stay', async () => {
  const { mergeEdits } = await import('./service.js');
  const published = [{ title: 'One', content: ['Heading', 'First paragraph.'], headings: [0], figures: [{ at: 1, src: 'a.png', alt: '' }] }];
  const merged = mergeEdits(published as never, [{ title: ' One, revised ', content: ['Heading', 'First paragraph, corrected.'] }]);
  assert.deepEqual(merged, [{ title: 'One, revised', content: ['Heading', 'First paragraph, corrected.'], headings: [0], figures: [{ at: 1, src: 'a.png', alt: '' }] }]);
  assert.equal(mergeEdits(published as never, [{ title: '', content: ['Heading', '   '] }])[0]!.content[1], 'First paragraph.', 'an emptied paragraph keeps its text');
  assert.throws(() => mergeEdits(published as never, [{ title: 'One', content: ['Only one'] }]), /do not match/);
  assert.throws(() => mergeEdits(published as never, []), /do not match/);
});
