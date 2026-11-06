import { ACCESS } from '../../config/access.policy.js';
import { HR_POLICY } from '../../config/hr.policy.js';
import { PAYROLL_POLICY } from '../../config/payroll.policy.js';
import { WORKFORCE_POLICY } from '../../config/workforce.policy.js';
import { AppError } from '../../lib/errors.js';
import { addDays, dateRange, dayNumber, formatDay, mondayOf, todayIn, weekdayOf } from '../../lib/time.js';
import { listEmployeeDocs, timeZoneOf } from '../employees/employee.service.js';
import { notify, notifyManagers } from '../notifications/notification.service.js';
import { plannedHours } from '../rosters/roster.service.js';
import { Shift } from '../rosters/shift.model.js';
import { User } from '../users/user.model.js';
import { LeaveRequest } from './leave-request.model.js';

const L = HR_POLICY.leave;
const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const nameOf = (u) => (u?.firstName ? `${u.firstName} ${u.lastName}` : '');
const MAX_DAYS = 90;

/** "12 – 16 Oct 2026" style label for a date range. */
export function formatLeaveDates(from, to) {
  return from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to)}`;
}

/**
 * Approved leave by employee, as a Map of employee id → Set of 'YYYY-MM-DD'. The roster rules use
 * it to block shifts on leave days (see ON_LEAVE in roster.rules.js).
 */
export async function approvedLeaveDates(company, from, to, employee) {
  const docs = await LeaveRequest.find({ company, status: 'approved', from: { $lte: to }, to: { $gte: from }, ...(employee && { employee }) }, 'employee from to').lean();
  const map = new Map();
  for (const d of docs) {
    const id = String(d.employee);
    if (!map.has(id)) map.set(id, new Set());
    for (const date of dateRange(d.from, dayNumber(d.to) - dayNumber(d.from) + 1)) map.get(id).add(date);
  }
  return map;
}

/** Approved paid leave hours inside [from, to], per employee — what the pay run pays. */
export async function paidLeaveInPeriod(company, from, to) {
  const docs = await LeaveRequest.find({ company, status: 'approved', from: { $lte: to }, to: { $gte: from } }).lean();
  const out = new Map();
  for (const d of docs) {
    const type = L.types[d.type];
    if (!type?.paid) continue;
    const hours = d.days.filter((x) => x.date >= from && x.date <= to).reduce((s, x) => s + x.hours, 0);
    if (!hours) continue;
    const id = String(d.employee);
    if (!out.has(id)) out.set(id, []);
    out.get(id).push({ type: d.type, label: type.label, hours: round2(hours), loading: Boolean(type.loading) });
  }
  return out;
}

export function presentLeave(r, balances) {
  const type = L.types[r.type];
  const balanceKey = type?.balance;
  return {
    id: String(r._id),
    employee: r.employee?.firstName ? { id: String(r.employee._id), name: nameOf(r.employee), employeeId: r.employee.employeeId, position: r.employee.position ?? '' } : { id: String(r.employee) },
    type: r.type,
    typeLabel: type?.label ?? r.type,
    from: r.from,
    to: r.to,
    hours: r.hours,
    note: r.note,
    status: r.status,
    managerNote: r.managerNote,
    decidedAt: r.decidedAt ?? null,
    createdAt: r.createdAt,
    // Only meaningful while pending: the balance once this is approved.
    balanceAfter: balanceKey && balances ? round1((balances[balanceKey] ?? 0) - (r.status === 'pending' ? r.hours : 0)) : null,
  };
}

export function createLeaveService() {
  /** Hours per day: the published shift's paid hours, otherwise a standard weekday (not public holidays). */
  async function workOutDays(user, employee, from, to) {
    const shifts = await Shift.find({ company: user.company._id, 'live.employee': employee._id, 'live.date': { $gte: from, $lte: to }, deletedAt: null }).lean();
    const rostered = new Map();
    for (const s of shifts) rostered.set(s.live.date, (rostered.get(s.live.date) ?? 0) + plannedHours(s.live).paidHours);
    const standard = employee.employmentType === 'casual' ? 0 : L.hoursPerDay;
    return dateRange(from, dayNumber(to) - dayNumber(from) + 1).map((date) => {
      const holiday = WORKFORCE_POLICY.pay.publicHolidays[date];
      const hours = rostered.get(date) ?? (weekdayOf(date) < 5 && !holiday ? standard : 0);
      return { date, hours: round2(hours) };
    });
  }

  /** Shifts the employee is rostered on during the range — they become open shifts on approval. */
  const affectedShifts = (company, employee, from, to) =>
    Shift.find({ company, deletedAt: null, $or: [{ employee, date: { $gte: from, $lte: to } }, { 'live.employee': employee, 'live.date': { $gte: from, $lte: to } }] });

  async function load(user, id) {
    const r = await LeaveRequest.findOne({ _id: id, company: user.company._id }).populate('employee', 'firstName lastName employeeId position leaveBalances');
    if (!r) throw AppError.notFound('LEAVE_NOT_FOUND', 'That leave request was not found.');
    return r;
  }

  /** Extra context for the manager: shifts affected and whether colleagues are also off. */
  async function insight(user, r) {
    const company = user.company._id;
    const [shifts, overlapping] = await Promise.all([
      affectedShifts(company, r.employee._id ?? r.employee, r.from, r.to),
      LeaveRequest.countDocuments({ company, status: 'approved', employee: { $ne: r.employee._id ?? r.employee }, from: { $lte: r.to }, to: { $gte: r.from } }),
    ]);
    const balanceKey = L.types[r.type]?.balance;
    const balance = balanceKey ? (r.employee.leaveBalances?.[balanceKey] ?? 0) : null;
    if (r.status === 'pending' && balance !== null && balance < r.hours) {
      return { tone: 'danger', text: `Only ${round1(balance)}h ${L.types[r.type].label.toLowerCase()} available.` };
    }
    const parts = [];
    if (shifts.length) parts.push(`${shifts.length} rostered shift${shifts.length === 1 ? '' : 's'} will become open shifts`);
    if (overlapping) parts.push(`${overlapping} other ${overlapping === 1 ? 'person is' : 'people are'} on leave then`);
    if (!parts.length) return { tone: 'neutral', text: 'No rostered shifts affected.' };
    return { tone: overlapping ? 'warning' : 'neutral', text: `${parts.join(' · ')}.` };
  }

  const service = {
    /** Manager / HR list with balance-after and an insight per request. */
    async list(user, { status = 'pending' } = {}) {
      const filter = { company: user.company._id, ...(status !== 'all' && { status }) };
      const docs = await LeaveRequest.find(filter)
        .sort(status === 'pending' ? { from: 1 } : { createdAt: -1 })
        .limit(200)
        .populate('employee', 'firstName lastName employeeId position leaveBalances');
      return Promise.all(docs.map(async (r) => ({ ...presentLeave(r, r.employee?.leaveBalances), insight: await insight(user, r) })));
    },

    /** KPIs, liability at cost and upcoming public holidays for the leave screen. */
    async summary(user) {
      const company = user.company._id;
      const today = todayIn(timeZoneOf(user));
      const weekEnd = addDays(mondayOf(today), 6);
      const [pending, onLeave, employees] = await Promise.all([
        LeaveRequest.countDocuments({ company, status: 'pending' }),
        LeaveRequest.distinct('employee', { company, status: 'approved', from: { $lte: weekEnd }, to: { $gte: mondayOf(today) } }),
        listEmployeeDocs(company),
      ]);
      const liability = { annual: 0, longService: 0, personal: 0, loading: 0 };
      let lowBalances = 0;
      for (const e of employees) {
        const b = e.leaveBalances ?? {};
        const rate = e.baseRate ?? 0;
        liability.annual += (b.annual ?? 0) * rate;
        liability.loading += (b.annual ?? 0) * rate * PAYROLL_POLICY.leave.annualLoading;
        liability.longService += (b.longService ?? 0) * rate;
        liability.personal += (b.personal ?? 0) * rate;
        if (PAYROLL_POLICY.leave.accruingTypes.includes(e.employmentType) && (b.annual ?? 0) < L.lowBalanceHours) lowBalances += 1;
      }
      const horizon = addDays(today, L.holidayWindowDays);
      const holidays = Object.entries(WORKFORCE_POLICY.pay.publicHolidays)
        .filter(([date]) => date >= today && date <= horizon)
        .map(([date, name]) => ({ date, name, multiplier: WORKFORCE_POLICY.pay.multipliers.publicHoliday }));
      return {
        pending,
        onLeaveThisWeek: onLeave.length,
        lowBalances,
        liability: Object.fromEntries(Object.entries(liability).map(([k, v]) => [k, round2(v)])),
        holidays,
      };
    },

    async decide(user, id, { approve, note = '' }) {
      const r = await load(user, id);
      if (r.status !== 'pending') throw AppError.conflict('ALREADY_DECIDED', 'This request has already been decided.');
      const company = user.company._id;
      let opened = 0;
      if (approve) {
        const balanceKey = L.types[r.type]?.balance;
        if (balanceKey) {
          // Atomic: only deducts if the balance still covers it.
          const res = await User.updateOne({ _id: r.employee._id, [`leaveBalances.${balanceKey}`]: { $gte: r.hours } }, { $inc: { [`leaveBalances.${balanceKey}`]: -r.hours } });
          if (!res.modifiedCount) throw AppError.conflict('INSUFFICIENT_BALANCE', `${nameOf(r.employee)} doesn't have enough ${L.types[r.type].label.toLowerCase()} for this.`);
        }
        // Block the roster: their shifts in the range become open shifts (draft and published).
        const shifts = await affectedShifts(company, r.employee._id, r.from, r.to);
        for (const s of shifts) {
          if (String(s.employee) === String(r.employee._id) && s.date >= r.from && s.date <= r.to) s.employee = null;
          if (s.live && String(s.live.employee) === String(r.employee._id) && s.live.date >= r.from && s.live.date <= r.to) s.live.employee = null;
          await s.save();
        }
        opened = shifts.length;
      }
      Object.assign(r, { status: approve ? 'approved' : 'declined', managerNote: note, decidedBy: user._id, decidedAt: new Date() });
      await r.save();
      const when = formatLeaveDates(r.from, r.to);
      await notify([r.employee._id], {
        title: approve ? 'Leave approved' : 'Leave declined',
        body: `${L.types[r.type].label}, ${when}${note ? ` — “${note}”` : ''}`,
        link: '/portal/leave',
      });
      if (opened) {
        await notifyManagers(company, { title: `${opened} open shift${opened === 1 ? '' : 's'} to fill`, body: `${nameOf(r.employee)} is on leave ${when}.`, link: '/roster' });
      }
      const fresh = await load(user, id);
      return { request: { ...presentLeave(fresh, fresh.employee.leaveBalances), insight: await insight(user, fresh) }, openedShifts: opened };
    },

    // --- Employee portal ---
    async mine(user) {
      const [me, requests] = await Promise.all([User.findById(user._id, 'leaveBalances employmentType'), LeaveRequest.find({ employee: user._id }).sort({ from: -1 }).limit(50)]);
      const b = me.leaveBalances ?? {};
      return {
        balances: { annual: round1(b.annual ?? 0), personal: round1(b.personal ?? 0), longService: round1(b.longService ?? 0) },
        accrues: PAYROLL_POLICY.leave.accruingTypes.includes(me.employmentType),
        types: Object.entries(L.types).map(([value, t]) => ({ value, label: t.label, balance: t.balance, paid: t.paid })),
        requests: requests.map((r) => presentLeave(r, b)),
      };
    },

    async request(user, { type, from, to, note = '' }) {
      const fields = {};
      if (to < from) fields.to = 'The end date is before the start date.';
      else if (dayNumber(to) - dayNumber(from) + 1 > MAX_DAYS) fields.to = `Requests can cover up to ${MAX_DAYS} days.`;
      if (from < todayIn(timeZoneOf(user))) fields.from = 'Choose today or a later date.';
      if (Object.keys(fields).length) throw AppError.badRequest('VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);

      if (await LeaveRequest.exists({ employee: user._id, status: { $in: ['pending', 'approved'] }, from: { $lte: to }, to: { $gte: from } })) {
        throw AppError.badRequest('VALIDATION_ERROR', 'You already have leave in those dates.', { from: 'You already have leave in those dates.' });
      }
      const me = await User.findById(user._id);
      const days = await workOutDays(user, me, from, to);
      const hours = round2(days.reduce((s, d) => s + d.hours, 0));
      const balanceKey = L.types[type].balance;
      if (balanceKey) {
        if (!PAYROLL_POLICY.leave.accruingTypes.includes(me.employmentType)) {
          throw AppError.badRequest('VALIDATION_ERROR', 'Casual employees don’t accrue this leave.', { type: 'Casual employees don’t accrue this leave — choose unpaid leave.' });
        }
        const available = me.leaveBalances?.[balanceKey] ?? 0;
        if (hours > available) throw AppError.badRequest('VALIDATION_ERROR', 'Not enough balance.', { type: `That's ${hours}h — you have ${round1(available)}h available.` });
      }
      if (!hours && L.types[type].paid) {
        throw AppError.badRequest('VALIDATION_ERROR', 'No working hours in those dates.', { from: 'You have no rostered or standard hours in those dates.' });
      }
      const r = await LeaveRequest.create({ company: user.company._id, employee: user._id, type, from, to, days, hours, note });
      const payload = { title: 'Leave request', body: `${nameOf(me)} · ${L.types[type].label}, ${formatLeaveDates(from, to)} (${hours}h)`, link: '/leave' };
      const approvers = await User.find({ company: user.company._id, role: { $in: [...new Set([...ACCESS.notifiedManagers, ...ACCESS.notifiedHr])] }, isActive: true }, '_id').lean();
      await notify(
        approvers.map((u) => u._id),
        payload,
      );
      return presentLeave(r, me.leaveBalances);
    },

    async cancel(user, id) {
      const r = await LeaveRequest.findOneAndUpdate({ _id: id, employee: user._id, status: 'pending' }, { status: 'cancelled' });
      if (!r) throw AppError.notFound('LEAVE_NOT_FOUND', 'Only pending requests can be cancelled.');
    },
  };
  return service;
}
