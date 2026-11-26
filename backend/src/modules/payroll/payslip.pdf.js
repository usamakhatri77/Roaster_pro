import { PAYROLL_POLICY } from '../../config/payroll.policy.js';
import { createPdf } from '../../lib/pdf.js';
import { formatDay } from '../../lib/time.js';

const BRAND = '#4318FF';
const HEADING = '#1B2559';
const MUTED = '#707EAE';
const LINE = '#E9EDF7';
const money = (n) => (n ?? 0).toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
const hrs = (h) => (h == null ? '' : `${h.toFixed(2)}h`);
const longDate = (d) => `${formatDay(d)} ${d.slice(0, 4)}`;

/**
 * A Fair Work compliant payslip: employer and ABN, employee, period and pay date, every rate and
 * hours worked at it, penalties and loadings, gross and net, tax withheld, super and the fund.
 */
export function renderPayslipPdf({ company, run, item }) {
  const pdf = createPdf({ title: `Payslip ${item.employee.name} ${run.periodEnd}` });
  const L = 40;
  const R = pdf.width - 40;
  let y = 0;

  // Header band.
  pdf.rect(0, 0, pdf.width, 118, { fill: BRAND });
  pdf.text(company.name, L, 46, { size: 18, bold: true, color: '#FFFFFF' });
  pdf.text(company.abn ? `ABN ${company.abn}` : 'Payslip', L, 66, { size: 10, color: '#DCD3FF' });
  pdf.text('PAYSLIP', R, 46, { size: 11, bold: true, color: '#FFFFFF', align: 'right' });
  pdf.text(`${longDate(run.periodStart)} – ${longDate(run.periodEnd)}`, R, 66, { size: 10, color: '#DCD3FF', align: 'right' });
  pdf.text('Net payment', L, 94, { size: 9, color: '#DCD3FF' });
  pdf.text(money(item.net), R, 98, { size: 20, bold: true, color: '#FFFFFF', align: 'right' });

  // Employee block.
  y = 150;
  const kv = (label, value, x, top) => {
    pdf.text(label, x, top, { size: 8, color: MUTED });
    pdf.text(value || '—', x, top + 14, { size: 10, bold: true, color: HEADING, maxWidth: 160 });
  };
  kv('Employee', item.employee.name, L, y);
  kv('Employee number', item.employee.employeeId, L + 175, y);
  kv('Date paid', longDate(run.payDate), L + 350, y);
  y += 38;
  kv('Position', [item.employee.position, item.employee.outlet].filter(Boolean).join(' · '), L, y);
  kv('Employment', { full_time: 'Full-time', part_time: 'Part-time', casual: 'Casual' }[item.employmentType] ?? '', L + 175, y);
  kv('Paid into', item.bank ? `${item.bank.bsb} •••• ${item.bank.last4}` : 'No account on file', L + 350, y);

  // Earnings table.
  y += 50;
  const cols = { label: L, hours: 330, rate: 420, amount: R };
  const header = (title) => {
    pdf.text(title, cols.label, y, { size: 8, bold: true, color: MUTED });
    pdf.text('HOURS', cols.hours, y, { size: 8, bold: true, color: MUTED, align: 'right' });
    pdf.text('RATE', cols.rate, y, { size: 8, bold: true, color: MUTED, align: 'right' });
    pdf.text('AMOUNT', cols.amount, y, { size: 8, bold: true, color: MUTED, align: 'right' });
    y += 8;
    pdf.line(L, y, R, y);
    y += 16;
  };
  const row = (label, hours, rate, amount, { bold = false, color = HEADING } = {}) => {
    pdf.text(label, cols.label, y, { size: 10, bold, color, maxWidth: 240 });
    if (hours) pdf.text(hours, cols.hours, y, { size: 10, color: MUTED, align: 'right' });
    if (rate) pdf.text(rate, cols.rate, y, { size: 10, color: MUTED, align: 'right' });
    pdf.text(amount, cols.amount, y, { size: 10, bold, color, align: 'right' });
    y += 8;
    pdf.line(L, y, R, y);
    y += 16;
  };

  header('EARNINGS');
  for (const l of item.lines) {
    const rate = l.rate != null ? `${money(l.rate * l.multiplier)}/h` : '';
    row(l.label, hrs(l.hours), rate, money(l.amount));
  }
  row('Gross pay', '', '', money(item.gross), { bold: true });

  y += 10;
  header('DEDUCTIONS & CONTRIBUTIONS');
  row('PAYG withholding', '', 'ATO tables', `-${money(item.payg)}`, { color: '#EE5D50' });
  if (item.hecsHelp > 0) row('HECS/HELP repayment', '', 'ATO rates', `-${money(item.hecsHelp)}`, { color: '#EE5D50' });
  row('Net pay', '', '', money(item.net), { bold: true, color: '#01B574' });
  row(`Superannuation (${PAYROLL_POLICY.superRate * 100}% of ${money(item.ote)})`, '', item.superFund || 'Default fund', money(item.super));

  // Year to date and leave.
  y += 12;
  const box = (label, value, x, w) => {
    pdf.rect(x, y, w, 46, { fill: '#F4F7FE' });
    pdf.text(label, x + 12, y + 18, { size: 8, color: MUTED });
    pdf.text(value, x + 12, y + 36, { size: 11, bold: true, color: HEADING });
  };
  const w = (R - L - 30) / 4;
  box('YTD gross', money(item.ytd?.gross), L, w);
  box('YTD PAYG', money(item.ytd?.payg), L + (w + 10), w);
  box('YTD super', money(item.ytd?.super), L + (w + 10) * 2, w);
  box('YTD net', money(item.ytd?.net), L + (w + 10) * 3, w);
  y += 62;
  if (item.balances) {
    pdf.text('LEAVE BALANCES', L, y, { size: 8, bold: true, color: MUTED });
    y += 16;
    pdf.text(`Annual ${item.balances.annual.toFixed(2)}h  ·  Personal / carer's ${item.balances.personal.toFixed(2)}h  ·  Long service ${item.balances.longService.toFixed(2)}h`, L, y, { size: 10, color: HEADING });
    y += 24;
  }

  pdf.text('Issued by RosterPro. Keep this payslip for your records — it is required under the Fair Work Act 2009.', L, pdf.height - 40, { size: 8, color: MUTED });
  return pdf.toBuffer();
}
