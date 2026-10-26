import { WORKFORCE_POLICY } from '../../config/workforce.policy.js';
import { dayNumber, toMinutes, weekdayOf, addDays } from '../../lib/time.js';
import { blockingIssues, paidHoursOf } from './roster.rules.js';

/** morning < 10:00 ≤ midday < 14:00 ≤ evening */
export const timeOfDay = (start) => {
  const m = toMinutes(start);
  return m < 600 ? 'morning' : m < 840 ? 'midday' : 'evening';
};

/**
 * Fills open shifts with the best available person. Greedy and explainable:
 *
 * A candidate must pass every blocking rule plus availability and skills (see
 * `blockingIssues(..., { strict: true })`). Among those, the highest score wins:
 *   +3 works at the shift's outlet   +2 prefers that outlet   +1 prefers that time of day
 *   +2 still under their minimum hours   −1 per 10h already rostered that week (spreads hours)
 *
 * @param {object} p
 * @param {object[]} p.openShifts   shifts with `employee: null`
 * @param {object[]} p.shifts       all other shifts around the period (for the rules)
 * @param {object[]} p.employees    rule-shaped employees (see roster.rules.js)
 * @returns {{ assignments: Array<{ shiftId: string, employeeId: string }>, unfilled: string[] }}
 */
export function autoSchedule({ openShifts, shifts, employees }, policy = WORKFORCE_POLICY) {
  const working = shifts.filter((s) => s.employee);
  const assignments = [];
  const unfilled = [];

  const weekHours = (employeeId, date) => {
    const monday = dayNumber(addDays(date, -weekdayOf(date)));
    return working
      .filter((s) => s.employee === employeeId && dayNumber(s.date) >= monday && dayNumber(s.date) < monday + 7)
      .reduce((sum, s) => sum + paidHoursOf(s, policy), 0);
  };

  const ordered = [...openShifts].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  for (const shift of ordered) {
    let best = null;
    for (const emp of employees) {
      const mine = working.filter((s) => s.employee === emp.id);
      if (blockingIssues(emp, shift, mine, { strict: true }, policy).length) continue;
      const hours = weekHours(emp.id, shift.date);
      const score =
        (emp.outlet === shift.outlet ? 3 : 0) +
        (emp.preferences?.outlets?.includes(shift.outlet) ? 2 : 0) +
        (emp.preferences?.times?.includes(timeOfDay(shift.start)) ? 1 : 0) +
        ((emp.minWeeklyHours ?? 0) > hours ? 2 : 0) -
        hours / 10;
      if (!best || score > best.score) best = { emp, score };
    }
    if (!best) {
      unfilled.push(shift.id);
      continue;
    }
    assignments.push({ shiftId: shift.id, employeeId: best.emp.id });
    working.push({ ...shift, employee: best.emp.id });
  }
  return { assignments, unfilled };
}
