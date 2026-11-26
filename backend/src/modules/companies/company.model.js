import mongoose from 'mongoose';

/** A workplace. Employees log in with its `slug` (the "company identifier"). */
const companySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    // Short line shown under the name on the employee login screen, e.g. "5 outlets · Sydney".
    meta: { type: String, default: '' },
    // IANA zone rosters and clock events are interpreted in, e.g. "Australia/Sydney".
    timeZone: { type: String, default: 'Australia/Sydney' },
    abn: { type: String, trim: true, default: '' },
    /** Planned wage spend per week, shown against actual cost on the dashboard. 0 = no budget. */
    weeklyWageBudget: { type: Number, default: 0, min: 0 },
    payroll: {
      /** First day (a Monday) of any pay period — periods repeat every fortnight from here. */
      periodStart: { type: String, default: '' },
      /** The account wages are paid from, for the ABA file. */
      bank: {
        accountName: { type: String, trim: true, default: '' },
        bsb: { type: String, trim: true, default: '' },
        /** Plaintext kept for backward compatibility — new installs should use accountNumberEncrypted. */
        accountNumber: { type: String, trim: true, default: '' },
        /** AES-encrypted account number. Used in preference to plaintext when present. */
        accountNumberEncrypted: { type: String, select: false, default: '' },
        last4: { type: String, default: '' },
        /** Three-letter APCA bank code, e.g. CBA, WBC, NAB, ANZ. */
        bankCode: { type: String, trim: true, uppercase: true, default: '' },
        /** Six-digit APCA user identification number issued by the bank. */
        apcaId: { type: String, trim: true, default: '' },
      },
    },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    // Public shape — this travels with every session (/api/auth/me), employees included.
    // Admin-only settings go through presentCompanySettings().
    toJSON: {
      transform: (_doc, ret) => ({ id: String(ret._id), name: ret.name, slug: ret.slug, meta: ret.meta, timeZone: ret.timeZone }),
    },
  },
);

export const Company = mongoose.model('Company', companySchema);

/** Everything an admin edits on the settings screen. */
export function presentCompanySettings(c, { decryptedAccountNumber } = {}) {
  const bank = c.payroll?.bank ?? {};
  return {
    ...c.toJSON(),
    abn: c.abn ?? '',
    weeklyWageBudget: c.weeklyWageBudget ?? 0,
    payroll: {
      periodStart: c.payroll?.periodStart ?? '',
      bank: {
        accountName: bank.accountName ?? '',
        bsb: bank.bsb ?? '',
        accountNumber: decryptedAccountNumber || bank.accountNumber || '',
        last4: bank.last4 || '',
        bankCode: bank.bankCode ?? '',
        apcaId: bank.apcaId ?? '',
      },
    },
  };
}
