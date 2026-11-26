import mongoose from 'mongoose';
import { AUTH_POLICY } from '../../config/auth.policy.js';

export const ROLES = ['admin', 'hr', 'payroll', 'manager', 'employee'];
export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'casual'];
export const SHIFT_TIMES = ['morning', 'midday', 'evening'];

const hhmm = { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ };

/** A weekly window the employee can work: day 0 = Monday. No windows at all = available any time. */
const availabilitySchema = new mongoose.Schema(
  {
    day: { type: Number, min: 0, max: 6, required: true },
    start: { ...hhmm, required: true },
    end: { ...hhmm, required: true },
  },
  { _id: false },
);

/**
 * One collection for everybody who can log in.
 * - Staff log in with `email` + `passwordHash`.
 * - Employees log in with `company` + `employeeId` + `pinHash`.
 * Secret fields are `select: false`; ask for them explicitly with `.select('+passwordHash')`.
 */
const userSchema = new mongoose.Schema(
  {
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    role: { type: String, enum: ROLES, default: 'employee' },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
    employeeId: { type: String, trim: true, uppercase: true },

    passwordHash: { type: String, select: false },
    pinHash: { type: String, select: false },

    phone: String,
    address: String,
    website: String,
    tfnEncrypted: { type: String, select: false },

    emailVerifiedAt: Date,
    termsAcceptedAt: Date,
    mfaEnabled: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },

    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    // Bumped on password reset — every session signed with an older version stops working.
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: Date,

    // --- Workforce profile (employees; staff leave these empty) ---
    outlet: { type: mongoose.Schema.Types.ObjectId, ref: 'Outlet' },
    /** Job title, e.g. "Barista". Not to be confused with `role` (access level). */
    position: { type: String, trim: true },
    /** Positions this person can cover, used by auto-scheduling. Their own position always counts. */
    skills: { type: [String], default: [] },
    employmentType: { type: String, enum: EMPLOYMENT_TYPES },
    /** Base hourly rate in AUD. */
    baseRate: Number,
    dateOfBirth: Date,
    /** Weekly paid-hour limits. Empty = the policy default (see workforce.policy.js). */
    minWeeklyHours: Number,
    maxWeeklyHours: Number,
    availability: { type: [availabilitySchema], default: [] },
    preferences: {
      outlets: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Outlet' }],
      times: [{ type: String, enum: SHIFT_TIMES }],
      notes: { type: String, maxlength: 500 },
    },
    emergencyContact: { name: String, phone: String, relationship: String },

    // --- HR & payroll profile (Modules 05–13) ---
    /** First day of employment, 'YYYY-MM-DD'. */
    startDate: String,
    /** Scale 2 (true) or scale 1 PAYG withholding. Only meaningful with a TFN on file. */
    taxFreeThreshold: { type: Boolean, default: true },
    /** True when the employee has a HECS/HELP or similar student loan debt — extra withholding applies. */
    hasHecsHelp: { type: Boolean, default: false },
    /** Where wages go. The account number is AES-encrypted; `last4` is kept for display. */
    bankAccount: {
      accountName: String,
      bsb: String,
      accountNumberEncrypted: { type: String, select: false },
      last4: String,
    },
    /** Split bank accounts — when present, wages are split across these accounts. */
    bankAccounts: [{
      accountName: String,
      bsb: String,
      accountNumberEncrypted: { type: String, select: false },
      last4: String,
      splitType: { type: String, enum: ['percentage', 'fixed', 'remainder'], default: 'remainder' },
      splitValue: { type: Number, default: 100 },
      isPrimary: { type: Boolean, default: true },
    }],
    superFund: { name: String, usi: String, memberNumber: String },
    workRights: {
      status: { type: String, enum: ['pending', 'verified'], default: 'pending' },
      note: String,
      verifiedAt: Date,
    },
    /** Accrued, untaken leave in hours. Pay runs add to these; approved leave subtracts. */
    leaveBalances: {
      annual: { type: Number, default: 0 },
      personal: { type: Number, default: 0 },
      longService: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = String(ret._id);
        for (const key of ['_id', '__v', 'passwordHash', 'pinHash', 'tfnEncrypted', 'tokenVersion', 'failedLoginAttempts', 'lockUntil', 'bankAccount', 'superFund', 'leaveBalances', 'taxFreeThreshold', 'workRights']) {
          delete ret[key];
        }
        return ret;
      },
    },
  },
);

userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
userSchema.index(
  { company: 1, employeeId: 1 },
  { unique: true, partialFilterExpression: { employeeId: { $type: 'string' } } },
);

userSchema.virtual('fullName').get(function fullName() {
  return `${this.firstName} ${this.lastName}`;
});

/** Age in whole years on a 'YYYY-MM-DD' date, or null without a date of birth. */
userSchema.methods.ageOn = function ageOn(date) {
  if (!this.dateOfBirth) return null;
  const dob = this.dateOfBirth.toISOString().slice(0, 10);
  const years = Number(date.slice(0, 4)) - Number(dob.slice(0, 4));
  return date.slice(5) < dob.slice(5) ? years - 1 : years;
};

userSchema.methods.isLocked = function isLocked() {
  return Boolean(this.lockUntil && this.lockUntil > new Date());
};

/** Counts a failed login and locks the account once the policy limit is reached. */
userSchema.methods.registerFailedAttempt = function registerFailedAttempt() {
  this.failedLoginAttempts = (this.failedLoginAttempts ?? 0) + 1;
  if (this.failedLoginAttempts >= AUTH_POLICY.maxFailedAttempts) {
    this.failedLoginAttempts = 0;
    this.lockUntil = new Date(Date.now() + AUTH_POLICY.lockMinutes * 60_000);
  }
  return this.save();
};

userSchema.methods.markSignedIn = function markSignedIn() {
  this.failedLoginAttempts = 0;
  this.lockUntil = undefined;
  this.lastLoginAt = new Date();
  return this.save();
};

export const User = mongoose.model('User', userSchema);
