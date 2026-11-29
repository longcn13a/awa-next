import * as argon2 from 'argon2';
import { createHmac, timingSafeEqual } from 'node:crypto';
import * as CryptoJS from 'crypto-js';

const options = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function legacyFingerprint(encrypted: string, secret: string): string {
  return createHmac('sha256', secret).update('awa-password-migration\0').update(encrypted).digest('hex');
}

export async function verifyPassword(password: string, encrypted: string, hash: string | null, fingerprint: string | null, secret: string): Promise<{ valid: boolean; upgrade: boolean }> {
  if (hash && fingerprint === legacyFingerprint(encrypted, secret)) {
    try { return { valid: hash.startsWith('$argon2id$') && await argon2.verify(hash, password), upgrade: false }; }
    catch { return { valid: false, upgrade: false }; }
  }
  try {
    const decoded = CryptoJS.AES.decrypt(encrypted, secret + '@$!4#').toString(CryptoJS.enc.Utf8);
    const left = Buffer.from(decoded);
    const right = Buffer.from(password);
    return { valid: left.length === right.length && timingSafeEqual(left, right), upgrade: true };
  } catch { return { valid: false, upgrade: false }; }
}

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, options);
}
