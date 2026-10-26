/**
 * Local-date helpers. Rosters work in 'YYYY-MM-DD' strings in the workplace's time zone
 * (mirrors the API's src/lib/time.js), so no Date object ever shifts a day by accident.
 */
const DAY_MS = 86_400_000;
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const WEEKDAYS_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
const fromDayNumber = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

export const addDays = (date: string, n: number) => fromDayNumber(dayNumber(date) + n);
/** 0 = Monday … 6 = Sunday */
export const weekdayOf = (date: string) => (((dayNumber(date) + 3) % 7) + 7) % 7;
export const mondayOf = (date: string) => addDays(date, -weekdayOf(date));
export const dateRange = (from: string, days: number) => Array.from({ length: days }, (_, i) => addDays(from, i));
export const daysBetween = (a: string, b: string) => dayNumber(b) - dayNumber(a);

/** Today's date in a time zone (defaults to the browser's). */
export function todayIn(timeZone?: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

const parts = (date: string) => ({ d: Number(date.slice(8)), m: Number(date.slice(5, 7)) - 1, y: date.slice(0, 4) });

/** "Mon 14 Sep" */
export const formatDay = (date: string) => `${WEEKDAYS[weekdayOf(date)]} ${parts(date).d} ${MONTHS[parts(date).m]}`;
/** "14 Sep" */
export const formatShortDate = (date: string) => `${parts(date).d} ${MONTHS[parts(date).m]}`;
/** "Tuesday, 15 September 2026" */
export const formatLongDate = (date: string) => `${WEEKDAYS_LONG[weekdayOf(date)]}, ${parts(date).d} ${MONTHS_LONG[parts(date).m]} ${parts(date).y}`;

/** "14 – 20 September 2026" / "28 Sep – 11 Oct 2026" */
export function formatRange(from: string, to: string) {
  const a = parts(from);
  const b = parts(to);
  if (a.m === b.m && a.y === b.y) return `${a.d} – ${b.d} ${MONTHS_LONG[b.m]} ${b.y}`;
  if (a.y === b.y) return `${a.d} ${MONTHS[a.m]} – ${b.d} ${MONTHS[b.m]} ${b.y}`;
  return `${a.d} ${MONTHS[a.m]} ${a.y} – ${b.d} ${MONTHS[b.m]} ${b.y}`;
}

/** ISO week number, e.g. 38. */
export function isoWeek(date: string) {
  const thursday = addDays(date, 3 - weekdayOf(date));
  const jan4 = `${thursday.slice(0, 4)}-01-04`;
  return 1 + Math.round(daysBetween(mondayOf(jan4), mondayOf(thursday)) / 7);
}

/** Local "HH:MM" of an ISO instant in a time zone. */
export function timeIn(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}
