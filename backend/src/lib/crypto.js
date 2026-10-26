import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 12;

export const hashSecret = (plain) => bcrypt.hash(plain, BCRYPT_ROUNDS);
export const compareSecret = (plain, hash) => (hash ? bcrypt.compare(plain, hash) : Promise.resolve(false));

/** URL-safe random token, e.g. for email verification and password reset links. */
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

/** Zero-padded numeric one-time code, e.g. "048213". */
export const randomOtp = (digits = 6) => String(crypto.randomInt(0, 10 ** digits)).padStart(digits, '0');

/** Tokens are stored hashed so a database leak doesn't leak working links. */
export const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * AES-256-GCM field encryption for data that must be readable later (TFN).
 * Output format: `iv.tag.ciphertext`, each part base64url.
 */
export function createCipher(hexKey) {
  const key = Buffer.from(hexKey, 'hex');

  return {
    encrypt(plain) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
      return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
    },
    decrypt(payload) {
      const [iv, tag, data] = payload.split('.').map((p) => Buffer.from(p, 'base64url'));
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    },
  };
}
