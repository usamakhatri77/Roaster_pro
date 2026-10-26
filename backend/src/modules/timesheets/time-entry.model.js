import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/**
 * The workflow: open (on the clock) → submitted (at clock-out) → approved | queried (manager)
 * → processed (payroll locks it for the pay run). A queried entry goes back to the manager
 * once they approve it.
 */
export const ENTRY_STATUSES = ['open', 'submitted', 'approved', 'queried', 'processed'];

/**
 * Where a clock event happened. Captured only at clock-in and clock-out — never continuously
 * (privacy: see docs/architecture.md → Geofencing).
 */
const clockEventSchema = new mongoose.Schema(
  {
    at: { type: Date, required: true },
    lat: Number,
    lng: Number,
    accuracyM: Number,
    /** Distance from the outlet's geofence centre. */
    distanceM: Number,
    ip: String,
    /** How the location was verified: gps, ip (trusted network), or none (fence off / failed). */
    method: { type: String, enum: ['gps', 'ip', 'none'] },
    insideFence: Boolean,
  },
  { _id: false },
);

const timeEntrySchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true },
    employee: { type: ObjectId, ref: 'User', required: true },
    outlet: { type: ObjectId, ref: 'Outlet', required: true },
    /** The rostered shift this entry is for. Empty = unrostered. */
    shift: { type: ObjectId, ref: 'Shift', default: null },
    /** Local date of the clock-in, for filtering by pay period. */
    date: { type: String, required: true },
    clockIn: { type: clockEventSchema, required: true },
    clockOut: { type: clockEventSchema, default: null },
    breaks: [{ _id: false, start: { type: Date, required: true }, end: Date }],
    status: { type: String, enum: ENTRY_STATUSES, default: 'open' },
    /** e.g. late_start, unrostered, outside_fence_in, outside_fence_out, ip_verified */
    flags: { type: [String], default: [] },

    // Calculated at clock-out (and on edits) so a pay run is reproducible.
    hours: { type: mongoose.Schema.Types.Mixed, default: null },
    paidHours: { type: Number, default: 0 },
    breakMinutes: { type: Number, default: 0 },
    weightedHours: { type: Number, default: 0 },
    rosteredHours: { type: Number, default: null },
    /** Minutes after (+) or before (−) the rostered start. */
    startVarianceMinutes: { type: Number, default: null },

    note: { type: String, trim: true, maxlength: 300, default: '' },
    managerNote: { type: String, trim: true, maxlength: 300, default: '' },
    reviewedBy: { type: ObjectId, ref: 'User' },
    reviewedAt: Date,
    processedBy: { type: ObjectId, ref: 'User' },
    processedAt: Date,
  },
  { timestamps: true },
);

timeEntrySchema.index({ company: 1, date: 1 });
timeEntrySchema.index({ employee: 1, date: 1 });
// At most one open entry per employee.
timeEntrySchema.index({ employee: 1 }, { unique: true, partialFilterExpression: { status: 'open' } });

export const TimeEntry = mongoose.model('TimeEntry', timeEntrySchema);
