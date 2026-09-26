import mongoose from 'mongoose';

/** Add a new purpose here to get expiring, single-use tokens for it for free. */
export const TOKEN_TYPES = ['email_verify', 'password_reset', 'mfa'];

const tokenSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: TOKEN_TYPES, required: true },
    hash: { type: String, required: true, index: true },
    attempts: { type: Number, default: 0 },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    // MongoDB deletes the document automatically once this date passes.
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true },
);

export const Token = mongoose.model('Token', tokenSchema);
