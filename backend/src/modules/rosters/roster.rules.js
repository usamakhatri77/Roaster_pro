import { WORKFORCE_POLICY, requiredBreakMinutes } from '../../config/workforce.policy.js';
import { addDays, dayNumber, formatDay, toMinutes, weekdayOf } from '../../lib/time.js';

/**
 * The roster compliance engine. Pure functions over plain objects, so it's easy to test and
 * reuse (roster view, publishing, auto-scheduling, approving swaps).
 *
 * Shift:    { id, employee: string|null, outlet: string, date, start, end, position }
 * Employee: { id, name, position, skills[], dob: 'YYYY-MM-DD'|null, minWeeklyHours?, maxWeeklyHours?,
 *             availability[{ day, start, end }], outlet, preferences? }
 * Issue:    { code, severity: 'error'|'warning', employee, shiftIds[], date, message }
 *
 * `error` issues block publishing; `warning` issues are shown but don't.
 */

const hoursLabel = (h) => `${h.toFixed(1)}h`;

/** Absolute minute span of a shift (minutes since epoch), handling overnight shifts. */
export function shiftSpan(shift) {
  const start = dayNumber(shift.date) * 1440 + toMinutes(shift.start);
  let minutes = toMinutes(shift.end) - toMinutes(shift.start);
  if (minutes <= 0) minutes += 1440;
  return { start, end: start + minutes, minutes };
}

export function paidHoursOf(shift, policy = WORKFORCE_POLICY) {
  const { minutes } = shiftSpan(shift);
  return (minutes - requiredBreakMinutes(minutes, policy)) / 60;
}

export function ageOn(dob, date) {
  if (!dob) return null;
  const years = Number(date.slice(0, 4)) - Number(dob.slice(0, 4));
  return date.slice(5) < dob.slice(5) ? years - 1 : years;
}

/** True when the shift fits inside one of the employee's availability windows (or they set none). */
export function isAvailable(employee, shift) {
  if (!employee.availability?.length) return true;
  const day = weekdayOf(shift.date);
  const start = toMinutes(shift.start);
  const end = start + shiftSpan(shift).minutes;
  return employee.availability.some((w) => {
    let wEnd = toMinutes(w.end);
    if (wEnd <= toMinutes(w.start)) wEnd += 1440;
    return w.day === day && toMinutes(w.start) <= start && end <= wEnd;
  });
}

/** True when the employee can work the shift's position (or either side leaves it unspecified). */
export function canCover(employee, position) {
  if (!position) return true;
  if (!employee.position && !employee.skills?.length) return true;
  return employee.position === position || Boolean(employee.skills?.includes(position));
}

/** Monday dates of every week in the range. */
const weeksOf = (from, days) => Array.from({ length: Math.ceil(days / 7) }, (_, i) => addDays(from, i * 7));

/**
 * Checks every rule for the shifts in [from, from + days). Pass neighbouring days' shifts too
 * so overlaps and rest gaps across the range edges are caught.
 *
 * @param {object} p
 * @param {object[]} p.shifts
 * @param {Map<string, object>} p.employees   by id
 * @param {string} p.from                     Monday 'YYYY-MM-DD'
 * @param {number} p.days
 * @param {(outletId: string) => string} [p.outletLabel]
 * @param {object} [policy]
 * @returns {object[]} issues, errors first
 */
export function checkRoster({ shifts, employees, from, days, outletLabel = () => '' }, policy = WORKFORCE_POLICY) {
  const R = policy.roster;
  const first = dayNumber(from);
  const last = first + days - 1;
  const inRange = (s) => {
    const d = dayNumber(s.date);
    return d >= first && d <= last;
  };
  const issues = [];
  const add = (severity, code, employee, list, message) =>
    issues.push({ severity, code, employee, shiftIds: list.map((s) => s.id), date: list[0]?.date ?? from, message });

  const byEmployee = new Map();
  for (const s of shifts) {
    if (!s.employee) continue;
    if (!byEmployee.has(s.employee)) byEmployee.set(s.employee, []);
    byEmployee.get(s.employee).push(s);
  }

  for (const [employeeId, emp] of employees) {
    const list = byEmployee.get(employeeId) ?? [];
    const sorted = [...list].sort((a, b) => shiftSpan(a).start - shiftSpan(b).start);

    // Overlaps (double-booking, including across outlets) and short rest between days.
    for (let i = 1; i < sorted.length; i += 1) {
      const a = sorted[i - 1];
      const b = sorted[i];
      if (!inRange(a) && !inRange(b)) continue;
      const gap = shiftSpan(b).start - shiftSpan(a).end;
      if (gap < 0) {
        const where = [a, b].map((s) => `${s.start}–${s.end}${outletLabel(s.outlet) ? ` ${outletLabel(s.outlet)}` : ''}`).join(' and ');
        add('error', 'OVERLAP', employeeId, [a, b], `Double-booked on ${formatDay(b.date)} — ${where}.`);
      } else if (a.date !== b.date && gap < R.minRestHours * 60) {
        add('warning', 'SHORT_REST', employeeId, [a, b], `Only ${hoursLabel(gap / 60)} rest before ${formatDay(b.date)} — the minimum is ${R.minRestHours}h.`);
      }
    }

    for (const s of sorted.filter(inRange)) {
      const { minutes } = shiftSpan(s);
      if (emp.leaveDates?.includes(s.date)) {
        add('error', 'ON_LEAVE', employeeId, [s], `On approved leave ${formatDay(s.date)}.`);
      }
      const age = ageOn(emp.dob, s.date);
      if (age !== null && age < R.minorAge) {
        const endsAt = toMinutes(s.start) + minutes;
        if (endsAt > toMinutes(R.minorLatestEnd)) {
          add('error', 'MINOR_HOURS', employeeId, [s], `Under ${R.minorAge} — ${formatDay(s.date)} shift ends after ${R.minorLatestEnd}, breaching award hours.`);
        }
      }
      if (minutes > R.maxShiftHours * 60) {
        add('error', 'SHIFT_TOO_LONG', employeeId, [s], `${formatDay(s.date)} shift is ${hoursLabel(minutes / 60)} — the maximum is ${R.maxShiftHours}h.`);
      }
      if (!isAvailable(emp, s)) {
        add('warning', 'UNAVAILABLE', employeeId, [s], `Not available ${formatDay(s.date)} ${s.start}–${s.end}.`);
      }
      if (!canCover(emp, s.position)) {
        add('warning', 'SKILL_MISMATCH', employeeId, [s], `Not set up to work as ${s.position} (${formatDay(s.date)}).`);
      }
    }

    // Weekly hour limits.
    const max = emp.maxWeeklyHours ?? R.weeklyMaxHours;
    const min = emp.minWeeklyHours ?? 0;
    for (const monday of weeksOf(from, days)) {
      const start = dayNumber(monday);
      const week = sorted.filter((s) => dayNumber(s.date) >= start && dayNumber(s.date) < start + 7);
      const hours = week.reduce((sum, s) => sum + paidHoursOf(s, policy), 0);
      if (hours > max) {
        add('error', 'OVER_MAX_HOURS', employeeId, week, `${hoursLabel(hours)} rostered in the week of ${formatDay(monday)} — the cap is ${max}h.`);
      } else if (min > 0 && hours < min) {
        add('warning', 'UNDER_MIN_HOURS', employeeId, week.length ? week : [{ id: null, date: monday }], `${hoursLabel(hours)} rostered in the week of ${formatDay(monday)} — the minimum is ${min}h.`);
      }
    }
  }

  for (const i of issues) i.shiftIds = i.shiftIds.filter(Boolean);
  return issues.sort((a, b) => (a.severity === b.severity ? a.date.localeCompare(b.date) : a.severity === 'error' ? -1 : 1));
}

/**
 * Would giving `shift` to `employee` break a blocking rule? Used by auto-scheduling and when a
 * manager approves a swap or claim. Returns the blocking issues (empty = fine).
 *
 * @param {object[]} employeeShifts the employee's other shifts around that week
 * @param {{ strict?: boolean }} [opts] strict also blocks on availability and skills (auto-scheduling)
 */
export function blockingIssues(employee, shift, employeeShifts, { strict = false } = {}, policy = WORKFORCE_POLICY) {
  const candidate = { ...shift, id: shift.id ?? '__candidate', employee: employee.id };
  const monday = addDays(shift.date, -weekdayOf(shift.date));
  const issues = checkRoster(
    {
      shifts: [...employeeShifts.filter((s) => s.id !== candidate.id), candidate],
      employees: new Map([[employee.id, employee]]),
      from: monday,
      days: 7,
    },
    policy,
  );
  const hard = strict ? new Set(['UNAVAILABLE', 'SKILL_MISMATCH']) : new Set();
  return issues.filter((i) => i.shiftIds.includes(candidate.id) && (i.severity === 'error' || hard.has(i.code)));
}
