import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readerReturnUrl, safeReaderReturnPath, signInIntent } from './navigation';

const origin = 'https://books.example.test';

test('accepts the bookstore and explicit reader destinations inside its base path', () => {
  assert.equal(safeReaderReturnPath('/bookatlas/', origin, '/bookatlas'), '/');
  assert.equal(safeReaderReturnPath('/user-portal?view=wishlist', origin, '/bookatlas'), '/user-portal?view=wishlist');
  assert.equal(safeReaderReturnPath('/bookatlas/user-portal?resume=checkout', origin, '/bookatlas'), '/user-portal?resume=checkout');
  assert.equal(safeReaderReturnPath('/bookatlas/user-portal?view=wishlist', origin, '/bookatlas'), '/user-portal?view=wishlist');
  assert.equal(safeReaderReturnPath('/bookatlas/checkout', origin, '/bookatlas'), '/checkout');
});

test('retains only the requested whitelisted AI service', () => {
  assert.equal(
    safeReaderReturnPath('/bookatlas/user-portal?view=ai&service=chat&secret=ignore', origin, '/bookatlas'),
    '/user-portal?view=ai&service=chat',
  );
  assert.equal(
    safeReaderReturnPath('/user-portal?view=ai&service=unknown', origin),
    '/user-portal?view=ai',
  );
});

test('rejects external, protocol-relative, and unrecognized destinations', () => {
  for (const candidate of [
    'https://attacker.example/steal',
    '//attacker.example/steal',
    '/bookatlas/internal',
    '/wrong-prefix/user-portal',
    '/\\attacker.example',
  ]) {
    assert.equal(safeReaderReturnPath(candidate, origin, '/bookatlas'), '/', candidate);
  }
});

test('never replays an unsupported destination or admin action', () => {
  assert.equal(safeReaderReturnPath('/user-portal?view=admin&role=admin', origin), '/user-portal');
  assert.equal(safeReaderReturnPath('/admin?token=not-kept', origin), '/admin');
  assert.equal(readerReturnUrl('/user-portal?resume=checkout', origin, '/bookatlas'), `${origin}/bookatlas/user-portal?resume=checkout`);
});

test('the audiobook price link keeps the Publish page and the book through sign-in, and nothing else', () => {
  assert.equal(safeReaderReturnPath('/user-portal?view=publish', origin), '/user-portal?view=publish');
  assert.equal(safeReaderReturnPath('/user-portal?view=publish&audiobook=atlas-ebook-0ffab4d9&x=1', origin), '/user-portal?view=publish&audiobook=atlas-ebook-0ffab4d9');
  assert.equal(safeReaderReturnPath('/user-portal?view=publish&audiobook=../../admin', origin), '/user-portal?view=publish');
  assert.equal(safeReaderReturnPath('/user-portal?audiobook=atlas-ebook-0ffab4d9', origin), '/user-portal');
});

test('at the site root the return address has one slash, however the base path is written', () => {
  for (const base of ['', '/']) {
    assert.equal(readerReturnUrl('/user-portal?resume=checkout', origin, base), `${origin}/user-portal?resume=checkout`);
    assert.equal(readerReturnUrl('/', origin, base), `${origin}/`);
  }
});

test('later sign-in steps still know where to go; a new sign-in does not', () => {
  const kept = new Map<string, string>();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  const asked = { returnTo: '/user-portal?view=publish', feature: 'eBook publishing' };
  assert.deepEqual(signInIntent('/sign-in', `?${new URLSearchParams(asked)}`, store, 0), asked);
  assert.deepEqual(signInIntent('/sign-in/factor-one', '', store, 60_000), asked);
  assert.equal(signInIntent('/sign-in/factor-one', '', store, 31 * 60_000).returnTo, null, 'forgotten after 30 minutes');
  assert.equal(signInIntent('/sign-in', '', store, 60_000).returnTo, null);
  assert.equal(signInIntent('/sign-in/factor-one', '', store, 60_000).returnTo, null, 'a plain sign-in clears it');
  assert.equal(signInIntent('/sign-in/factor-one', '', null).returnTo, null, 'storage blocked');
});

test('Study Together: signing in comes back to the part, the paper or the group, and nothing else', () => {
  assert.equal(safeReaderReturnPath('/study-together?part=papers&paper=2026/havo/1/ha-1024-a-26-1-o'), '/study-together?part=papers&paper=2026%2Fhavo%2F1%2Fha-1024-a-26-1-o');
  assert.equal(safeReaderReturnPath('/study-together?part=groups&join=ABCD234XYZ&x=1'), '/study-together?part=groups&join=ABCD234XYZ');
  assert.equal(safeReaderReturnPath('/study-together?paper=../../admin&join=short'), '/study-together');
});
