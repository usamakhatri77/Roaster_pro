import { HR_POLICY } from '../../config/hr.policy.js';
import { AppError } from '../../lib/errors.js';
import { addDays, todayIn } from '../../lib/time.js';
import { timeZoneOf } from '../employees/employee.service.js';
import { createTeamService } from '../employees/team.service.js';
import { notifyManagers } from '../notifications/notification.service.js';
import { Shift } from '../rosters/shift.model.js';
import { User } from '../users/user.model.js';
import { Onboarding } from './onboarding.model.js';

const O = HR_POLICY.onboarding;
const nameOf = (u) => `${u.firstName} ${u.lastName}`;

/** 'YYYY-MM-DD' plus whole months, clamped to the month's last day. */
function addMonths(date, months) {
  const [y, m, d] = date.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/** Checks for `auto` tasks: true when the data the task asks for exists. */
const AUTO_CHECKS = {
  tfn: (e) => Boolean(e.tfnEncrypted),
  super: (e) => Boolean(e.superFund?.name),
  bank: (e) => Boolean(e.bankAccount?.last4),
  workRights: (e) => e.workRights?.status === 'verified',
  portal: (e) => Boolean(e.lastLoginAt),
  roster: (_e, ctx) => Boolean(ctx.firstShift),
};

/** New-hire checklists (Module 13). Auto tasks are re-evaluated every time a checklist is read. */
export function createOnboardingService(app) {
  const team = createTeamService(app);

  /** Re-evaluates auto tasks, completes the checklist when everything is done, and presents it. */
  async function refresh(user, o) {
    const e = await User.findById(o.employee).select('+tfnEncrypted').populate('outlet', 'name');
    const first = await Shift.findOne({ company: o.company, 'live.employee': o.employee, 'live.date': { $gte: o.startDate }, deletedAt: null }).sort({ 'live.date': 1, 'live.start': 1 }).lean();
    const ctx = { firstShift: first?.live ?? null };
    let changed = false;
    for (const t of o.tasks) {
      if (!t.auto || !AUTO_CHECKS[t.auto]) continue;
      const done = AUTO_CHECKS[t.auto](e, ctx);
      if (done !== t.done) {
        t.done = done;
        t.doneAt = done ? new Date() : undefined;
        changed = true;
      }
    }
    const allDone = o.tasks.every((t) => t.done);
    if (allDone && o.status !== 'complete') {
      Object.assign(o, { status: 'complete', completedAt: new Date() });
      changed = true;
      await notifyManagers(o.company, { title: 'Onboarding complete', body: `${nameOf(e)} is ready for their first shift.`, link: '/onboarding' });
    } else if (!allDone && o.status === 'complete') {
      Object.assign(o, { status: 'active', completedAt: undefined });
      changed = true;
    }
    if (changed) await o.save();
    return present(user, o, e, ctx);
  }

  function present(user, o, e, ctx) {
    const done = o.tasks.filter((t) => t.done).length;
    const task = (key) => o.tasks.find((t) => t.key === key);
    const ec = e.emergencyContact ?? {};
    return {
      id: String(o._id),
      employee: { id: String(e._id), name: nameOf(e), employeeId: e.employeeId, position: e.position ?? '', outlet: e.outlet?.name ?? '' },
      startDate: o.startDate,
      createdAt: o.createdAt,
      status: o.status,
      completedAt: o.completedAt ?? null,
      progress: { done, total: o.tasks.length, pct: o.tasks.length ? Math.round((done / o.tasks.length) * 100) : 0 },
      tasks: o.tasks.map((t) => ({ key: t.key, title: t.title, owner: t.owner, group: t.group, due: t.due, auto: t.auto, done: t.done, doneAt: t.doneAt ?? null })),
      compliance: [
        { key: 'workRights', label: 'Work rights check', ok: e.workRights?.status === 'verified', detail: e.workRights?.status === 'verified' ? 'Verified' : 'Outstanding — blocks the first shift' },
        { key: 'foodSafety', label: 'Food safety certificate', ok: Boolean(task('foodSafety')?.done), detail: task('foodSafety')?.done ? 'Received' : 'Awaiting upload' },
        { key: 'emergency', label: 'Emergency contact', ok: Boolean(ec.name && ec.phone), detail: ec.name ? `${ec.name}${ec.relationship ? ` (${ec.relationship})` : ''}` : 'Not captured yet' },
        { key: 'probation', label: 'Probation review', ok: true, detail: `Due ${addMonths(o.startDate, O.probationMonths)}` },
      ],
      probationReview: addMonths(o.startDate, O.probationMonths),
      firstShift: ctx.firstShift ? { date: ctx.firstShift.date, start: ctx.firstShift.start, end: ctx.firstShift.end } : null,
    };
  }

  async function load(user, id) {
    const o = await Onboarding.findOne({ _id: id, company: user.company._id });
    if (!o) throw AppError.notFound('ONBOARDING_NOT_FOUND', 'That onboarding checklist was not found.');
    return o;
  }

  const checklist = (startDate) =>
    O.tasks.map((t) => ({ key: t.key, title: t.title, owner: t.owner, group: t.group, due: addDays(startDate, t.due), auto: t.auto ?? null }));

  return {
    addMonths,

    async list(user) {
      const today = todayIn(timeZoneOf(user));
      // Active ones, plus anything completed in the last month so HR can see it land.
      const docs = await Onboarding.find({ company: user.company._id, $or: [{ status: 'active' }, { startDate: { $gte: addDays(today, -30) } }] }).sort({ status: 1, startDate: 1 });
      return Promise.all(docs.map((o) => refresh(user, o)));
    },

    async get(user, id) {
      return refresh(user, await load(user, id));
    },

    /** Adds the new hire as an employee (with a one-time PIN) and starts their checklist. */
    async create(user, input) {
      const { employee, login } = await team.create(user, input);
      const o = await Onboarding.create({ company: user.company._id, employee: employee.id, startDate: employee.startDate, tasks: checklist(employee.startDate), createdBy: user._id });
      return { onboarding: await refresh(user, o), login };
    },

    /** Starts a checklist for someone already on the team. */
    async start(user, employeeId) {
      const e = await User.findOne({ _id: employeeId, company: user.company._id, role: 'employee', isActive: true });
      if (!e) throw AppError.notFound('EMPLOYEE_NOT_FOUND', 'That employee was not found.');
      if (await Onboarding.exists({ employee: e._id })) throw AppError.conflict('ALREADY_ONBOARDING', `${nameOf(e)} already has an onboarding checklist.`);
      const startDate = e.startDate ?? todayIn(timeZoneOf(user));
      const o = await Onboarding.create({ company: user.company._id, employee: e._id, startDate, tasks: checklist(startDate), createdBy: user._id });
      return refresh(user, o);
    },

    /** Ticks or unticks a manual task. Auto tasks follow their data instead. */
    async setTask(user, id, key, done) {
      const o = await load(user, id);
      const t = o.tasks.find((x) => x.key === key);
      if (!t) throw AppError.notFound('TASK_NOT_FOUND', 'That task was not found.');
      if (t.auto) throw AppError.badRequest('AUTO_TASK', 'This task completes itself once the details are on file.');
      Object.assign(t, { done, doneAt: done ? new Date() : undefined, doneBy: done ? user._id : undefined });
      await o.save();
      return refresh(user, o);
    },

    async remove(user, id) {
      const o = await load(user, id);
      await o.deleteOne();
    },
  };
}
