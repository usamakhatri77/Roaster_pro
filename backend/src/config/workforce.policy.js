/**
 * Every tunable workforce rule in one place: rostering compliance, breaks, award pay
 * categories, clocking windows and geofencing. Services and the pure rule engines read
 * from here — change behaviour here, not in code.
 *
 * The defaults follow the Fair Work Hospitality Award loosely. They are demo values, not
 * legal advice: have them checked against the award your business actually uses.
 */
export const WORKFORCE_POLICY = {
  /** Used when a company has no `timeZone` of its own. */
  defaultTimeZone: 'Australia/Sydney',

  roster: {
    /** Weekly paid-hour cap for employees without their own `maxWeeklyHours`. Exceeding it blocks publishing. */
    weeklyMaxHours: 38,
    /** Employees under this age get the minor rules below. */
    minorAge: 18,
    /** Under-18s must finish by this time (local). Later finishes block publishing. */
    minorLatestEnd: '21:00',
    /** A single shift longer than this blocks publishing. */
    maxShiftHours: 12,
    /** Less rest than this between shifts on different days is a warning. */
    minRestHours: 10,
    /** View lengths the roster builder may request. */
    viewDays: [7, 14, 28],
  },

  /**
   * Unpaid meal breaks inserted automatically, by shift length. The largest matching rule wins.
   * An 8h shift → 30 min break → 7.5 paid hours.
   */
  breaks: [
    { overHours: 5, minutes: 30 },
    { overHours: 10, minutes: 60 },
  ],

  pay: {
    /** Pay multipliers per category (× base rate). */
    multipliers: {
      ordinary: 1,
      evening: 1.1,
      saturday: 1.25,
      sunday: 1.5,
      publicHoliday: 2.5,
      overtime1: 1.5,
      overtime2: 2,
    },
    /** Weekday work from this time until midnight is "evening". */
    eveningFrom: '19:00',
    /** Paid hours in one shift beyond this are overtime. */
    dailyOrdinaryHours: 7.6,
    /** The first N overtime hours use `overtime1`, the rest `overtime2`. */
    overtime1Hours: 2,
    /** Alert managers and the employee when projected weekly hours reach this. */
    weeklyOvertimeAlertHours: 36,
    /** NSW public holidays. Keep this list current each year (or load it per state). */
    publicHolidays: {
      '2026-01-01': "New Year's Day",
      '2026-01-26': 'Australia Day',
      '2026-04-03': 'Good Friday',
      '2026-04-04': 'Easter Saturday',
      '2026-04-05': 'Easter Sunday',
      '2026-04-06': 'Easter Monday',
      '2026-04-25': 'Anzac Day',
      '2026-06-08': "King's Birthday",
      '2026-10-05': 'Labour Day',
      '2026-12-25': 'Christmas Day',
      '2026-12-26': 'Boxing Day',
      '2026-12-28': 'Boxing Day (additional)',
      '2027-01-01': "New Year's Day",
      '2027-01-26': 'Australia Day',
    },
  },

  clock: {
    /** How early before a rostered start an employee may clock in. */
    earlyMinutes: 30,
    /** Minutes after the rostered start before a clock-in counts as late. */
    lateGraceMinutes: 5,
    /** Allow clocking in with no rostered shift (flagged for the manager). */
    allowUnrostered: true,
  },

  geofence: {
    /**
     * Module 04 is optional. `true` blocks clock-in outside the fence (and raises an alert);
     * `false` lets it through but flags the timesheet and still raises the alert.
     */
    enforce: true,
    /** Radius for new outlets. Each outlet can override it. */
    defaultRadiusM: 150,
    /** GPS fixes less accurate than this are ignored and the request IP is checked instead. */
    maxAccuracyM: 100,
  },
};

/** Paid-break minutes the policy requires for a shift of `minutes` length. */
export function requiredBreakMinutes(minutes, policy = WORKFORCE_POLICY) {
  const hours = minutes / 60;
  return policy.breaks.reduce((best, rule) => (hours > rule.overHours ? Math.max(best, rule.minutes) : best), 0);
}
