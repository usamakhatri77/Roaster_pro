import { WORKFORCE_POLICY } from '../../config/workforce.policy.js';
import { AppError } from '../../lib/errors.js';
import { todayIn } from '../../lib/time.js';
import { Outlet } from '../outlets/outlet.model.js';
import { User } from '../users/user.model.js';
import { ageOn } from '../rosters/roster.rules.js';

/** The time zone a user's workplace runs on. */
export const timeZoneOf = (user) => user.company?.timeZone ?? WORKFORCE_POLICY.defaultTimeZone;

const idOf = (v) => (v ? String(v._id ?? v) : null);
const dobOf = (user) => (user.dateOfBirth ? user.dateOfBirth.toISOString().slice(0, 10) : null);

/** Active employees of a company, by name. */
export const listEmployeeDocs = (company) =>
  User.find({ company, role: 'employee', isActive: true }).sort({ firstName: 1, lastName: 1 });

/**
 * Plain shape the roster rules and auto-scheduler work on (see roster.rules.js).
 * `leaveDates` are days of approved leave (see leave.service.js → approvedLeaveDates).
 */
export function toRuleEmployee(user, leaveDates = []) {
  return {
    leaveDates: [...leaveDates],
    id: idOf(user),
    name: `${user.firstName} ${user.lastName}`,
    position: user.position ?? '',
    skills: user.skills ?? [],
    dob: dobOf(user),
    minWeeklyHours: user.minWeeklyHours ?? undefined,
    maxWeeklyHours: user.maxWeeklyHours ?? undefined,
    availability: (user.availability ?? []).map(({ day, start, end }) => ({ day, start, end })),
    outlet: idOf(user.outlet),
    preferences: {
      outlets: (user.preferences?.outlets ?? []).map(idOf),
      times: user.preferences?.times ?? [],
    },
  };
}

/** What managers see about an employee. The date of birth stays private; `minor` is enough. */
export function presentEmployee(user, timeZone) {
  const age = ageOn(dobOf(user), todayIn(timeZone));
  return {
    id: idOf(user),
    firstName: user.firstName,
    lastName: user.lastName,
    name: `${user.firstName} ${user.lastName}`,
    employeeId: user.employeeId,
    position: user.position ?? '',
    skills: user.skills ?? [],
    employmentType: user.employmentType ?? null,
    baseRate: user.baseRate ?? null,
    outlet: idOf(user.outlet),
    minWeeklyHours: user.minWeeklyHours ?? null,
    maxWeeklyHours: user.maxWeeklyHours ?? null,
    availability: user.availability ?? [],
    minor: age !== null && age < WORKFORCE_POLICY.roster.minorAge,
  };
}

/** Loads an employee of the company or throws 404. */
export async function findEmployee(company, id) {
  const user = await User.findOne({ _id: id, company, role: 'employee', isActive: true });
  if (!user) throw AppError.notFound('EMPLOYEE_NOT_FOUND', 'That employee was not found.');
  return user;
}

/** Throws unless the outlet belongs to the company. */
export async function assertOutlet(company, id) {
  if (!(await Outlet.exists({ _id: id, company, isActive: true }))) {
    throw AppError.badRequest('VALIDATION_ERROR', 'Choose one of your outlets.', { outlet: 'Choose one of your outlets.' });
  }
}

export function createEmployeeService() {
  return {
    async list(user) {
      const docs = await listEmployeeDocs(user.company._id);
      return docs.map((d) => presentEmployee(d, timeZoneOf(user)));
    },

    /** Rostering settings a manager / HR can change. */
    async update(user, id, input) {
      const employee = await findEmployee(user.company._id, id);
      if (input.outlet) await assertOutlet(user.company._id, input.outlet);
      const min = input.minWeeklyHours !== undefined ? input.minWeeklyHours : employee.minWeeklyHours;
      const max = input.maxWeeklyHours !== undefined ? input.maxWeeklyHours : employee.maxWeeklyHours;
      if (min != null && max != null && min > max) {
        throw AppError.badRequest('VALIDATION_ERROR', 'Please fix the highlighted fields.', { minWeeklyHours: 'Minimum is above the maximum.' });
      }
      Object.assign(employee, input);
      await employee.save();
      return presentEmployee(employee, timeZoneOf(user));
    },
  };
}
