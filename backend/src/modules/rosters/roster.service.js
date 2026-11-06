import { WORKFORCE_POLICY, requiredBreakMinutes } from '../../config/workforce.policy.js';
import { AppError } from '../../lib/errors.js';
import { classifyHours } from '../../lib/hours.js';
import { addDays, dayNumber, formatDay, mondayOf, toMinutes, todayIn } from '../../lib/time.js';
import { findEmployee, assertOutlet, listEmployeeDocs, presentEmployee, timeZoneOf, toRuleEmployee } from '../employees/employee.service.js';
import { notify, notifyManagers } from '../notifications/notification.service.js';
import { Outlet } from '../outlets/outlet.model.js';
import { autoSchedule } from './roster.autoschedule.js';
import { blockingIssues, checkRoster, shiftSpan } from './roster.rules.js';
import { Shift } from './shift.model.js';
import { approvedLeaveDates } from '../leave/leave.service.js';
import { ShiftRequest } from './shift-request.model.js';
import { RosterTemplate } from './template.model.js';

const round2 = (n) => Math.round(n * 100) / 100;
const idOf = (v) => (v ? String(v._id ?? v) : null);
const nameOf = (u) => (u ? `${u.firstName} ${u.lastName}` : '');

/** Plain shape for the rule engine. `live: true` reads the published copy instead of the draft. */
export function toRuleShift(s, { live = false } = {}) {
  const src = live ? s.live : s;
  return { id: String(s._id), employee: idOf(src.employee), outlet: idOf(src.outlet), date: src.date, start: src.start, end: src.end, position: src.position ?? '' };
}

/** Hours, break and pay-weighted hours of a planned shift (draft or live copy). */
export function plannedHours(fields, policy = WORKFORCE_POLICY) {
  const { minutes } = shiftSpan(fields);
  const breakMinutes = requiredBreakMinutes(minutes, policy);
  const { weightedHours } = classifyHours({ date: fields.date, startMinute: toMinutes(fields.start), minutes }, policy);
  return { minutes, breakMinutes, paidHours: round2((minutes - breakMinutes) / 60), weightedHours };
}

/** A shift as managers see it (draft fields + publish status). */
export function presentShift(s) {
  const { breakMinutes, paidHours } = plannedHours(s);
  return {
    id: String(s._id),
    employee: idOf(s.employee),
    outlet: idOf(s.outlet),
    date: s.date,
    start: s.start,
    end: s.end,
    position: s.position,
    type: s.type,
    notes: s.notes,
    breakMinutes,
    paidHours,
    status: !s.live ? 'new' : s.hasUnpublishedChanges() ? 'changed' : 'published',
  };
}

/** A shift as employees see it (the published copy). */
export function presentLiveShift(s) {
  const { breakMinutes, paidHours } = plannedHours(s.live);
  return {
    id: String(s._id),
    employee: idOf(s.live.employee),
    outlet: idOf(s.live.outlet),
    date: s.live.date,
    start: s.live.start,
    end: s.live.end,
    position: s.live.position,
    type: s.live.type,
    breakMinutes,
    paidHours,
  };
}

function presentRequest(r) {
  return {
    id: String(r._id),
    type: r.type,
    status: r.status,
    note: r.note,
    decisionNote: r.decisionNote,
    createdAt: r.createdAt,
    decidedAt: r.decidedAt,
    requester: r.requester && { id: idOf(r.requester), name: nameOf(r.requester) },
    target: r.target && { id: idOf(r.target), name: nameOf(r.target) },
    shift: r.shift?.live ? presentLiveShift(r.shift) : null,
  };
}

/** Normalises a period: starts on a Monday and uses an allowed length. */
export function periodOf(from, days = 7, policy = WORKFORCE_POLICY) {
  if (!policy.roster.viewDays.includes(days)) {
    throw AppError.badRequest('VALIDATION_ERROR', `Period length must be one of ${policy.roster.viewDays.join(', ')} days.`, { days: 'Not an allowed period.' });
  }
  const start = mondayOf(from);
  return { from: start, to: addDays(start, days - 1), days };
}

export function createRosterService() {
  /** Draft shifts in the period plus one day either side (for overlap / rest checks), and the people. */
  async function loadPeriod(company, period) {
    const [shifts, employeeDocs, outlets, leave] = await Promise.all([
      Shift.find({
        company,
        $or: [{ date: { $gte: addDays(period.from, -1), $lte: addDays(period.to, 1) } }, { 'live.date': { $gte: period.from, $lte: period.to } }],
      }),
      listEmployeeDocs(company),
      Outlet.find({ company, isActive: true }).lean(),
      approvedLeaveDates(company, addDays(period.from, -1), addDays(period.to, 1)),
    ]);
    const ruleEmployee = (e) => toRuleEmployee(e, leave.get(String(e._id)));
    const within = (date) => date >= period.from && date <= period.to;
    const active = shifts.filter((s) => !s.deletedAt && s.date >= addDays(period.from, -1) && s.date <= addDays(period.to, 1));
    // A shift belongs to the period if its draft or its published copy falls inside it,
    // so moving a published shift to another week still gets published here.
    const touches = (s) => within(s.date) || (s.live && within(s.live.date));
    const inPeriod = (s) => within(s.date);
    const outletCode = new Map(outlets.map((o) => [String(o._id), o.code || o.name]));
    const issues = checkRoster({
      shifts: active.map((s) => toRuleShift(s)),
      employees: new Map(employeeDocs.map((e) => [String(e._id), ruleEmployee(e)])),
      from: period.from,
      days: period.days,
      outletLabel: (id) => outletCode.get(id) ?? '',
    });
    return { all: shifts.filter(touches), active: active.filter(inPeriod), around: active, employeeDocs, issues, ruleEmployee };
  }

  async function findShift(company, id) {
    const shift = await Shift.findOne({ _id: id, company, deletedAt: null });
    if (!shift) throw AppError.notFound('SHIFT_NOT_FOUND', 'That shift was not found.');
    return shift;
  }

  /** Shifts an employee works around a date's week, for rule checks. */
  async function shiftsAround(company, employeeId, date) {
    const monday = mondayOf(date);
    const docs = await Shift.find({ company, employee: employeeId, deletedAt: null, date: { $gte: addDays(monday, -1), $lte: addDays(monday, 7) } });
    return docs.map((s) => toRuleShift(s));
  }

  async function assertCanTake(company, employeeDoc, shift) {
    const leave = await approvedLeaveDates(company, shift.date, shift.date, employeeDoc._id);
    const issues = blockingIssues(toRuleEmployee(employeeDoc, leave.get(String(employeeDoc._id))), toRuleShift(shift), await shiftsAround(company, employeeDoc._id, shift.date));
    if (issues.length) throw AppError.conflict('BREAKS_ROSTER_RULES', `${nameOf(employeeDoc)} can't take this shift: ${issues[0].message}`);
  }

  const service = {
    /** The roster builder: shifts, people, compliance issues and a summary for the period. */
    async getRoster(user, { from, days }) {
      const company = user.company._id;
      const period = periodOf(from, days);
      const { all, active, employeeDocs, issues } = await loadPeriod(company, period);
      const rate = new Map(employeeDocs.map((e) => [String(e._id), e.baseRate ?? 0]));

      let hours = 0;
      let wageCost = 0;
      for (const s of active) {
        const h = plannedHours(s);
        if (!s.employee) continue;
        hours += h.paidHours;
        wageCost += h.weightedHours * (rate.get(String(s.employee)) ?? 0);
      }
      const unpublishedChanges = all.filter((s) => s.hasUnpublishedChanges()).length;
      const errors = issues.filter((i) => i.severity === 'error');
      const lastPublishedAt = all.reduce((max, s) => (s.publishedAt > max ? s.publishedAt : max), null);

      return {
        period,
        employees: employeeDocs.map((e) => presentEmployee(e, timeZoneOf(user))),
        shifts: active.map(presentShift),
        issues,
        summary: {
          shiftCount: active.length,
          openShifts: active.filter((s) => !s.employee).length,
          hours: round2(hours),
          wageCost: round2(wageCost),
          overCap: new Set(errors.filter((i) => i.code === 'OVER_MAX_HOURS').map((i) => i.employee)).size,
          errors: errors.length,
          warnings: issues.length - errors.length,
          unpublishedChanges,
          status: !all.length ? 'empty' : unpublishedChanges ? 'draft' : 'published',
          lastPublishedAt,
        },
      };
    },

    async createShift(user, input) {
      const company = user.company._id;
      await assertOutlet(company, input.outlet);
      if (input.employee) await findEmployee(company, input.employee);
      const shift = await Shift.create({ company, ...input, createdBy: user._id });
      return presentShift(shift);
    },

    async updateShift(user, id, input) {
      const company = user.company._id;
      const shift = await findShift(company, id);
      if (input.outlet) await assertOutlet(company, input.outlet);
      if (input.employee) await findEmployee(company, input.employee);
      Object.assign(shift, input);
      await shift.save();
      return presentShift(shift);
    },

    /** Never-published shifts vanish; published ones stay visible to staff until the next publish. */
    async deleteShift(user, id) {
      const shift = await findShift(user.company._id, id);
      if (!shift.live) await shift.deleteOne();
      else {
        shift.deletedAt = new Date();
        await shift.save();
      }
    },

    /** Makes the period's drafts live. Blocked while any `error` issue remains. */
    async publish(user, { from, days }) {
      const company = user.company._id;
      const period = periodOf(from, days);
      const { all, issues } = await loadPeriod(company, period);
      const errors = issues.filter((i) => i.severity === 'error');
      if (errors.length) {
        throw AppError.conflict('ROSTER_HAS_CONFLICTS', `Resolve ${errors.length} conflict${errors.length === 1 ? '' : 's'} before publishing.`);
      }

      const now = new Date();
      const affected = [];
      let changed = 0;
      for (const s of all.filter((x) => x.hasUnpublishedChanges())) {
        changed += 1;
        affected.push(s.live?.employee, s.employee);
        if (s.deletedAt) await s.deleteOne();
        else {
          s.publish(now);
          await s.save();
        }
      }
      const notified = await notify(affected, {
        title: 'New roster published',
        body: `Your shifts for ${formatDay(period.from)} – ${formatDay(period.to)} are ready to view.`,
        link: '/portal/roster',
      });
      return { published: changed, notified };
    },

    /** Fills the period's open shifts (see roster.autoschedule.js). Changes stay in draft. */
    async autoSchedule(user, { from, days }) {
      const company = user.company._id;
      const period = periodOf(from, days);
      const { active, around, employeeDocs, ruleEmployee } = await loadPeriod(company, period);
      const open = active.filter((s) => !s.employee).map((s) => toRuleShift(s));
      const { assignments, unfilled } = autoSchedule({
        openShifts: open,
        shifts: around.filter((s) => s.employee).map((s) => toRuleShift(s)),
        employees: employeeDocs.map(ruleEmployee),
      });
      await Promise.all(assignments.map((a) => Shift.updateOne({ _id: a.shiftId, company }, { employee: a.employeeId })));
      return { assigned: assignments.length, unfilled: unfilled.length };
    },

    // --- Templates ---
    listTemplates: (user) => RosterTemplate.find({ company: user.company._id }).sort({ createdAt: -1 }),

    async saveTemplate(user, { name, from, days }) {
      const company = user.company._id;
      const period = periodOf(from, days);
      const shifts = await Shift.find({ company, deletedAt: null, date: { $gte: period.from, $lte: period.to } });
      if (!shifts.length) throw AppError.badRequest('ROSTER_EMPTY', 'There are no shifts in this period to save.');
      const start = dayNumber(period.from);
      return RosterTemplate.create({
        company,
        name,
        days: period.days,
        createdBy: user._id,
        shifts: shifts.map((s) => ({ dayOffset: dayNumber(s.date) - start, employee: s.employee, outlet: s.outlet, start: s.start, end: s.end, position: s.position, type: s.type })),
      });
    },

    /** Adds the template's shifts to the period as drafts. People who have left become open shifts. */
    async applyTemplate(user, id, { from }) {
      const company = user.company._id;
      const template = await RosterTemplate.findOne({ _id: id, company });
      if (!template) throw AppError.notFound('TEMPLATE_NOT_FOUND', 'That template was not found.');
      const start = mondayOf(from);
      const current = new Set((await listEmployeeDocs(company)).map((e) => String(e._id)));
      const docs = template.shifts.map((t) => ({
        company,
        date: addDays(start, t.dayOffset),
        employee: t.employee && current.has(String(t.employee)) ? t.employee : null,
        outlet: t.outlet,
        start: t.start,
        end: t.end,
        position: t.position,
        type: t.type,
        createdBy: user._id,
      }));
      await Shift.insertMany(docs);
      return { created: docs.length };
    },

    async deleteTemplate(user, id) {
      await RosterTemplate.deleteOne({ _id: id, company: user.company._id });
    },

    // --- Shift requests (swap / release / claim) ---
    async listRequests(user, { status = 'pending', requester } = {}) {
      const filter = { company: user.company._id, ...(status !== 'all' && { status }), ...(requester && { requester }) };
      const rows = await ShiftRequest.find(filter)
        .sort({ createdAt: -1 })
        .limit(100)
        .populate('requester', 'firstName lastName')
        .populate('target', 'firstName lastName')
        .populate('shift');
      return rows.map(presentRequest);
    },

    /** Employee side: ask to swap, release or claim a published shift. */
    async createRequest(user, { type, shift: shiftId, target, note = '' }) {
      const company = user.company._id;
      const shift = await Shift.findOne({ _id: shiftId, company, live: { $ne: null } });
      if (!shift) throw AppError.notFound('SHIFT_NOT_FOUND', 'That shift was not found.');
      if (shift.live.date < todayIn(timeZoneOf(user))) throw AppError.badRequest('SHIFT_IN_PAST', 'That shift has already happened.');

      const mine = idOf(shift.live.employee) === String(user._id);
      if (type === 'claim' && shift.live.employee) throw AppError.conflict('SHIFT_TAKEN', 'Someone already has this shift.');
      if (type !== 'claim' && !mine) throw AppError.forbidden('NOT_YOUR_SHIFT', 'You can only swap or release your own shifts.');
      if (type === 'swap') {
        if (!target || String(target) === String(user._id)) {
          throw AppError.badRequest('VALIDATION_ERROR', 'Choose a colleague to swap with.', { target: 'Choose a colleague.' });
        }
        await findEmployee(company, target);
      }
      if (await ShiftRequest.exists({ shift: shift._id, requester: user._id, status: 'pending' })) {
        throw AppError.conflict('REQUEST_EXISTS', 'You already have a pending request for this shift.');
      }

      const request = await ShiftRequest.create({ company, type, shift: shift._id, requester: user._id, target: type === 'swap' ? target : null, note });
      const verb = { swap: 'wants to swap', release: 'wants to give away', claim: 'wants to pick up' }[type];
      await notifyManagers(company, {
        title: 'Shift request',
        body: `${nameOf(user)} ${verb} ${formatDay(shift.live.date)} ${shift.live.start}–${shift.live.end}.`,
        link: '/roster',
      });
      await request.populate(['requester', 'target', 'shift']);
      return presentRequest(request);
    },

    async cancelRequest(user, id) {
      const request = await ShiftRequest.findOne({ _id: id, requester: user._id, status: 'pending' });
      if (!request) throw AppError.notFound('REQUEST_NOT_FOUND', 'That request was not found or is already decided.');
      request.status = 'cancelled';
      await request.save();
    },

    /** Manager side. Approving applies the change to the draft AND the published copy at once. */
    async decideRequest(user, id, { approve, note = '' }) {
      const company = user.company._id;
      const request = await ShiftRequest.findOne({ _id: id, company, status: 'pending' }).populate(['requester', 'target']);
      if (!request) throw AppError.notFound('REQUEST_NOT_FOUND', 'That request was not found or is already decided.');
      const shift = await Shift.findOne({ _id: request.shift, company, deletedAt: null, live: { $ne: null } });
      const when = shift ? `${formatDay(shift.live.date)} ${shift.live.start}–${shift.live.end}` : 'the shift';

      if (approve) {
        const requesterId = String(request.requester._id);
        const stale =
          !shift ||
          (request.type === 'claim' ? shift.employee || shift.live.employee : idOf(shift.employee) !== requesterId || idOf(shift.live.employee) !== requesterId);
        if (stale) throw AppError.conflict('REQUEST_STALE', 'The shift has changed since this request was made. Decline it and ask for a new one.');

        const taker = request.type === 'swap' ? request.target : request.type === 'claim' ? request.requester : null;
        if (taker) await assertCanTake(company, taker, shift);
        shift.employee = taker?._id ?? null;
        shift.live.employee = taker?._id ?? null;
        await shift.save();

        if (request.type === 'claim') {
          await ShiftRequest.updateMany(
            { shift: shift._id, status: 'pending', _id: { $ne: request._id } },
            { status: 'declined', decidedBy: user._id, decidedAt: new Date(), decisionNote: 'The shift was filled.' },
          );
        }
      }

      Object.assign(request, { status: approve ? 'approved' : 'declined', decidedBy: user._id, decidedAt: new Date(), decisionNote: note });
      await request.save();

      const outcome = approve ? 'approved' : 'declined';
      await notify([request.requester._id], {
        title: `Request ${outcome}`,
        body: `Your ${request.type} request for ${when} was ${outcome}.${note ? ` “${note}”` : ''}`,
        link: '/portal/roster',
      });
      if (approve && request.type === 'swap') {
        await notify([request.target._id], {
          title: 'Shift added to your roster',
          body: `${nameOf(request.requester)} swapped ${when} to you.`,
          link: '/portal/roster',
        });
      }
      await request.populate('shift');
      return presentRequest(request);
    },

    // --- Employee views of the published roster ---
    async myShifts(user, { from, to }) {
      const docs = await Shift.find({ company: user.company._id, 'live.employee': user._id, 'live.date': { $gte: from, $lte: to } }).sort({ 'live.date': 1, 'live.start': 1 });
      return docs.map(presentLiveShift);
    },

    async openShifts(user) {
      const today = todayIn(timeZoneOf(user));
      const docs = await Shift.find({ company: user.company._id, live: { $ne: null }, 'live.employee': null, 'live.date': { $gte: today } }).sort({ 'live.date': 1, 'live.start': 1 });
      return docs.map((s) => ({ ...presentLiveShift(s), matchesSkills: !s.live.position || s.live.position === user.position || user.skills?.includes(s.live.position) }));
    },
  };
  return service;
}
