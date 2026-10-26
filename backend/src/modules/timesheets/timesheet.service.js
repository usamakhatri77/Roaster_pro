import { WORKFORCE_POLICY } from '../../config/workforce.policy.js';
import { AppError } from '../../lib/errors.js';
import { formatDistance } from '../../lib/geo.js';
import { HOUR_CATEGORIES, classifyHours, sumHours } from '../../lib/hours.js';
import { addDays, localParts, mondayOf, toHHMM, toMinutes, zonedInstant } from '../../lib/time.js';
import { listEmployeeDocs, timeZoneOf } from '../employees/employee.service.js';
import { raiseGeoAlert, verifyLocation } from '../geofence/geofence.service.js';
import { GeoAlert } from '../geofence/geo-alert.model.js';
import { notify, notifyManagers } from '../notifications/notification.service.js';
import { Outlet } from '../outlets/outlet.model.js';
import { plannedHours } from '../rosters/roster.service.js';
import { shiftSpan } from '../rosters/roster.rules.js';
import { Shift } from '../rosters/shift.model.js';
import { TimeEntry } from './time-entry.model.js';

const P = WORKFORCE_POLICY;
const MINUTE = 60_000;
const round2 = (n) => Math.round(n * 100) / 100;
const idOf = (v) => (v ? String(v._id ?? v) : null);
const nameOf = (u) => (u ? `${u.firstName} ${u.lastName}` : '');

/** Flags a manager has to look at individually — "Approve all clean" skips these entries. */
export const REVIEW_FLAGS = ['outside_fence_in', 'outside_fence_out', 'unrostered'];
export const isClean = (entry) => !entry.flags.some((f) => REVIEW_FLAGS.includes(f));

/** Real start / end instants of a published shift. */
function shiftWindow(live, timeZone) {
  const startAt = zonedInstant(live.date, toMinutes(live.start), timeZone);
  return { startAt, endAt: new Date(startAt.getTime() + shiftSpan(live).minutes * MINUTE) };
}

function clockEvent(at, position, ip, check) {
  return {
    at,
    // ~1 m precision is plenty for a geofence and avoids storing more than needed.
    lat: position ? Math.round(position.lat * 1e5) / 1e5 : undefined,
    lng: position ? Math.round(position.lng * 1e5) / 1e5 : undefined,
    accuracyM: check.accuracyM,
    distanceM: check.distanceM,
    ip,
    method: check.method,
    insideFence: check.ok,
  };
}

/** Recalculates hours for a closed entry from its clock times, breaks and rostered shift. */
function calculate(entry, shift, timeZone) {
  const inAt = entry.clockIn.at.getTime();
  const outAt = entry.clockOut.at.getTime();
  const start = localParts(entry.clockIn.at, timeZone);
  const result = classifyHours({
    date: start.date,
    startMinute: start.minutes,
    minutes: (outAt - inAt) / MINUTE,
    breaks: entry.breaks.map((b) => [(b.start.getTime() - inAt) / MINUTE, ((b.end ?? entry.clockOut.at).getTime() - inAt) / MINUTE]),
  });
  entry.hours = result.hours;
  entry.paidHours = result.paidHours;
  entry.breakMinutes = result.breakMinutes;
  entry.weightedHours = result.weightedHours;
  entry.rosteredHours = shift?.live ? plannedHours(shift.live).paidHours : null;
}

/** Paid hours so far for an open entry (elapsed minus breaks taken). */
function elapsedHours(entry, now = new Date()) {
  const breakMs = entry.breaks.reduce((sum, b) => sum + ((b.end ?? now) - b.start), 0);
  return Math.max(0, (now - entry.clockIn.at - breakMs) / 3_600_000);
}

export function presentEntry(e, timeZone) {
  const local = (ev) => ev && { at: ev.at, time: toHHMM(localParts(ev.at, timeZone).minutes), method: ev.method, distanceM: ev.distanceM, insideFence: ev.insideFence };
  const open = e.status === 'open';
  const variance = !open && e.rosteredHours != null ? round2(e.paidHours - e.rosteredHours) : null;
  return {
    id: String(e._id),
    employee: e.employee?.firstName ? { id: idOf(e.employee), name: nameOf(e.employee), employeeId: e.employee.employeeId } : { id: idOf(e.employee) },
    outlet: e.outlet?.name ? { id: idOf(e.outlet), name: e.outlet.name, code: e.outlet.code || e.outlet.name } : { id: idOf(e.outlet) },
    date: e.date,
    shift: e.shift?.live ? { id: idOf(e.shift), date: e.shift.live.date, start: e.shift.live.start, end: e.shift.live.end } : null,
    clockIn: local(e.clockIn),
    clockOut: local(e.clockOut),
    onBreak: open && e.breaks.some((b) => !b.end),
    breakMinutes: open ? null : e.breakMinutes,
    status: e.status,
    flags: e.flags,
    clean: isClean(e),
    hours: e.hours,
    paidHours: open ? round2(elapsedHours(e)) : e.paidHours,
    rosteredHours: e.rosteredHours,
    varianceHours: variance,
    startVarianceMinutes: e.startVarianceMinutes,
    estimatedPay: e.employee?.baseRate != null ? round2(e.weightedHours * e.employee.baseRate) : null,
    note: e.note,
    managerNote: e.managerNote,
  };
}

const populateEntry = (q) => q.populate('employee', 'firstName lastName employeeId baseRate').populate('outlet', 'name code').populate('shift');

export function createTimesheetService() {
  /** The published shift to clock into now, or the next one later today. */
  async function currentShift(user, now, timeZone) {
    const today = localParts(now, timeZone).date;
    const shifts = await Shift.find({ company: user.company._id, 'live.employee': user._id, 'live.date': { $in: [addDays(today, -1), today] } });
    let upcoming = null;
    for (const shift of shifts) {
      const { startAt, endAt } = shiftWindow(shift.live, timeZone);
      if (now >= startAt - P.clock.earlyMinutes * MINUTE && now <= endAt) return { shift, startAt };
      if (now < startAt && shift.live.date === today && (!upcoming || startAt < upcoming.startAt)) upcoming = { shift, startAt };
    }
    return { upcoming };
  }

  async function openEntry(user) {
    const entry = await TimeEntry.findOne({ employee: user._id, status: 'open' });
    if (!entry) throw AppError.conflict('NOT_CLOCKED_IN', "You're not clocked in.");
    return entry;
  }

  /** Paid hours worked plus rostered hours still to come this week, and an overtime alert. */
  async function weekLoad(employee, timeZone, now = new Date()) {
    const monday = mondayOf(localParts(now, timeZone).date);
    const sunday = addDays(monday, 6);
    const [entries, shifts] = await Promise.all([
      TimeEntry.find({ employee: employee._id, date: { $gte: monday, $lte: sunday } }),
      Shift.find({ 'live.employee': employee._id, 'live.date': { $gte: monday, $lte: sunday } }),
    ]);
    const worked = entries.reduce((sum, e) => sum + (e.status === 'open' ? elapsedHours(e, now) : e.paidHours), 0);
    const workedShiftIds = new Set(entries.map((e) => idOf(e.shift)));
    const remaining = shifts
      .filter((s) => !workedShiftIds.has(String(s._id)) && shiftWindow(s.live, timeZone).startAt > now)
      .reduce((sum, s) => sum + plannedHours(s.live).paidHours, 0);
    const cap = employee.maxWeeklyHours ?? P.roster.weeklyMaxHours;
    const projected = round2(worked + remaining);
    let alert = null;
    if (projected > cap) alert = `Projected ${projected.toFixed(1)}h this week — ${(projected - cap).toFixed(1)}h over the ${cap}h cap.`;
    else if (projected >= P.pay.weeklyOvertimeAlertHours) alert = `Projected ${projected.toFixed(1)}h this week — close to the ${cap}h cap.`;
    return { from: monday, to: sunday, workedHours: round2(worked), remainingHours: round2(remaining), projectedHours: projected, capHours: cap, alert };
  }

  const service = {
    // --- Employee: clocking ---
    async clockStatus(user) {
      const timeZone = timeZoneOf(user);
      const now = new Date();
      const [entry, { shift, upcoming }, week] = await Promise.all([
        populateEntry(TimeEntry.findOne({ employee: user._id, status: 'open' })),
        currentShift(user, now, timeZone),
        weekLoad(user, timeZone, now),
      ]);
      const target = shift ?? upcoming?.shift ?? null;
      const outlet = target ? await Outlet.findById(target.live.outlet) : user.outlet ? await Outlet.findById(user.outlet) : null;
      return {
        entry: entry && presentEntry(entry, timeZone),
        shift: target && { id: String(target._id), date: target.live.date, start: target.live.start, end: target.live.end, position: target.live.position, canClockIn: Boolean(shift) },
        outlet: outlet && { id: String(outlet._id), name: outlet.name, geofence: outlet.geofence, requiresLocation: Boolean(outlet.geofence?.enabled && outlet.geofence.lat != null) },
        clockInOpensAt: upcoming && !shift ? toHHMM(localParts(new Date(upcoming.startAt - P.clock.earlyMinutes * MINUTE), timeZone).minutes) : null,
        week,
      };
    },

    async clockIn(user, { position = null, ip }) {
      const timeZone = timeZoneOf(user);
      const company = user.company._id;
      const now = new Date();
      if (await TimeEntry.exists({ employee: user._id, status: 'open' })) throw AppError.conflict('ALREADY_CLOCKED_IN', "You're already clocked in.");

      const { shift, startAt, upcoming } = await currentShift(user, now, timeZone);
      const flags = [];
      let outletId;
      if (shift) outletId = shift.live.outlet;
      else if (upcoming) {
        const opens = toHHMM(toMinutes(upcoming.shift.live.start) - P.clock.earlyMinutes);
        throw AppError.badRequest('TOO_EARLY', `Your shift starts at ${upcoming.shift.live.start}. You can clock in from ${opens}.`);
      } else if (P.clock.allowUnrostered && user.outlet) {
        outletId = user.outlet;
        flags.push('unrostered');
      } else throw AppError.badRequest('NO_SHIFT', "You don't have a shift to clock in to right now.");

      const outlet = await Outlet.findById(outletId);
      const check = verifyLocation({ outlet, position, ip });
      const today = localParts(now, timeZone).date;
      const alertBase = { company, employee: user._id, outlet: outlet._id, date: today, check, ip };

      if (!check.ok) {
        if (P.geofence.enforce) {
          await raiseGeoAlert({ ...alertBase, kind: 'clock_in_blocked' });
          await notifyManagers(company, {
            title: 'Geofence alert',
            body: `${nameOf(user)} tried to clock in ${check.distanceM != null ? `${formatDistance(check.distanceM)} from` : 'away from'} ${outlet.name}.`,
            link: '/timesheets',
          });
          throw AppError.forbidden(check.method === 'gps' ? 'OUTSIDE_GEOFENCE' : 'LOCATION_UNVERIFIED', `${check.reason} Clock in when you're on site.`);
        }
        flags.push('outside_fence_in');
      }
      if (check.method === 'ip') flags.push('ip_verified');

      const startVarianceMinutes = shift ? Math.round((now - startAt) / MINUTE) : null;
      if (startVarianceMinutes > P.clock.lateGraceMinutes) flags.push('late_start');

      const entry = await TimeEntry.create({
        company,
        employee: user._id,
        outlet: outlet._id,
        shift: shift?._id ?? null,
        date: today,
        clockIn: clockEvent(now, position, ip, check),
        flags,
        startVarianceMinutes,
      });
      if (!check.ok) await raiseGeoAlert({ ...alertBase, kind: 'clock_in_outside', timeEntry: entry._id });
      return { entry: presentEntry(await populateEntry(TimeEntry.findById(entry._id)), timeZone), location: check.reason };
    },

    async startBreak(user) {
      const entry = await openEntry(user);
      if (entry.breaks.some((b) => !b.end)) throw AppError.conflict('ON_BREAK', "You're already on a break.");
      entry.breaks.push({ start: new Date() });
      await entry.save();
      return { entry: presentEntry(await populateEntry(TimeEntry.findById(entry._id)), timeZoneOf(user)) };
    },

    async endBreak(user) {
      const entry = await openEntry(user);
      const current = entry.breaks.find((b) => !b.end);
      if (!current) throw AppError.conflict('NOT_ON_BREAK', "You're not on a break.");
      current.end = new Date();
      await entry.save();
      return { entry: presentEntry(await populateEntry(TimeEntry.findById(entry._id)), timeZoneOf(user)) };
    },

    /** Clocking out is never blocked — leaving the site early is not something to prevent — but it's flagged. */
    async clockOut(user, { position = null, ip, note = '' }) {
      const timeZone = timeZoneOf(user);
      const entry = await openEntry(user);
      const now = new Date();
      const outlet = await Outlet.findById(entry.outlet);
      const check = verifyLocation({ outlet, position, ip });
      if (!check.ok) {
        entry.flags.addToSet('outside_fence_out');
        await raiseGeoAlert({ company: entry.company, employee: user._id, outlet: outlet._id, date: localParts(now, timeZone).date, check, ip, kind: 'clock_out_outside', timeEntry: entry._id });
      }
      for (const b of entry.breaks) if (!b.end) b.end = now;
      entry.clockOut = clockEvent(now, position, ip, check);
      entry.status = 'submitted';
      entry.note = note;
      calculate(entry, entry.shift ? await Shift.findById(entry.shift) : null, timeZone);
      await entry.save();
      return { entry: presentEntry(await populateEntry(TimeEntry.findById(entry._id)), timeZone), location: check.reason };
    },

    async myEntries(user, { from, to }) {
      const timeZone = timeZoneOf(user);
      const entries = await populateEntry(TimeEntry.find({ employee: user._id, date: { $gte: from, $lte: to } }).sort({ 'clockIn.at': -1 }));
      const closed = entries.filter((e) => e.status !== 'open');
      return {
        entries: entries.map((e) => presentEntry(e, timeZone)),
        totals: { paidHours: round2(closed.reduce((s, e) => s + e.paidHours, 0)), hours: sumHours(closed.map((e) => e.hours)) },
      };
    },

    // --- Managers & payroll ---
    async list(user, { from, to, status, outlet, employee }) {
      const filter = { company: user.company._id, date: { $gte: from, $lte: to }, ...(status && { status }), ...(outlet && { outlet }), ...(employee && { employee }) };
      const entries = await populateEntry(TimeEntry.find(filter).sort({ date: -1, 'clockIn.at': -1 }).limit(1000));
      return entries.map((e) => presentEntry(e, timeZoneOf(user)));
    },

    async summary(user, { from, to }) {
      const company = user.company._id;
      const timeZone = timeZoneOf(user);
      const [entries, geofenceAlerts, employees] = await Promise.all([
        TimeEntry.find({ company, date: { $gte: from, $lte: to } }),
        GeoAlert.countDocuments({ company, date: { $gte: from, $lte: to } }),
        listEmployeeDocs(company),
      ]);
      const closed = entries.filter((e) => e.status !== 'open');
      const withRoster = closed.filter((e) => e.rosteredHours != null);
      const loads = await Promise.all(employees.map(async (e) => ({ employee: { id: String(e._id), name: nameOf(e) }, ...(await weekLoad(e, timeZone)) })));
      return {
        pending: entries.filter((e) => e.status === 'submitted' || e.status === 'queried').length,
        approved: entries.filter((e) => e.status === 'approved').length,
        onTheClock: entries.filter((e) => e.status === 'open').length,
        paidHours: round2(closed.reduce((s, e) => s + e.paidHours, 0)),
        overtimeHours: round2(closed.reduce((s, e) => s + (e.hours?.overtime1 ?? 0) + (e.hours?.overtime2 ?? 0), 0)),
        varianceHours: round2(withRoster.reduce((s, e) => s + (e.paidHours - e.rosteredHours), 0)),
        hours: sumHours(closed.map((e) => e.hours)),
        geofenceAlerts,
        overtimeAlerts: loads.filter((l) => l.alert),
      };
    },

    /** Approves submitted / queried entries. With `cleanOnly`, flagged entries are skipped. */
    async approve(user, { ids, from, to, cleanOnly = false }) {
      const filter = { company: user.company._id, status: { $in: ['submitted', 'queried'] }, ...(ids ? { _id: { $in: ids } } : { date: { $gte: from, $lte: to } }) };
      if (cleanOnly) filter.flags = { $nin: REVIEW_FLAGS };
      const { modifiedCount } = await TimeEntry.updateMany(filter, { status: 'approved', reviewedBy: user._id, reviewedAt: new Date() });
      return { approved: modifiedCount };
    },

    async query(user, id, { note }) {
      const entry = await TimeEntry.findOne({ _id: id, company: user.company._id, status: { $in: ['submitted', 'approved'] } });
      if (!entry) throw AppError.notFound('ENTRY_NOT_FOUND', 'That timesheet was not found or can no longer be queried.');
      Object.assign(entry, { status: 'queried', managerNote: note, reviewedBy: user._id, reviewedAt: new Date() });
      await entry.save();
      await notify([entry.employee], { title: 'Timesheet queried', body: `Your timesheet for ${entry.date} needs attention: “${note}”`, link: '/portal/timesheet' });
      return { entry: presentEntry(await populateEntry(TimeEntry.findById(entry._id)), timeZoneOf(user)) };
    },

    /** Payroll locks approved entries for the pay run. */
    async process(user, { ids }) {
      const { modifiedCount } = await TimeEntry.updateMany(
        { company: user.company._id, _id: { $in: ids }, status: 'approved' },
        { status: 'processed', processedBy: user._id, processedAt: new Date() },
      );
      return { processed: modifiedCount };
    },

    /** Everything in the period as CSV (opens in Excel), one row per entry. */
    async exportCsv(user, range) {
      const rows = await service.list(user, range);
      const cell = (v) => {
        const s = v == null ? '' : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const header = ['Employee', 'Employee ID', 'Outlet', 'Date', 'Rostered', 'Clock in', 'Clock out', 'Break (min)', 'Paid hours', 'Rostered hours', 'Variance', ...HOUR_CATEGORIES, 'Status', 'Flags'];
      const lines = rows.map((r) =>
        [
          r.employee.name,
          r.employee.employeeId,
          r.outlet.name,
          r.date,
          r.shift ? `${r.shift.start}-${r.shift.end}` : 'Unrostered',
          r.clockIn?.time,
          r.clockOut?.time,
          r.breakMinutes,
          r.paidHours,
          r.rosteredHours,
          r.varianceHours,
          ...HOUR_CATEGORIES.map((c) => r.hours?.[c] ?? ''),
          r.status,
          r.flags.join(' '),
        ]
          .map(cell)
          .join(','),
      );
      return [header.join(','), ...lines].join('\n');
    },

    /** Who's working right now — for the dashboard. */
    async attendanceNow(user) {
      const company = user.company._id;
      const timeZone = timeZoneOf(user);
      const now = new Date();
      const today = localParts(now, timeZone).date;
      const [shifts, entries, blocked] = await Promise.all([
        Shift.find({ company, 'live.date': today, 'live.employee': { $ne: null } }).populate('live.employee', 'firstName lastName').populate('live.outlet', 'name code'),
        TimeEntry.find({ company, $or: [{ status: 'open' }, { date: today }] }).populate('employee', 'firstName lastName').populate('outlet', 'name code'),
        GeoAlert.find({ company, date: today, kind: 'clock_in_blocked' }).distinct('employee'),
      ]);
      const blockedSet = new Set(blocked.map(String));
      const rows = [];
      const entryFor = new Map(entries.filter((e) => e.shift).map((e) => [String(e.shift), e]));
      const describe = (e) =>
        e.status !== 'open'
          ? { status: 'Finished', tone: 'neutral', rank: 4 }
          : e.breaks.some((b) => !b.end)
            ? { status: 'On break', tone: 'warning', rank: 1 }
            : e.flags.includes('outside_fence_in')
              ? { status: 'Outside fence', tone: 'danger', rank: 0 }
              : { status: 'On site', tone: 'success', rank: 1 };

      for (const s of shifts) {
        const e = entryFor.get(String(s._id));
        const { startAt } = shiftWindow(s.live, timeZone);
        let state;
        if (e) state = describe(e);
        else if (blockedSet.has(String(s.live.employee._id))) state = { status: 'Geofence alert', tone: 'danger', rank: 0 };
        else if (now > startAt.getTime() + P.clock.lateGraceMinutes * MINUTE) state = { status: 'Not clocked in', tone: 'danger', rank: 0 };
        else state = { status: `Starts ${s.live.start}`, tone: 'neutral', rank: 3 };
        rows.push({ employee: { id: String(s.live.employee._id), name: nameOf(s.live.employee) }, outlet: s.live.outlet?.name, shift: `${s.live.start} – ${s.live.end}`, start: s.live.start, ...state });
      }
      for (const e of entries.filter((x) => !x.shift && x.status === 'open')) {
        rows.push({ employee: { id: idOf(e.employee), name: nameOf(e.employee) }, outlet: e.outlet?.name, shift: 'Unrostered', start: toHHMM(localParts(e.clockIn.at, timeZone).minutes), ...describe(e) });
      }
      return rows.sort((a, b) => a.rank - b.rank || a.start.localeCompare(b.start)).map(({ rank, ...r }) => r);
    },
  };
  return service;
}
