import { WORKFORCE_POLICY, requiredBreakMinutes } from '../config/workforce.policy.js';
import { dayNumber, fromDayNumber, toMinutes, weekdayOfDay } from './time.js';

export const HOUR_CATEGORIES = ['ordinary', 'evening', 'saturday', 'sunday', 'publicHoliday', 'overtime1', 'overtime2'];

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Award interpretation: splits a worked period into pay categories. Pure — the same
 * function prices a planned shift (roster wage cost) and an actual timesheet (pay run).
 *
 * 1. Every worked minute gets a category: public holiday › Sunday › Saturday › weekday evening › ordinary.
 * 2. Minutes inside recorded breaks are dropped. If the breaks taken are shorter than the
 *    policy requires, the shortfall is deducted from the middle of the shift (automatic break).
 * 3. Paid minutes beyond `dailyOrdinaryHours` become overtime (first `overtime1Hours` at 1.5×, then 2×).
 *
 * DST: walks wall-clock minutes from the local start, so a shift that spans a DST change is off
 * by that hour. Acceptable for hospitality rosters; revisit if overnight work is common.
 *
 * @param {object} period
 * @param {string} period.date         local start date 'YYYY-MM-DD'
 * @param {number} period.startMinute  local minute of day the period starts
 * @param {number} period.minutes      elapsed minutes
 * @param {Array<[number, number]>} [period.breaks]  breaks as [from, to) minute offsets from the start
 * @param {object} [policy]
 * @returns {{ workedMinutes: number, breakMinutes: number, paidHours: number,
 *             hours: Record<string, number>, weightedHours: number }}
 *          `weightedHours` × base rate = estimated gross pay.
 */
export function classifyHours({ date, startMinute, minutes, breaks = [] }, policy = WORKFORCE_POLICY) {
  const total = Math.max(0, Math.round(minutes));
  const onBreak = new Uint8Array(total);
  for (const [from, to] of breaks) {
    for (let i = Math.max(0, Math.round(from)); i < Math.min(total, Math.round(to)); i += 1) onBreak[i] = 1;
  }

  const { pay } = policy;
  const eveningFrom = toMinutes(pay.eveningFrom);
  const firstDay = dayNumber(date);
  const dayCategory = new Map();
  const categoryOfDay = (n) => {
    if (!dayCategory.has(n)) {
      const wd = weekdayOfDay(n);
      dayCategory.set(n, pay.publicHolidays[fromDayNumber(n)] ? 'publicHoliday' : wd === 6 ? 'sunday' : wd === 5 ? 'saturday' : null);
    }
    return dayCategory.get(n);
  };

  const minutesByCategory = [];
  let taken = 0;
  for (let i = 0; i < total; i += 1) {
    if (onBreak[i]) {
      taken += 1;
      continue;
    }
    const abs = startMinute + i;
    const day = firstDay + Math.floor(abs / 1440);
    minutesByCategory.push(categoryOfDay(day) ?? (abs % 1440 >= eveningFrom ? 'evening' : 'ordinary'));
  }

  const shortfall = Math.max(0, requiredBreakMinutes(total, policy) - taken);
  if (shortfall) minutesByCategory.splice(Math.max(0, Math.floor((minutesByCategory.length - shortfall) / 2)), shortfall);

  const ordinaryLimit = Math.round(pay.dailyOrdinaryHours * 60);
  const tier1 = Math.round(pay.overtime1Hours * 60);
  for (let i = ordinaryLimit; i < minutesByCategory.length; i += 1) {
    minutesByCategory[i] = i - ordinaryLimit < tier1 ? 'overtime1' : 'overtime2';
  }

  const hours = Object.fromEntries(HOUR_CATEGORIES.map((c) => [c, 0]));
  for (const c of minutesByCategory) hours[c] += 1 / 60;
  let weightedHours = 0;
  for (const c of HOUR_CATEGORIES) {
    hours[c] = round2(hours[c]);
    weightedHours += hours[c] * pay.multipliers[c];
  }

  return {
    workedMinutes: total,
    breakMinutes: total - minutesByCategory.length,
    paidHours: round2(minutesByCategory.length / 60),
    hours,
    weightedHours: round2(weightedHours),
  };
}

/** Adds category hour maps together. */
export function sumHours(list) {
  const out = Object.fromEntries(HOUR_CATEGORIES.map((c) => [c, 0]));
  for (const h of list) for (const c of HOUR_CATEGORIES) out[c] = round2(out[c] + (h?.[c] ?? 0));
  return out;
}
