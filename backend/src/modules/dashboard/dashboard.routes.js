import { ACCESS } from '../../config/access.policy.js';
import { addDays, dateRange, mondayOf, todayIn } from '../../lib/time.js';
import { Company } from '../companies/company.model.js';
import { timeZoneOf } from '../employees/employee.service.js';
import { Outlet } from '../outlets/outlet.model.js';
import { createRosterService } from '../rosters/roster.service.js';
import { ShiftRequest } from '../rosters/shift-request.model.js';
import { createTimesheetService } from '../timesheets/timesheet.service.js';
import { TimeEntry } from '../timesheets/time-entry.model.js';
import { Shift } from '../rosters/shift.model.js';
import { User } from '../users/user.model.js';
import { plannedHours } from '../rosters/roster.service.js';
import { periodContaining } from '../payroll/pay.engine.js';

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Daily wage cost across the current pay period: actual (timesheets × rate × award multipliers) up
 * to yesterday, planned (published roster) from today on — against the weekly budget.
 */
async function wageCost(companyId, today) {
  const company = await Company.findById(companyId);
  const { from, to } = periodContaining(today, company.payroll?.periodStart || mondayOf(today));
  const [entries, shifts, people] = await Promise.all([
    TimeEntry.find({ company: companyId, date: { $gte: from, $lt: today }, status: { $ne: 'open' } }, 'employee date weightedHours').lean(),
    Shift.find({ company: companyId, 'live.date': { $gte: today, $lte: to }, 'live.employee': { $ne: null }, deletedAt: null }, 'live').lean(),
    User.find({ company: companyId, role: 'employee' }, 'baseRate').lean(),
  ]);
  const rate = new Map(people.map((p) => [String(p._id), p.baseRate ?? 0]));
  const byDay = new Map();
  for (const e of entries) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.weightedHours * (rate.get(String(e.employee)) ?? 0));
  for (const s of shifts) byDay.set(s.live.date, (byDay.get(s.live.date) ?? 0) + plannedHours(s.live).weightedHours * (rate.get(String(s.live.employee)) ?? 0));
  const days = dateRange(from, 14).map((date) => ({ date, cost: round2(byDay.get(date) ?? 0), planned: date >= today }));
  const total = round2(days.reduce((s, d) => s + d.cost, 0));
  return { from, to, days, total, budget: round2((company.weeklyWageBudget ?? 0) * 2) };
}

const round1 = (n) => Math.round(n * 10) / 10;

/** Mounted at /api/dashboard. One call with everything the staff dashboard shows for this week. */
export default async function dashboardRoutes(app) {
  const roster = createRosterService();
  const timesheets = createTimesheetService();

  app.get('/', app.access(ACCESS.viewWorkforce), async (req) => {
    const user = req.user;
    const today = todayIn(timeZoneOf(user));
    const from = mondayOf(today);
    const to = addDays(from, 6);
    const [week, hours, attendance, pendingRequests, outlets, wages] = await Promise.all([
      roster.getRoster(user, { from, days: 7 }),
      timesheets.summary(user, { from, to }),
      timesheets.attendanceNow(user),
      ShiftRequest.countDocuments({ company: user.company._id, status: 'pending' }),
      Outlet.find({ company: user.company._id, isActive: true }).sort({ name: 1 }).lean(),
      wageCost(user.company._id, today),
    ]);

    const coverage = outlets.map((o) => {
      const mine = week.shifts.filter((s) => s.outlet === String(o._id));
      return {
        outlet: { id: String(o._id), name: o.name, code: o.code || o.name },
        rosteredHours: round1(mine.filter((s) => s.employee).reduce((sum, s) => sum + s.paidHours, 0)),
        openHours: round1(mine.filter((s) => !s.employee).reduce((sum, s) => sum + s.paidHours, 0)),
      };
    });

    return {
      today,
      period: week.period,
      roster: week.summary,
      timesheets: hours,
      coverage,
      attendance,
      pendingRequests,
      wageCost: wages,
    };
  });
}
