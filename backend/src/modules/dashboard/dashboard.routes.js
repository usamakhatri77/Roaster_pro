import { ACCESS } from '../../config/access.policy.js';
import { addDays, mondayOf, todayIn } from '../../lib/time.js';
import { timeZoneOf } from '../employees/employee.service.js';
import { Outlet } from '../outlets/outlet.model.js';
import { createRosterService } from '../rosters/roster.service.js';
import { ShiftRequest } from '../rosters/shift-request.model.js';
import { createTimesheetService } from '../timesheets/timesheet.service.js';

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
    const [week, hours, attendance, pendingRequests, outlets] = await Promise.all([
      roster.getRoster(user, { from, days: 7 }),
      timesheets.summary(user, { from, to }),
      timesheets.attendanceNow(user),
      ShiftRequest.countDocuments({ company: user.company._id, status: 'pending' }),
      Outlet.find({ company: user.company._id, isActive: true }).sort({ name: 1 }).lean(),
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
    };
  });
}
