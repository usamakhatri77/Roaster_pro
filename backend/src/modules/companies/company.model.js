import mongoose from 'mongoose';

/** A workplace. Employees sign in with its `slug` (the "company identifier"). */
const companySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    // Short line shown under the name on the employee sign-in screen, e.g. "5 outlets · Sydney".
    meta: { type: String, default: '' },
    // IANA zone rosters and clock events are interpreted in, e.g. "Australia/Sydney".
    timeZone: { type: String, default: 'Australia/Sydney' },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => ({ id: String(ret._id), name: ret.name, slug: ret.slug, meta: ret.meta, timeZone: ret.timeZone }),
    },
  },
);

export const Company = mongoose.model('Company', companySchema);
