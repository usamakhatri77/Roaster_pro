/**
 * Wall-clock helpers.
 *
 * Rosters are planned in local time ("Mon 06:00 at Sydney CBD"), so a shift stores a local
 * date ('YYYY-MM-DD') and 'HH:MM' times. Clock events are real instants (Date) and are
 * converted with the company time zone. Dates are handled as day numbers so no Date object
 * ever carries a misleading time zone.
 */
const DAY_MS = 86_400_000;

export const MINUTES_PER_DAY = 1440;

/** '06:30' → 390 */
export const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** 390 → '06:30' (wraps past midnight) */
export const toHHMM = (minutes) => {
  const m = ((Math.round(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** Days since 1970-01-01 for a 'YYYY-MM-DD' string. */
export const dayNumber = (date) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
export const fromDayNumber = (n) => new Date(n * DAY_MS).toISOString().slice(0, 10);
export const addDays = (date, n) => fromDayNumber(dayNumber(date) + n);

/** 0 = Monday … 6 = Sunday. 1970-01-01 was a Thursday. */
export const weekdayOfDay = (n) => (((n + 3) % 7) + 7) % 7;
export const weekdayOf = (date) => weekdayOfDay(dayNumber(date));
export const mondayOf = (date) => addDays(date, -weekdayOf(date));

export const isIsoDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** Every date from `from` for `days` days. */
export const dateRange = (from, days) => Array.from({ length: days }, (_, i) => addDays(from, i));

/** Local calendar date and minute of day of an instant in a time zone. */
export function localParts(instant, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(instant)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** The instant at which the wall clock in `timeZone` reads `date` at `minutes` past midnight. */
export function zonedInstant(date, minutes, timeZone) {
  const wall = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  let guess = wall;
  // Two passes settle the zone offset, including on DST change days.
  for (let i = 0; i < 2; i += 1) {
    const seen = localParts(new Date(guess), timeZone);
    guess += wall - (Date.parse(`${seen.date}T00:00:00Z`) + seen.minutes * 60_000);
  }
  return new Date(guess);
}

export const todayIn = (timeZone) => localParts(new Date(), timeZone).date;

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2026-09-14' → "Mon 14 Sep" */
export const formatDay = (date) => `${WEEKDAYS[weekdayOf(date)]} ${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
