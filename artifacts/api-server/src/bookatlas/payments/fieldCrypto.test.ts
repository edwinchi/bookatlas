import test from 'node:test';
import assert from 'node:assert/strict';
import { isSealed, seal, sealJson, unseal, unsealJson } from './fieldCrypto.js';

const withKey = <T>(key: string | undefined, run: () => T): T => {
  const before = process.env.PAYOUT_ENCRYPTION_KEY;
  if (key === undefined) delete process.env.PAYOUT_ENCRYPTION_KEY; else process.env.PAYOUT_ENCRYPTION_KEY = key;
  try { return run(); } finally { if (before === undefined) delete process.env.PAYOUT_ENCRYPTION_KEY; else process.env.PAYOUT_ENCRYPTION_KEY = before; }
};
const KEY = 'k'.repeat(40);

test('payout details are sealed with the key and opened again', () => withKey(KEY, () => {
  const sealed = seal('NL91ABNA0417164300');
  assert.ok(isSealed(sealed));
  assert.ok(!String(sealed).includes('0417164300'));
  assert.notEqual(seal('NL91ABNA0417164300'), sealed, 'a fresh nonce every time');
  assert.equal(unseal(sealed), 'NL91ABNA0417164300');
  assert.equal(seal(sealed), sealed, 'never sealed twice');
}));

test('empty values and rows saved before encryption pass through', () => withKey(KEY, () => {
  assert.equal(seal(null), null);
  assert.equal(seal(''), '');
  assert.equal(unseal('NL91ABNA0417164300'), 'NL91ABNA0417164300');
  assert.deepEqual(unsealJson({ account: '12345678' }), { account: '12345678' });
}));

test('the Wise account is sealed as one string', () => withKey(KEY, () => {
  const wise = { country: 'US', account: '123456789', routing: '021000021' };
  const sealed = sealJson(wise);
  assert.ok(isSealed(sealed));
  assert.deepEqual(unsealJson(sealed), wise);
}));

test('without the key, details are kept as they are, and sealed ones cannot be read', () => {
  const sealed = withKey(KEY, () => seal('123-45-6789'));
  withKey(undefined, () => {
    assert.equal(seal('123-45-6789'), '123-45-6789');
    assert.throws(() => unseal(sealed), /PAYOUT_ENCRYPTION_KEY/);
  });
});

test('a changed ciphertext or another key is refused', () => {
  const sealed = withKey(KEY, () => seal('NL91ABNA0417164300')) as string;
  const tampered = sealed.slice(0, -2) + (sealed.endsWith('A') ? 'BB' : 'AA');
  assert.throws(() => withKey(KEY, () => unseal(tampered)));
  assert.throws(() => withKey('z'.repeat(40), () => unseal(sealed)));
  assert.throws(() => withKey('short', () => seal('x')), /32 characters/);
});
