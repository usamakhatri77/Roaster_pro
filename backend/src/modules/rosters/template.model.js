import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/**
 * A reusable roster pattern. Shifts are stored relative to the first day of the period
 * (`dayOffset` 0 = that Monday), so a template can be applied to any week.
 */
const templateSchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    days: { type: Number, required: true },
    shifts: [
      {
        _id: false,
        dayOffset: { type: Number, required: true },
        employee: { type: ObjectId, ref: 'User', default: null },
        outlet: { type: ObjectId, ref: 'Outlet', required: true },
        start: String,
        end: String,
        position: String,
        // `{ type: String }` — a bare `type: String` would make mongoose read this whole object as a type.
        type: { type: String },
      },
    ],
    createdBy: { type: ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => ({ id: String(ret._id), name: ret.name, days: ret.days, shiftCount: ret.shifts.length, createdAt: ret.createdAt }),
    },
  },
);

export const RosterTemplate = mongoose.model('RosterTemplate', templateSchema);
