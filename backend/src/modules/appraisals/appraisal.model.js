import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/**
 * self_assessment (employee rates themselves in the portal) → review (reviewer scores) → signed
 * (reviewer signs: score, band and bonus are locked) → acknowledged (employee signs in the portal).
 */
export const APPRAISAL_STATUSES = ['self_assessment', 'review', 'signed', 'acknowledged'];

const kpiSchema = new mongoose.Schema(
  { key: String, label: String, weight: Number, self: { type: Number, min: 1, max: 5, default: null }, score: { type: Number, min: 1, max: 5, default: null } },
  { _id: false },
);

const appraisalSchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true },
    employee: { type: ObjectId, ref: 'User', required: true },
    reviewer: { type: ObjectId, ref: 'User', required: true },
    /** e.g. "H2 FY26". */
    cycle: { type: String, required: true, trim: true },
    status: { type: String, enum: APPRAISAL_STATUSES, default: 'self_assessment' },
    kpis: [kpiSchema],
    employeeComment: { type: String, trim: true, maxlength: 1000, default: '' },
    reviewerComment: { type: String, trim: true, maxlength: 1000, default: '' },
    selfSubmittedAt: Date,
    // Locked when signed.
    overall: Number,
    band: String,
    bonusMultiplier: { type: Number, default: 1 },
    signedAt: Date,
    acknowledgedAt: Date,
    pip: {
      active: { type: Boolean, default: false },
      startedAt: Date,
      weeks: Number,
      notes: { type: String, trim: true, maxlength: 1000, default: '' },
    },
    /** The pay run that paid the bonus (see payroll.service.js). */
    bonusPaidRun: { type: ObjectId, ref: 'PayRun', default: null },
  },
  { timestamps: true },
);

appraisalSchema.index({ company: 1, employee: 1, createdAt: -1 });

export const Appraisal = mongoose.model('Appraisal', appraisalSchema);
