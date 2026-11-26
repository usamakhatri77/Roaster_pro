import mongoose from 'mongoose';

const { ObjectId, Mixed } = mongoose.Schema.Types;

export const PAY_RUN_STATUSES = ['draft', 'approved', 'completed'];

const lineSchema = new mongoose.Schema(
  { key: String, kind: { type: String, enum: ['earning', 'leave', 'bonus'] }, label: String, hours: Number, rate: Number, multiplier: Number, amount: Number },
  { _id: false },
);
const money4 = { gross: Number, payg: Number, hecsHelp: Number, super: Number, net: Number };

/**
 * One employee's pay in a run — this is their payslip. Everything is a snapshot taken when the run
 * was calculated (name, rate, bank, fund) so a payslip never changes after the fact.
 */
const itemSchema = new mongoose.Schema({
  employee: { type: ObjectId, ref: 'User', required: true },
  name: String,
  employeeId: String,
  position: String,
  outlet: String,
  employmentType: String,
  rate: Number,
  hasTfn: Boolean,
  lines: [lineSchema],
  ordinaryHours: Number,
  penaltyHours: Number,
  overtimeHours: Number,
  leaveHours: Number,
  ...money4,
  ote: Number,
  accrual: { annual: Number, personal: Number, longService: Number },
  /** Balances after this run's accrual (filled in on approval). */
  balances: { annual: Number, personal: Number, longService: Number },
  bank: { accountName: String, bsb: String, last4: String },
  superFund: String,
  ytd: money4,
  appraisal: { type: ObjectId, ref: 'Appraisal', default: null },
  sentAt: Date,
});

/**
 * A fortnightly pay run: draft (calculated, can be recalculated or discarded) → approved (locked:
 * timesheets processed, leave accrued, bonuses paid) → completed (ABA generated and STP lodged,
 * payslips published to employees).
 */
const payRunSchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true },
    periodStart: { type: String, required: true },
    periodEnd: { type: String, required: true },
    payDate: { type: String, required: true },
    status: { type: String, enum: PAY_RUN_STATUSES, default: 'draft' },
    items: [itemSchema],
    totals: { ...money4, ordinaryHours: Number, penaltyHours: Number, overtimeHours: Number, leaveHours: Number, employees: Number },
    entryIds: [{ type: ObjectId, ref: 'TimeEntry' }],
    calculatedAt: Date,
    calculatedBy: { type: ObjectId, ref: 'User' },
    approvedAt: Date,
    approvedBy: { type: ObjectId, ref: 'User' },
    aba: { fileName: String, content: String, records: Number, totalCents: Number, generatedAt: Date },
    stp: { receipt: String, mode: String, status: String, submittedAt: Date, event: Mixed },
    completedAt: Date,
  },
  { timestamps: true },
);

payRunSchema.index({ company: 1, periodStart: 1 }, { unique: true });
payRunSchema.index({ 'items._id': 1 });
payRunSchema.index({ 'items.employee': 1, status: 1 });

export const PayRun = mongoose.model('PayRun', payRunSchema);
