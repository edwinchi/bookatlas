import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Encryption of authors' payout details at rest (security review 2026-12-09, owner decision): IBANs, tax ids, mobile
 * money numbers and US/Canadian bank accounts are stored sealed with AES-256-GCM, so a leaked database key or backup
 * does not reveal them. The key is PAYOUT_ENCRYPTION_KEY (at least 32 characters). Losing it makes the sealed details
 * unreadable: authors would then enter them again.
 *
 * Rows saved before the key was set stay readable as plain text and are sealed the next time they are read. Without
 * the key, details are saved as before (plain text) so payouts keep working while the key is being set up.
 */
const PREFIX = 'enc:v1:';

function key(): Buffer | null {
  const k = process.env.PAYOUT_ENCRYPTION_KEY?.trim();
  if (!k) return null;
  if (k.length < 32) throw new Error('PAYOUT_ENCRYPTION_KEY must be at least 32 characters.');
  return createHash('sha256').update(`bookatlas-payout-details-v1:${k}`).digest();
}

export const payoutEncryptionConfigured = () => !!process.env.PAYOUT_ENCRYPTION_KEY?.trim();
export const isSealed = (v: unknown): v is string => typeof v === 'string' && v.startsWith(PREFIX);

/** Seals a value; empty values, already sealed values and values without a configured key are returned as they are. */
export function seal<T extends string | null | undefined>(value: T): T | string {
  if (!value || isSealed(value)) return value;
  const k = key();
  if (!k) return value;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return PREFIX + [iv, cipher.getAuthTag(), body].map((b) => b.toString('base64url')).join('.');
}

/** Opens a sealed value; plain values (saved before encryption) are returned as they are. */
export function unseal<T extends string | null | undefined>(value: T): T | string {
  if (!isSealed(value)) return value;
  const k = key();
  if (!k) throw new Error('PAYOUT_ENCRYPTION_KEY is needed to read the encrypted payout details.');
  const [iv, tag, body] = value.slice(PREFIX.length).split('.').map((s) => Buffer.from(s, 'base64url'));
  if (!iv || !tag || !body) throw new Error('Encrypted payout details are damaged.');
  const decipher = createDecipheriv('aes-256-gcm', k, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
}

/** A JSON object (the Wise account) is sealed as one string, stored in its jsonb column as a JSON string. */
export const sealJson = <T>(value: T | null): T | string | null => {
  if (value == null) return null;
  const sealed = seal(JSON.stringify(value));
  return isSealed(sealed) ? sealed : value;
};
export const unsealJson = <T>(value: T | string | null | undefined): T | null => {
  if (value == null) return null;
  return isSealed(value) ? (JSON.parse(unseal(value) as string) as T) : (value as T);
};
