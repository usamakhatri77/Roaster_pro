import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/**
 * Employee requests that change a published shift. All need a manager's approval.
 *   swap    — give my shift to `target` (a colleague)
 *   release — give my shift back; it becomes an open shift
 *   claim   — take an open shift from the marketplace
 */
export const REQUEST_TYPES = ['swap', 'release', 'claim'];
export const REQUEST_STATUSES = ['pending', 'approved', 'declined', 'cancelled'];

const shiftRequestSchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true },
    type: { type: String, enum: REQUEST_TYPES, required: true },
    shift: { type: ObjectId, ref: 'Shift', required: true },
    requester: { type: ObjectId, ref: 'User', required: true },
    target: { type: ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    status: { type: String, enum: REQUEST_STATUSES, default: 'pending' },
    decidedBy: { type: ObjectId, ref: 'User' },
    decidedAt: Date,
    decisionNote: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true },
);

shiftRequestSchema.index({ company: 1, status: 1 });
shiftRequestSchema.index({ requester: 1, createdAt: -1 });

export const ShiftRequest = mongoose.model('ShiftRequest', shiftRequestSchema);
