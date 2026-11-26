import { PAYROLL_POLICY } from '../../config/payroll.policy.js';
import { WORKFORCE_POLICY } from '../../config/workforce.policy.js';
import { addDays, dayNumber } from '../../lib/time.js';

/**
 * Gross-to-net for one employee and one pay period. Pure — no database — so it is unit-tested
 * directly and the same numbers come out every time a run is recalculated.
 */

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Pay categories in payslip order: [key, label]. Multipliers come from the workforce policy. */
export const EARNING_CATEGORIES = [
  ['ordinary', 'Ordinary hours'],
  ['evening', 'Evening penalty'],
  ['saturday', 'Saturday penalty'],
  ['sunday', 'Sunday penalty'],
  ['publicHoliday', 'Public holiday'],
  ['overtime1', 'Overtime'],
  ['overtime2', 'Overtime'],
];
const PENALTY_KEYS = ['evening', 'saturday', 'sunday', 'publicHoliday'];
const OVERTIME_KEYS = ['overtime1', 'overtime2'];

/**
 * HECS/HELP repayment withholding for a period's gross. Annualises the gross to find the ATO
 * repayment rate, then applies that rate to the period gross.
 */
export function hecsHelpWithholding(gross, { periodDays = 14 } = {}, policy = PAYROLL_POLICY) {
  if (gross <= 0) return 0;
  const annualised = gross * (365 / periodDays);
  const rate = policy.hecsHelp.rates.find(([threshold]) => annualised < threshold)?.[1] ?? 0;
  if (!rate) return 0;
  return round2(gross * rate);
}

/**
 * PAYG withholding for a period's gross (ATO Schedule 1 formula, see payroll.policy.js).
 * Fortnightly = the weekly amount for half the earnings × 2.
 *
 * @param {number} gross    earnings this period
 * @param {object} opts
 * @param {number} [opts.periodDays=14]
 * @param {boolean} [opts.hasTfn=true]
 * @param {boolean} [opts.taxFreeThreshold=true]
 */
export function paygWithholding(gross, { periodDays = PAYROLL_POLICY.periodDays, hasTfn = true, taxFreeThreshold = true } = {}, policy = PAYROLL_POLICY) {
  if (gross <= 0) return 0;
  if (!hasTfn) return Math.floor(gross * policy.tax.noTfnRate);
  const weeks = periodDays / 7;
  const x = Math.floor(gross / weeks) + 0.99;
  const scale = taxFreeThreshold ? policy.tax.scale2 : policy.tax.scale1;
  const [, a, b] = scale.find(([upTo]) => x < upTo);
  return Math.max(0, Math.round(a * x - b)) * weeks;
}

/**
 * @param {object} input
 * @param {number} input.rate               base hourly rate
 * @param {string} input.employmentType     full_time | part_time | casual
 * @param {boolean} input.hasTfn
 * @param {boolean} input.taxFreeThreshold
 * @param {Record<string, number>} input.hours   worked hours by category (from timesheets)
 * @param {Array<{ type: string, label: string, hours: number, loading?: boolean }>} [input.leave]  paid leave taken
 * @param {number} [input.bonusMultiplier]  > 1 pays (multiplier − 1) × ordinary-time earnings once
 * @returns {{ lines, ordinaryHours, penaltyHours, overtimeHours, leaveHours, gross, ote, payg, super, net, accrual }}
 */
export function calculatePay({ rate, employmentType, hasTfn = true, taxFreeThreshold = true, hasHecsHelp = false, hours = {}, leave = [], bonusMultiplier = 1 }, policy = PAYROLL_POLICY, workforce = WORKFORCE_POLICY) {
  const M = workforce.pay.multipliers;
  const lines = [];
  for (const [key, label] of EARNING_CATEGORIES) {
    const h = hours[key] ?? 0;
    if (!h) continue;
    const multiplier = M[key] ?? 1;
    lines.push({ key, kind: 'earning', label: key === 'ordinary' ? label : `${label} (${multiplier}×)`, hours: round2(h), rate, multiplier, amount: round2(h * rate * multiplier) });
  }
  for (const l of leave) {
    if (!l.hours) continue;
    lines.push({ key: `leave_${l.type}`, kind: 'leave', label: l.label, hours: round2(l.hours), rate, multiplier: 1, amount: round2(l.hours * rate) });
    if (l.loading) {
      lines.push({ key: `loading_${l.type}`, kind: 'leave', label: `Leave loading (${Math.round(policy.leave.annualLoading * 1000) / 10}%)`, hours: round2(l.hours), rate, multiplier: policy.leave.annualLoading, amount: round2(l.hours * rate * policy.leave.annualLoading) });
    }
  }

  const sum = (pred) => round2(lines.filter(pred).reduce((s, l) => s + l.amount, 0));
  const workedOrdinaryTime = sum((l) => l.kind === 'earning' && !OVERTIME_KEYS.includes(l.key));
  if (bonusMultiplier > 1 && workedOrdinaryTime > 0) {
    lines.push({ key: 'bonus', kind: 'bonus', label: `Performance bonus (${bonusMultiplier}×)`, hours: null, rate: null, multiplier: bonusMultiplier - 1, amount: round2(workedOrdinaryTime * (bonusMultiplier - 1)) });
  }

  const gross = sum(() => true);
  // Ordinary time earnings: everything except overtime. Super is paid on OTE.
  const ote = sum((l) => !OVERTIME_KEYS.includes(l.key));
  const payg = paygWithholding(gross, { periodDays: policy.periodDays, hasTfn, taxFreeThreshold }, policy);
  const hecsHelp = hasHecsHelp ? hecsHelpWithholding(gross, { periodDays: policy.periodDays }, policy) : 0;
  const superAmount = round2(ote * policy.superRate);

  const h = (keys) => round2(keys.reduce((s, k) => s + (hours[k] ?? 0), 0));
  const ordinaryHours = h(['ordinary']);
  const penaltyHours = h(PENALTY_KEYS);
  const overtimeHours = h(OVERTIME_KEYS);
  const leaveHours = round2(leave.reduce((s, l) => s + (l.hours ?? 0), 0));

  // Leave accrues on ordinary time worked and paid leave taken — not overtime, and not for casuals.
  const accrualBase = ordinaryHours + penaltyHours + leaveHours;
  const accrues = policy.leave.accruingTypes.includes(employmentType);
  const accrual = Object.fromEntries(Object.entries(policy.leave.accrualPerHour).map(([k, perHour]) => [k, accrues ? round2(accrualBase * perHour) : 0]));

  return { lines, ordinaryHours, penaltyHours, overtimeHours, leaveHours, gross, ote, payg, hecsHelp, super: superAmount, net: round2(gross - payg - hecsHelp), accrual };
}

/** The fortnight containing `date`, given any period start (a Monday). */
export function periodContaining(date, anchor, periodDays = PAYROLL_POLICY.periodDays) {
  const offset = dayNumber(date) - dayNumber(anchor);
  const from = addDays(anchor, Math.floor(offset / periodDays) * periodDays);
  return { from, to: addDays(from, periodDays - 1) };
}

/** First day of the Australian financial year a date falls in. */
export function financialYearStart(date, policy = PAYROLL_POLICY) {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const start = m >= policy.financialYearStartMonth ? y : y - 1;
  return `${start}-${String(policy.financialYearStartMonth).padStart(2, '0')}-01`;
}
