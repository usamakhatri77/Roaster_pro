import mongoose from 'mongoose';
import { WORKFORCE_POLICY } from '../../config/workforce.policy.js';

/**
 * A physical site employees work at. Owns the geofence used to verify clock events:
 * a circle (`lat`, `lng`, `radiusM`) plus optional trusted networks (`allowedIps`) that
 * act as a fallback when GPS is unavailable or too inaccurate.
 */
const outletSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    /** Short label for dense views, e.g. "Syd CBD". */
    code: { type: String, trim: true },
    address: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: 'NSW' },
    geofence: {
      enabled: { type: Boolean, default: true },
      lat: Number,
      lng: Number,
      radiusM: { type: Number, default: WORKFORCE_POLICY.geofence.defaultRadiusM, min: 25, max: 5000 },
    },
    /** Exact IPs or IPv4 CIDR ranges of the outlet's network, e.g. "203.0.113.0/24". */
    allowedIps: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => ({
        id: String(ret._id),
        name: ret.name,
        code: ret.code || ret.name,
        address: ret.address,
        state: ret.state,
        geofence: ret.geofence,
        allowedIps: ret.allowedIps,
      }),
    },
  },
);

export const Outlet = mongoose.model('Outlet', outletSchema);
