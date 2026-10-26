import { WORKFORCE_POLICY } from '../../config/workforce.policy.js';
import { distanceMetres, formatDistance, ipMatches } from '../../lib/geo.js';
import { GeoAlert } from './geo-alert.model.js';

/**
 * Decides whether a clock event happened at the outlet. Pure.
 *
 * 1. Fence disabled (or no centre set) → allowed, method "none".
 * 2. A GPS fix at least as accurate as `maxAccuracyM` decides: inside when the fix's circle of
 *    uncertainty touches the fence (distance − accuracy ≤ radius).
 * 3. Otherwise (no fix, or too inaccurate) the request IP must match the outlet's trusted
 *    networks — the secondary check.
 *
 * Positions come from the browser and can be spoofed by a determined user; the IP check and the
 * manager's timesheet review are the backstops.
 *
 * @param {object} p
 * @param {object} p.outlet                      Outlet document or plain object
 * @param {{ lat: number, lng: number, accuracy?: number } | null} p.position
 * @param {string} [p.ip]
 * @returns {{ ok: boolean, method: 'gps'|'ip'|'none', distanceM?: number, accuracyM?: number, reason: string }}
 */
export function verifyLocation({ outlet, position, ip }, policy = WORKFORCE_POLICY) {
  const fence = outlet.geofence ?? {};
  if (!fence.enabled || fence.lat == null || fence.lng == null) {
    return { ok: true, method: 'none', reason: 'Location checks are off for this outlet.' };
  }
  const ipOk = ipMatches(ip, outlet.allowedIps);
  const distanceM = position ? Math.round(distanceMetres(position, fence)) : undefined;
  const accuracyM = position ? Math.round(position.accuracy ?? 0) : undefined;

  if (position && accuracyM <= policy.geofence.maxAccuracyM) {
    const ok = distanceM - accuracyM <= fence.radiusM;
    return {
      ok,
      method: 'gps',
      distanceM,
      accuracyM,
      reason: ok ? `Verified on site at ${outlet.name}.` : `You're ${formatDistance(distanceM)} from ${outlet.name}.`,
    };
  }
  if (ipOk) return { ok: true, method: 'ip', distanceM, accuracyM, reason: `Verified on the ${outlet.name} network.` };
  return {
    ok: false,
    method: 'none',
    distanceM,
    accuracyM,
    reason: position
      ? `Your location is too imprecise (±${formatDistance(accuracyM)}) and you're not on the ${outlet.name} network.`
      : `We couldn't get your location and you're not on the ${outlet.name} network. Allow location access and try again.`,
  };
}

/** Records a geofence alert for managers. */
export function raiseGeoAlert({ company, employee, outlet, kind, date, check, ip, timeEntry }) {
  return GeoAlert.create({
    company,
    employee,
    outlet,
    kind,
    date,
    distanceM: check.distanceM,
    accuracyM: check.accuracyM,
    ip,
    reason: check.reason,
    timeEntry,
  });
}

/** Alerts between two local dates (inclusive), newest first, with names filled in. */
export function listGeoAlerts(company, { from, to, limit = 100 }) {
  return GeoAlert.find({ company, date: { $gte: from, $lte: to } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('employee', 'firstName lastName')
    .populate('outlet', 'name code')
    .lean()
    .then((rows) =>
      rows.map((a) => ({
        id: String(a._id),
        kind: a.kind,
        date: a.date,
        at: a.createdAt,
        employee: a.employee && { id: String(a.employee._id), name: `${a.employee.firstName} ${a.employee.lastName}` },
        outlet: a.outlet && { id: String(a.outlet._id), name: a.outlet.name },
        distanceM: a.distanceM,
        accuracyM: a.accuracyM,
        reason: a.reason,
      })),
    );
}
