import ExcelJS from 'exceljs';
import { PAYROLL_POLICY } from '../../config/payroll.policy.js';
import { WORKFORCE_POLICY } from '../../config/workforce.policy.js';
import { createPdf } from '../../lib/pdf.js';
import { addDays, dayNumber, formatDay, mondayOf, todayIn } from '../../lib/time.js';
import { timeZoneOf } from '../employees/employee.service.js';
import { Outlet } from '../outlets/outlet.model.js';
import { financialYearStart } from '../payroll/pay.engine.js';
import { paygWithholding } from '../payroll/pay.engine.js';
import { PayRun } from '../payroll/pay-run.model.js';
import { plannedHours } from '../rosters/roster.service.js';
import { Shift } from '../rosters/shift.model.js';
import { TimeEntry } from '../timesheets/time-entry.model.js';
import { User } from '../users/user.model.js';

const WEEKS = 8;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const OVERTIME = ['overtime1', 'overtime2'];
const MULTIPLIERS = WORKFORCE_POLICY.pay.multipliers;

/** ISO week number of a 'YYYY-MM-DD'. */
function isoWeek(date) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d - firstThursday) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
}

/** % change, or null when there's nothing to compare with. */
const change = (now, before) => (before ? round2(((now - before) / before) * 100) : null);

/**
 * Workforce cost reports (Module 10), worked out from timesheets (actual hours × each person's rate
 * and award multipliers) so they're available before a pay run exists. Tax is estimated per person
 * per week with the same PAYG formula the pay run uses.
 */
export function createReportService() {
  async function load(user) {
    const company = user.company._id;
    const today = todayIn(timeZoneOf(user));
    const firstMonday = addDays(mondayOf(today), -7 * (WEEKS - 1));
    const to = addDays(mondayOf(today), 6);
    const [entries, employees, outlets, shifts] = await Promise.all([
      TimeEntry.find({ company, date: { $gte: firstMonday, $lte: to }, status: { $ne: 'open' } }).lean(),
      User.find({ company, role: 'employee' }, 'baseRate employmentType taxFreeThreshold tfnEncrypted').select('+tfnEncrypted').lean(),
      Outlet.find({ company, isActive: true }).sort({ name: 1 }).lean(),
      Shift.find({ company, 'live.date': { $gte: firstMonday, $lte: to }, 'live.employee': { $ne: null }, deletedAt: null }, 'live').lean(),
    ]);
    const people = new Map(employees.map((e) => [String(e._id), e]));
    const weekIndex = (date) => Math.floor((dayNumber(date) - dayNumber(firstMonday)) / 7);

    const weeks = Array.from({ length: WEEKS }, (_, i) => {
      const monday = addDays(firstMonday, 7 * i);
      return { monday, label: `W${isoWeek(monday)}`, wageCost: 0, overtimeHours: 0, overtimeCost: 0, penaltyCost: 0, ordinaryCost: 0, paidHours: 0, rosteredHours: 0, payg: 0, super: 0, overtimePeople: new Set(), byPerson: new Map(), byOutlet: new Map() };
    });

    for (const e of entries) {
      const w = weeks[weekIndex(e.date)];
      if (!w || !e.hours) continue;
      const person = people.get(String(e.employee));
      const rate = person?.baseRate ?? 0;
      const cost = (keys) => keys.reduce((s, k) => s + (e.hours[k] ?? 0) * rate * (MULTIPLIERS[k] ?? 1), 0);
      const total = e.weightedHours * rate;
      const ot = cost(OVERTIME);
      const ordinary = (e.hours.ordinary ?? 0) * rate;
      w.wageCost += total;
      w.overtimeCost += ot;
      w.ordinaryCost += ordinary;
      w.penaltyCost += total - ot - ordinary;
      w.paidHours += e.paidHours;
      const otHours = OVERTIME.reduce((s, k) => s + (e.hours[k] ?? 0), 0);
      w.overtimeHours += otHours;
      if (otHours) w.overtimePeople.add(String(e.employee));
      const p = w.byPerson.get(String(e.employee)) ?? { gross: 0, ote: 0 };
      p.gross += total;
      p.ote += total - ot;
      w.byPerson.set(String(e.employee), p);
      const o = w.byOutlet.get(String(e.outlet)) ?? { ordinary: 0, penalty: 0 };
      o.ordinary += ordinary;
      o.penalty += total - ordinary;
      w.byOutlet.set(String(e.outlet), o);
    }
    for (const s of shifts) {
      const w = weeks[weekIndex(s.live.date)];
      if (w) w.rosteredHours += plannedHours(s.live).paidHours;
    }
    for (const w of weeks) {
      for (const [id, p] of w.byPerson) {
        const person = people.get(id);
        w.payg += paygWithholding(p.gross, { periodDays: 7, hasTfn: Boolean(person?.tfnEncrypted), taxFreeThreshold: person?.taxFreeThreshold ?? true });
        w.super += p.ote * PAYROLL_POLICY.superRate;
      }
    }
    return { weeks, outlets, from: firstMonday, to };
  }

  function fortnight(weeks, end) {
    const pick = weeks.slice(Math.max(0, end - 2), end);
    const sum = (k) => pick.reduce((s, w) => s + w[k], 0);
    const people = new Set(pick.flatMap((w) => [...w.overtimePeople]));
    return { wageCost: sum('wageCost'), overtimeHours: sum('overtimeHours'), overtimePeople: people.size, rosteredHours: sum('rosteredHours'), super: sum('super'), payg: sum('payg'), penaltyCost: sum('penaltyCost') + sum('overtimeCost') };
  }

  return {
    async workforceCost(user) {
      const { weeks, outlets, from, to } = await load(user);
      const series = (fn) => weeks.map((w) => round2(fn(w)));
      const now = fortnight(weeks, WEEKS);
      const before = fortnight(weeks, WEEKS - 2);
      const costPerHour = (f) => (f.rosteredHours ? f.wageCost / f.rosteredHours : 0);
      const penaltyShare = (f) => (f.wageCost ? (f.penaltyCost / f.wageCost) * 100 : 0);
      const lastTwo = weeks.slice(-2);
      return {
        from,
        to,
        labels: weeks.map((w) => w.label),
        weeks: weeks.map((w) => ({ monday: w.monday, label: w.label, wageCost: round2(w.wageCost), overtimeHours: round2(w.overtimeHours), paidHours: round2(w.paidHours), rosteredHours: round2(w.rosteredHours), payg: round2(w.payg), super: round2(w.super) })),
        series: {
          wageCost: series((w) => w.wageCost),
          overtime: series((w) => w.overtimeHours),
          superTax: series((w) => w.payg + w.super),
        },
        byOutlet: outlets.map((o) => {
          const id = String(o._id);
          const ordinary = lastTwo.reduce((s, w) => s + (w.byOutlet.get(id)?.ordinary ?? 0), 0);
          const penalty = lastTwo.reduce((s, w) => s + (w.byOutlet.get(id)?.penalty ?? 0), 0);
          return { outlet: { id, name: o.name, code: o.code || o.name }, ordinary: round2(ordinary), penalty: round2(penalty), total: round2(ordinary + penalty) };
        }),
        periodOverPeriod: [
          { key: 'wageCost', label: 'Total wage cost', value: round2(now.wageCost), change: change(now.wageCost, before.wageCost), goodWhen: 'down', format: 'money' },
          { key: 'overtime', label: 'Overtime hours', value: round2(now.overtimeHours), people: now.overtimePeople, change: change(now.overtimeHours, before.overtimeHours), goodWhen: 'down', format: 'hours' },
          { key: 'costPerHour', label: 'Cost per rostered hour', value: round2(costPerHour(now)), change: change(costPerHour(now), costPerHour(before)), goodWhen: 'down', format: 'money' },
          { key: 'super', label: 'Super liability', value: round2(now.super), change: change(now.super, before.super), goodWhen: null, format: 'money' },
          { key: 'penaltyShare', label: 'Penalty & overtime share', value: round2(penaltyShare(now)), change: change(penaltyShare(now), penaltyShare(before)), goodWhen: 'down', format: 'percent' },
        ],
      };
    },

    async csv(user) {
      const r = await this.workforceCost(user);
      const lines = [
        ['Week', 'Week starting', 'Wage cost', 'Paid hours', 'Rostered hours', 'Overtime hours', 'PAYG (est.)', 'Super'],
        ...r.weeks.map((w) => [w.label, w.monday, w.wageCost, w.paidHours, w.rosteredHours, w.overtimeHours, w.payg, w.super]),
        [],
        ['Outlet (last fortnight)', 'Ordinary', 'Penalties & overtime', 'Total'],
        ...r.byOutlet.map((o) => [o.outlet.name, o.ordinary, o.penalty, o.total]),
      ];
      const cell = (v) => (/[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ''));
      return { fileName: `workforce-cost_${r.from}_${r.to}.csv`, content: `﻿${lines.map((l) => l.map(cell).join(',')).join('\r\n')}\r\n` };
    },

    async pdf(user) {
      const r = await this.workforceCost(user);
      const money = (n) => n.toLocaleString('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 });
      const pdf = createPdf({ title: 'Workforce cost report' });
      const L = 40;
      const R = pdf.width - 40;
      pdf.text(user.company.name, L, 50, { size: 18, bold: true });
      pdf.text(`Workforce cost · ${formatDay(r.from)} – ${formatDay(r.to)} ${r.to.slice(0, 4)}`, L, 70, { size: 10, color: '#707EAE' });

      // Bar chart of weekly wage cost.
      const top = 100;
      const h = 160;
      const max = Math.max(...r.series.wageCost, 1);
      const bw = (R - L) / r.weeks.length;
      r.weeks.forEach((w, i) => {
        const bh = Math.max(2, (w.wageCost / max) * h);
        pdf.rect(L + i * bw + 8, top + h - bh, bw - 16, bh, { fill: i === r.weeks.length - 1 ? '#4318FF' : '#E0E5F2' });
        pdf.text(w.label, L + i * bw + bw / 2, top + h + 16, { size: 8, color: '#707EAE', align: 'center' });
        pdf.text(money(w.wageCost), L + i * bw + bw / 2, top + h - bh - 6, { size: 7, color: '#1B2559', align: 'center' });
      });

      let y = top + h + 50;
      /** One table row: first cell left-aligned at L, the rest right-aligned at `xs`. */
      const row = (cells, xs, { bold = false, color = '#1B2559' } = {}) => {
        cells.forEach((c, i) => pdf.text(c, i === 0 ? L : xs[i - 1], y, { size: 9, bold, color, align: i === 0 ? 'left' : 'right', maxWidth: i === 0 ? 180 : undefined }));
        y += 8;
        pdf.line(L, y, R, y);
        y += 14;
      };
      const weekCols = [290, 370, 450, R];
      row(['WEEK', 'WAGE COST', 'PAID HOURS', 'OVERTIME', 'SUPER'], weekCols, { bold: true, color: '#707EAE' });
      for (const w of r.weeks) row([`${w.label} · ${formatDay(w.monday)}`, money(w.wageCost), `${w.paidHours.toFixed(1)}h`, `${w.overtimeHours.toFixed(1)}h`, money(w.super)], weekCols);
      y += 16;
      const outletCols = [370, 450, R];
      row(['OUTLET (LAST FORTNIGHT)', 'ORDINARY', 'PENALTIES', 'TOTAL'], outletCols, { bold: true, color: '#707EAE' });
      for (const o of r.byOutlet) row([o.outlet.name, money(o.ordinary), money(o.penalty), money(o.total)], outletCols);
      pdf.text('Estimated from timesheets: hours × base rate × award multipliers. PAYG is an estimate; pay runs hold the exact figures.', L, pdf.height - 40, { size: 8, color: '#707EAE' });
      return { fileName: `workforce-cost_${r.from}_${r.to}.pdf`, buffer: pdf.toBuffer() };
    },

    /** Multi-sheet Excel workbook of the workforce cost report. */
    async xlsx(user) {
      const r = await this.workforceCost(user);
      const wb = new ExcelJS.Workbook();
      wb.creator = 'RosterPro';
      const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4318FF' } };
      const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      const moneyFmt = '$#,##0.00';

      // Sheet 1: Weekly Summary
      const ws1 = wb.addWorksheet('Weekly Summary');
      ws1.columns = [
        { header: 'Week', key: 'label', width: 10 },
        { header: 'Week starting', key: 'monday', width: 14 },
        { header: 'Wage cost', key: 'wageCost', width: 14, style: { numFmt: moneyFmt } },
        { header: 'Paid hours', key: 'paidHours', width: 12, style: { numFmt: '0.0' } },
        { header: 'Rostered hours', key: 'rosteredHours', width: 14, style: { numFmt: '0.0' } },
        { header: 'Overtime hours', key: 'overtimeHours', width: 14, style: { numFmt: '0.0' } },
        { header: 'PAYG (est.)', key: 'payg', width: 14, style: { numFmt: moneyFmt } },
        { header: 'Super', key: 'super', width: 14, style: { numFmt: moneyFmt } },
      ];
      ws1.getRow(1).eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; });
      for (const w of r.weeks) ws1.addRow(w);

      // Sheet 2: Outlet Breakdown
      const ws2 = wb.addWorksheet('Outlet Breakdown');
      ws2.columns = [
        { header: 'Outlet', key: 'outlet', width: 24 },
        { header: 'Ordinary', key: 'ordinary', width: 14, style: { numFmt: moneyFmt } },
        { header: 'Penalties & overtime', key: 'penalty', width: 20, style: { numFmt: moneyFmt } },
        { header: 'Total', key: 'total', width: 14, style: { numFmt: moneyFmt } },
      ];
      ws2.getRow(1).eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; });
      for (const o of r.byOutlet) ws2.addRow({ outlet: o.outlet.name, ordinary: o.ordinary, penalty: o.penalty, total: o.total });
      const totalRow = ws2.addRow({ outlet: 'TOTAL', ordinary: r.byOutlet.reduce((s, o) => s + o.ordinary, 0), penalty: r.byOutlet.reduce((s, o) => s + o.penalty, 0), total: r.byOutlet.reduce((s, o) => s + o.total, 0) });
      totalRow.font = { bold: true };

      // Sheet 3: Period Comparison
      const ws3 = wb.addWorksheet('Period Comparison');
      ws3.columns = [
        { header: 'Metric', key: 'label', width: 28 },
        { header: 'Value', key: 'value', width: 16 },
        { header: 'Change (%)', key: 'change', width: 14, style: { numFmt: '0.00"%"' } },
      ];
      ws3.getRow(1).eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; });
      for (const m of r.periodOverPeriod) ws3.addRow({ label: m.label, value: m.value, change: m.change });

      const buffer = await wb.xlsx.writeBuffer();
      return { fileName: `workforce-cost_${r.from}_${r.to}.xlsx`, buffer: Buffer.from(buffer) };
    },

    /** Salary register: every pay run item in a date range. */
    async salaryRegister(user, { from, to }) {
      const company = user.company._id;
      const query = { company, status: { $in: ['approved', 'completed'] } };
      if (from) query.periodStart = { ...(query.periodStart || {}), $gte: from };
      if (to) query.periodEnd = { ...(query.periodEnd || {}), $lte: to };
      const runs = await PayRun.find(query).sort({ periodStart: 1 }).lean();
      const rows = [];
      for (const r of runs) {
        for (const i of r.items) {
          rows.push({ name: i.name, employeeId: i.employeeId, period: `${r.periodStart} – ${r.periodEnd}`, gross: i.gross, payg: i.payg, hecsHelp: i.hecsHelp ?? 0, super: i.super, net: i.net });
        }
      }
      return rows;
    },

    async salaryRegisterXlsx(user, opts) {
      const rows = await this.salaryRegister(user, opts);
      const wb = new ExcelJS.Workbook();
      wb.creator = 'RosterPro';
      const ws = wb.addWorksheet('Salary Register');
      const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4318FF' } };
      const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      const moneyFmt = '$#,##0.00';
      ws.columns = [
        { header: 'Employee', key: 'name', width: 24 },
        { header: 'ID', key: 'employeeId', width: 12 },
        { header: 'Period', key: 'period', width: 28 },
        { header: 'Gross', key: 'gross', width: 14, style: { numFmt: moneyFmt } },
        { header: 'PAYG', key: 'payg', width: 14, style: { numFmt: moneyFmt } },
        { header: 'HECS/HELP', key: 'hecsHelp', width: 14, style: { numFmt: moneyFmt } },
        { header: 'Super', key: 'super', width: 14, style: { numFmt: moneyFmt } },
        { header: 'Net', key: 'net', width: 14, style: { numFmt: moneyFmt } },
      ];
      ws.getRow(1).eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; });
      for (const r of rows) ws.addRow(r);
      const buffer = await wb.xlsx.writeBuffer();
      return { fileName: `salary-register_${opts.from ?? 'all'}_${opts.to ?? 'all'}.xlsx`, buffer: Buffer.from(buffer) };
    },

    /** Tax summary: per-employee totals for a financial year. */
    async taxSummary(user, { financialYear } = {}) {
      const company = user.company._id;
      const today = todayIn(timeZoneOf(user));
      const fyStart = financialYear || financialYearStart(today);
      const fyEnd = `${Number(fyStart.slice(0, 4)) + 1}-06-30`;
      const runs = await PayRun.find({ company, status: { $in: ['approved', 'completed'] }, periodStart: { $gte: fyStart, $lte: fyEnd } }).lean();
      const byEmployee = new Map();
      for (const r of runs) {
        for (const i of r.items) {
          const id = i.employeeId ?? String(i.employee);
          const acc = byEmployee.get(id) ?? { name: i.name, employeeId: i.employeeId, gross: 0, payg: 0, hecsHelp: 0, super: 0 };
          acc.gross += i.gross ?? 0;
          acc.payg += i.payg ?? 0;
          acc.hecsHelp += i.hecsHelp ?? 0;
          acc.super += i.super ?? 0;
          byEmployee.set(id, acc);
        }
      }
      return { financialYear: fyStart, rows: [...byEmployee.values()].map((r) => ({ ...r, gross: round2(r.gross), payg: round2(r.payg), hecsHelp: round2(r.hecsHelp), super: round2(r.super) })) };
    },

    async taxSummaryXlsx(user, opts) {
      const { financialYear, rows } = await this.taxSummary(user, opts);
      const wb = new ExcelJS.Workbook();
      wb.creator = 'RosterPro';
      const ws = wb.addWorksheet('Tax Summary');
      const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4318FF' } };
      const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      const moneyFmt = '$#,##0.00';
      ws.columns = [
        { header: 'Employee', key: 'name', width: 24 },
        { header: 'ID', key: 'employeeId', width: 12 },
        { header: 'Gross', key: 'gross', width: 14, style: { numFmt: moneyFmt } },
        { header: 'PAYG withheld', key: 'payg', width: 14, style: { numFmt: moneyFmt } },
        { header: 'HECS/HELP', key: 'hecsHelp', width: 14, style: { numFmt: moneyFmt } },
        { header: 'Super', key: 'super', width: 14, style: { numFmt: moneyFmt } },
      ];
      ws.getRow(1).eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; });
      for (const r of rows) ws.addRow(r);
      const buffer = await wb.xlsx.writeBuffer();
      return { fileName: `tax-summary_${financialYear.slice(0, 4)}-${Number(financialYear.slice(0, 4)) + 1}.xlsx`, buffer: Buffer.from(buffer) };
    },

    /** Super liability: outstanding super grouped by employee and fund. */
    async superLiability(user) {
      const company = user.company._id;
      const employees = await User.find({ company, role: 'employee', isActive: true }, 'firstName lastName employeeId baseRate employmentType superFund').lean();
      const runs = await PayRun.find({ company, status: { $in: ['approved', 'completed'] } }).sort({ periodStart: -1 }).limit(6).lean();
      const rows = employees.map((e) => {
        let ote = 0;
        let superPaid = 0;
        for (const r of runs) {
          const item = r.items.find((i) => String(i.employee) === String(e._id));
          if (item) { ote += item.ote ?? 0; superPaid += item.super ?? 0; }
        }
        return {
          name: `${e.firstName} ${e.lastName}`,
          employeeId: e.employeeId,
          superFund: e.superFund?.name ?? 'Default fund',
          ote: round2(ote),
          superRate: PAYROLL_POLICY.superRate,
          calculatedSuper: round2(ote * PAYROLL_POLICY.superRate),
          superPaid: round2(superPaid),
        };
      });
      return rows;
    },

    async superLiabilityXlsx(user) {
      const rows = await this.superLiability(user);
      const wb = new ExcelJS.Workbook();
      wb.creator = 'RosterPro';
      const ws = wb.addWorksheet('Super Liability');
      const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4318FF' } };
      const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      const moneyFmt = '$#,##0.00';
      ws.columns = [
        { header: 'Employee', key: 'name', width: 24 },
        { header: 'ID', key: 'employeeId', width: 12 },
        { header: 'Super fund', key: 'superFund', width: 24 },
        { header: 'OTE', key: 'ote', width: 14, style: { numFmt: moneyFmt } },
        { header: 'Rate', key: 'superRate', width: 10, style: { numFmt: '0%' } },
        { header: 'Calculated super', key: 'calculatedSuper', width: 16, style: { numFmt: moneyFmt } },
        { header: 'Super paid', key: 'superPaid', width: 14, style: { numFmt: moneyFmt } },
      ];
      ws.getRow(1).eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; });
      for (const r of rows) ws.addRow(r);
      const buffer = await wb.xlsx.writeBuffer();
      return { fileName: 'super-liability.xlsx', buffer: Buffer.from(buffer) };
    },

    /** Leave liability: current balances × base rate = dollar liability. */
    async leaveLiability(user) {
      const company = user.company._id;
      const employees = await User.find({ company, role: 'employee', isActive: true }, 'firstName lastName employeeId baseRate leaveBalances').lean();
      return employees.map((e) => {
        const r = e.baseRate ?? 0;
        const b = e.leaveBalances ?? {};
        return {
          name: `${e.firstName} ${e.lastName}`,
          employeeId: e.employeeId,
          annualHours: round2(b.annual ?? 0),
          annualLiability: round2((b.annual ?? 0) * r),
          personalHours: round2(b.personal ?? 0),
          personalLiability: round2((b.personal ?? 0) * r),
          longServiceHours: round2(b.longService ?? 0),
          longServiceLiability: round2((b.longService ?? 0) * r),
          totalLiability: round2(((b.annual ?? 0) + (b.personal ?? 0) + (b.longService ?? 0)) * r),
        };
      });
    },

    async leaveLiabilityXlsx(user) {
      const rows = await this.leaveLiability(user);
      const wb = new ExcelJS.Workbook();
      wb.creator = 'RosterPro';
      const ws = wb.addWorksheet('Leave Liability');
      const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4318FF' } };
      const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      const moneyFmt = '$#,##0.00';
      ws.columns = [
        { header: 'Employee', key: 'name', width: 24 },
        { header: 'ID', key: 'employeeId', width: 12 },
        { header: 'Annual (hrs)', key: 'annualHours', width: 14, style: { numFmt: '0.00' } },
        { header: 'Annual ($)', key: 'annualLiability', width: 14, style: { numFmt: moneyFmt } },
        { header: 'Personal (hrs)', key: 'personalHours', width: 14, style: { numFmt: '0.00' } },
        { header: 'Personal ($)', key: 'personalLiability', width: 14, style: { numFmt: moneyFmt } },
        { header: 'Long service (hrs)', key: 'longServiceHours', width: 16, style: { numFmt: '0.00' } },
        { header: 'Long service ($)', key: 'longServiceLiability', width: 16, style: { numFmt: moneyFmt } },
        { header: 'Total ($)', key: 'totalLiability', width: 14, style: { numFmt: moneyFmt } },
      ];
      ws.getRow(1).eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; });
      for (const r of rows) ws.addRow(r);
      const buffer = await wb.xlsx.writeBuffer();
      return { fileName: 'leave-liability.xlsx', buffer: Buffer.from(buffer) };
    },
  };
}
