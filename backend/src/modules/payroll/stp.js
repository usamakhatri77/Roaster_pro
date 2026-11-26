import crypto from 'node:crypto';
import { PAYROLL_POLICY } from '../../config/payroll.policy.js';

/**
 * Single Touch Payroll Phase 2. `buildPayEvent` produces the pay event the ATO expects (payer,
 * period, and per payee: gross by income type, PAYG withheld, super and year-to-date totals).
 *
 * `lodge` is where an ATO-approved sending service provider (SSP) plugs in. In `simulate` mode
 * (the default, see payroll.policy.js) nothing is sent: it returns a local receipt marked as
 * simulated, so the workflow can be exercised end to end without lodging anything real.
 */

export function buildPayEvent({ company, run, items }) {
  return {
    eventType: 'PAYEVNT',
    phase: 2,
    submissionType: 'Submit',
    payer: { abn: company.abn || null, name: company.name },
    payPeriod: { start: run.periodStart, end: run.periodEnd, paymentDate: run.payDate },
    totals: { gross: run.totals.gross, paygWithheld: run.totals.payg, super: run.totals.super, payees: items.length },
    payees: items.map((i) => ({
      payeeId: i.employeeId,
      name: i.name,
      tfnProvided: i.hasTfn,
      employmentBasis: { full_time: 'F', part_time: 'P', casual: 'C' }[i.employmentType] ?? 'F',
      incomeType: 'SAW', // salary and wages
      period: {
        gross: i.gross,
        paygWithheld: i.payg,
        hecsHelp: i.hecsHelp ?? 0,
        super: i.super,
        breakdown: {
          ordinary: i.lines.filter((l) => l.kind === 'earning' && !l.key.startsWith('overtime')).reduce((s, l) => s + l.amount, 0),
          overtime: i.lines.filter((l) => l.key.startsWith('overtime')).reduce((s, l) => s + l.amount, 0),
          paidLeave: i.lines.filter((l) => l.kind === 'leave').reduce((s, l) => s + l.amount, 0),
          bonus: i.lines.filter((l) => l.kind === 'bonus').reduce((s, l) => s + l.amount, 0),
        },
      },
      ytd: i.ytd,
    })),
  };
}

/** Lodges the event. Returns `{ receipt, mode, status }`. */
export async function lodge(event, { mode = PAYROLL_POLICY.stp.mode } = {}) {
  if (mode !== 'simulate') {
    throw new Error('Real STP lodgement needs a sending service provider — connect one in modules/payroll/stp.js.');
  }
  const date = event.payPeriod.paymentDate.replace(/-/g, '');
  return { receipt: `SIM-STP-${date}-${crypto.randomInt(1000, 9999)}`, mode, status: 'accepted' };
}
