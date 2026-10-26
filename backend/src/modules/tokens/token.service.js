import mongoose from 'mongoose';
import { Token } from './token.model.js';
import { randomOtp, randomToken, safeEqual, sha256 } from '../../lib/crypto.js';

/**
 * Issues a single-use token. Any earlier token of the same type for this user is revoked,
 * so only the most recent email link / code works.
 *
 * @param {object} opts
 * @param {'link'|'otp'} [opts.format] link = long URL-safe string, otp = 6-digit code
 * @returns {Promise<{ raw: string, doc: import('mongoose').Document }>} `raw` is never stored.
 */
export async function issueToken(userId, type, { ttlMs, format = 'link', meta = {} }) {
  await Token.deleteMany({ user: userId, type });
  const raw = format === 'otp' ? randomOtp() : randomToken();
  const doc = await Token.create({ user: userId, type, hash: sha256(raw), meta, expiresAt: new Date(Date.now() + ttlMs) });
  return { raw, doc };
}

/** Finds and deletes a link token in one step. Returns null when invalid or expired. */
export function consumeToken(type, raw) {
  return Token.findOneAndDelete({ type, hash: sha256(raw), expiresAt: { $gt: new Date() } });
}

/** Finds the latest token of a type for a user (used for resend cooldowns). */
export function latestToken(userId, type) {
  return Token.findOne({ user: userId, type }).sort({ createdAt: -1 });
}

/** Looks up an OTP challenge by id. Returns null when unknown or expired. */
export function findChallenge(id, type) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Token.findOne({ _id: id, type, expiresAt: { $gt: new Date() } });
}

export const tokenMatches = (doc, raw) => safeEqual(doc.hash, sha256(raw));
