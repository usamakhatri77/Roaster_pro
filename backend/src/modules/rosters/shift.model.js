import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const hhmm = { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ };

export const SHIFT_TYPES = ['standard', 'on_call'];

/** The fields that make up "what the employee sees". Publishing copies them into `live`. */
export const PLACEMENT_KEYS = ['employee', 'outlet', 'date', 'start', 'end', 'position', 'type'];

const placement = {
  /** Empty = open shift, up for grabs. */
  employee: { type: ObjectId, ref: 'User', default: null },
  outlet: { type: ObjectId, ref: 'Outlet', required: true },
  /** Local date the shift starts, 'YYYY-MM-DD'. */
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  /** Local times. `end` <= `start` means the shift finishes the next day. */
  start: hhmm,
  end: hhmm,
  /** Position needed, e.g. "Barista". */
  position: { type: String, trim: true, default: '' },
  type: { type: String, enum: SHIFT_TYPES, default: 'standard' },
};

/**
 * One shift. Managers edit the top-level (draft) fields; employees only ever see `live`,
 * the copy made at the last publish. So editing a published roster never changes what staff
 * see until the manager publishes again.
 *
 *   live === null           → new, never published
 *   live differs from draft → changed since publishing
 *   deletedAt set           → removed; disappears for staff on the next publish
 */
const shiftSchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true },
    ...placement,
    notes: { type: String, trim: true, maxlength: 300, default: '' },
    live: { type: new mongoose.Schema(placement, { _id: false }), default: null },
    publishedAt: Date,
    deletedAt: Date,
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

shiftSchema.index({ company: 1, date: 1 });
shiftSchema.index({ company: 1, 'live.employee': 1, 'live.date': 1 });

/** True when staff would see something different after publishing. */
shiftSchema.methods.hasUnpublishedChanges = function hasUnpublishedChanges() {
  if (this.deletedAt || !this.live) return true;
  return PLACEMENT_KEYS.some((k) => String(this.live[k] ?? '') !== String(this[k] ?? ''));
};

/** Makes the current draft what staff see. */
shiftSchema.methods.publish = function publish(at = new Date()) {
  this.live = Object.fromEntries(PLACEMENT_KEYS.map((k) => [k, this[k]]));
  this.publishedAt = at;
};

export const Shift = mongoose.model('Shift', shiftSchema);
