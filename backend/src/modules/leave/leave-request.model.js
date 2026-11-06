import mongoose from 'mongoose';
import { HR_POLICY } from '../../config/hr.policy.js';

const { ObjectId } = mongoose.Schema.Types;

export const LEAVE_TYPES = Object.keys(HR_POLICY.leave.types);
export const LEAVE_STATUSES = ['pending', 'approved', 'declined', 'cancelled'];

/**
 * A leave request: pending → approved | declined (manager / HR), or cancelled by the employee
 * while pending. Approving deducts the hours from the balance and unassigns the employee's shifts
 * in the range, so roster slots are blocked automatically. Paid leave is paid by the pay run whose
 * period contains each day (`days`).
 */
const leaveRequestSchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true },
    employee: { type: ObjectId, ref: 'User', required: true },
    type: { type: String, enum: LEAVE_TYPES, required: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    /** Hours per day, worked out when requested (rostered hours, or a standard day). */
    days: [{ _id: false, date: String, hours: Number }],
    hours: { type: Number, required: true },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    status: { type: String, enum: LEAVE_STATUSES, default: 'pending' },
    managerNote: { type: String, trim: true, maxlength: 300, default: '' },
    decidedBy: { type: ObjectId, ref: 'User' },
    decidedAt: Date,
  },
  { timestamps: true },
);

leaveRequestSchema.index({ company: 1, status: 1, from: 1 });
leaveRequestSchema.index({ employee: 1, from: 1 });

export const LeaveRequest = mongoose.model('LeaveRequest', leaveRequestSchema);
