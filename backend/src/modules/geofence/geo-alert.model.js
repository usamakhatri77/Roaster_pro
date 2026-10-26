import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/**
 *   clock_in_blocked   — tried to clock in outside the fence (or unverifiable) and was refused
 *   clock_in_outside   — clocked in outside the fence while enforcement is off
 *   clock_out_outside  — clocked out outside the fence (never blocked)
 */
export const GEO_ALERT_KINDS = ['clock_in_blocked', 'clock_in_outside', 'clock_out_outside'];

const geoAlertSchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true },
    employee: { type: ObjectId, ref: 'User', required: true },
    outlet: { type: ObjectId, ref: 'Outlet', required: true },
    kind: { type: String, enum: GEO_ALERT_KINDS, required: true },
    /** Local date, for filtering. */
    date: { type: String, required: true },
    distanceM: Number,
    accuracyM: Number,
    ip: String,
    reason: String,
    timeEntry: { type: ObjectId, ref: 'TimeEntry' },
  },
  { timestamps: true },
);

geoAlertSchema.index({ company: 1, date: -1 });

export const GeoAlert = mongoose.model('GeoAlert', geoAlertSchema);
