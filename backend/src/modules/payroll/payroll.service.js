import { PAYROLL_POLICY } from '../../config/payroll.policy.js';
import { AppError } from '../../lib/errors.js';
import { createCipher } from '../../lib/crypto.js';
import { sumHours } from '../../lib/hours.js';
import { addDays, formatDay, mondayOf, todayIn } from '../../lib/time.js';
import { Appraisal } from '../appraisals/appraisal.model.js';
import { Company } from '../companies/company.model.js';
import { timeZoneOf } from '../employees/employee.service.js';
import { formatLeaveDates, paidLeaveInPeriod } from '../leave/leave.service.js';
import { notify } from '../notifications/notification.service.js';
import { TimeEntry } from '../timesheets/time-entry.model.js';
import { User } from '../users/user.model.js';
import { generateAba, abaProblems } from './aba.js';
import { calculatePay, financialYearStart, periodContaining } from './pay.engine.js';
import { PayRun } from './pay-run.model.js';
import { renderPayslipPdf } from './payslip.pdf.js';
import { buildPayEvent, lodge } from './stp.js';

const P = PAYROLL_POLICY;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const nameOf = (u) => `${u.firstName} ${u.lastName}`;
const money = (n) => n.toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
const UNAPPROVED = ['open', 'submitted', 'queried'];
const PAID = ['approved', 'completed'];
const MONEY_KEYS = ['gross', 'payg', 'hecsHelp', 'super', 'net'];
const HOUR_KEYS = ['ordinaryHours', 'penaltyHours', 'overtimeHours', 'leaveHours'];

const sumBy = (rows, keys) => Object.fromEntries(keys.map((k) => [k, round2(rows.reduce((s, r) => s + (r[k] ?? 0), 0))]));

/** The period's run, summarised for the pay run screen (no per-line detail beyond the items). */
function presentRun(run) {
  const preview = run.aba?.content ? run.aba.content.split('\r\n').filter(Boolean) : [];
  return {
    id: String(run._id),
    periodStart: run.periodStart,
    periodEnd: run.periodEnd,
    payDate: run.payDate,
    status: run.status,
    totals: run.totals,
    items: run.items.map((i) => presentItem(i)),
    calculatedAt: run.calculatedAt ?? null,
    approvedAt: run.approvedAt ?? null,
    approvedBy: run.approvedBy?.firstName ? nameOf(run.approvedBy) : null,
    aba: run.aba?.generatedAt
      ? {
          fileName: run.aba.fileName,
          records: run.aba.records,
          total: run.aba.totalCents / 100,
          generatedAt: run.aba.generatedAt,
          // The header, the first few payees and the total record — enough to eyeball the format.
          preview: [...preview.slice(0, 4), ...(preview.length > 5 ? ['…'] : []), preview.at(-1)].filter(Boolean).join('\n'),
        }
      : null,
    stp: run.stp?.submittedAt ? { receipt: run.stp.receipt, mode: run.stp.mode, status: run.stp.status, submittedAt: run.stp.submittedAt } : null,
    completedAt: run.completedAt ?? null,
  };
}

function presentItem(i) {
  return {
    id: String(i._id),
    employee: { id: String(i.employee), name: i.name, employeeId: i.employeeId, position: i.position, outlet: i.outlet },
    employmentType: i.employmentType,
    rate: i.rate,
    lines: i.lines,
    ordinaryHours: i.ordinaryHours,
    penaltyHours: i.penaltyHours,
    overtimeHours: i.overtimeHours,
    leaveHours: i.leaveHours,
    gross: i.gross,
    ote: i.ote,
    payg: i.payg,
    hecsHelp: i.hecsHelp ?? 0,
    super: i.super,
    net: i.net,
    accrual: i.accrual,
    balances: i.balances?.annual != null ? i.balances : null,
    bank: i.bank?.last4 ? i.bank : null,
    superFund: i.superFund || null,
    ytd: i.ytd,
    sentAt: i.sentAt ?? null,
  };
}

function presentPayslip(run, item, company) {
  return {
    ...presentItem(item),
    run: { id: String(run._id), periodStart: run.periodStart, periodEnd: run.periodEnd, payDate: run.payDate, status: run.status },
    company: { name: company.name, abn: company.abn ?? '' },
  };
}

/** Pay runs, payslips, ABA and STP (Modules 05–08). */
export function createPayrollService(app) {
  const cipher = createCipher(app.config.ENCRYPTION_KEY);

  const anchorOf = (company) => company.payroll?.periodStart || mondayOf(todayIn(company.timeZone));
  function periodFor(company, date) {
    const { from, to } = periodContaining(date, anchorOf(company));
    return { from, to, payDate: addDays(to, P.payDayOffset) };
  }

  /** Hours in the period and whether they're ready to pay. */
  async function hoursSummary(company, period) {
    const entries = await TimeEntry.find({ company: company._id, date: { $gte: period.from, $lte: period.to } }).populate('employee', 'firstName lastName');
    const ready = entries.filter((e) => e.status === 'approved' || e.status === 'processed');
    const hours = sumHours(ready.map((e) => e.hours));
    const leave = await paidLeaveInPeriod(company._id, period.from, period.to);
    const unapproved = entries.filter((e) => UNAPPROVED.includes(e.status));
    return {
      employees: new Set(ready.map((e) => String(e.employee._id))).size,
      outlets: new Set(ready.map((e) => String(e.outlet))).size,
      entries: ready.length,
      paidHours: round2(ready.reduce((s, e) => s + e.paidHours, 0)),
      overtimeHours: round2((hours.overtime1 ?? 0) + (hours.overtime2 ?? 0)),
      penaltyHours: round2((hours.evening ?? 0) + (hours.saturday ?? 0) + (hours.sunday ?? 0) + (hours.publicHoliday ?? 0)),
      leaveHours: round2([...leave.values()].flat().reduce((s, l) => s + l.hours, 0)),
      unapproved: unapproved.length,
      unapprovedPeople: [...new Set(unapproved.map((e) => (e.employee?.firstName ? nameOf(e.employee) : '')))].filter(Boolean).slice(0, 5),
    };
  }

  async function loadRun(user, id, statuses) {
    const run = await PayRun.findOne({ _id: id, company: user.company._id }).populate('approvedBy', 'firstName lastName');
    if (!run) throw AppError.notFound('PAY_RUN_NOT_FOUND', 'That pay run was not found.');
    if (statuses && !statuses.includes(run.status)) throw AppError.conflict('PAY_RUN_STATE', `This pay run is ${run.status}.`);
    return run;
  }

  async function findPayslip(company, itemId, extra = {}) {
    const run = await PayRun.findOne({ company, 'items._id': itemId, ...extra });
    if (!run) throw AppError.notFound('PAYSLIP_NOT_FOUND', 'That payslip was not found.');
    return { run, item: run.items.id(itemId) };
  }

  /** Year-to-date totals per employee from earlier approved runs in the same financial year. */
  async function priorYtd(company, period) {
    const runs = await PayRun.find({ company, status: { $in: PAID }, periodStart: { $gte: financialYearStart(period.from), $lt: period.from } }, 'items.employee items.gross items.payg items.hecsHelp items.super items.net').lean();
    const map = new Map();
    for (const r of runs) {
      for (const i of r.items) {
        const id = String(i.employee);
        const acc = map.get(id) ?? { gross: 0, payg: 0, hecsHelp: 0, super: 0, net: 0 };
        for (const k of MONEY_KEYS) acc[k] += i[k] ?? 0;
        map.set(id, acc);
      }
    }
    return map;
  }

  async function sendPayslip(company, run, item) {
    const period = formatLeaveDates(run.periodStart, run.periodEnd);
    await notify([item.employee], { title: 'Payslip ready', body: `${period} · net ${money(item.net)}`, link: '/portal/pay' });
    const employee = await User.findById(item.employee, 'email firstName');
    if (employee?.email) {
      await app.mail.send('payslip', {
        to: employee.email,
        data: { name: employee.firstName, company: company.name, period, net: money(item.net), payDate: formatDay(run.payDate), url: `${app.config.APP_URL}/portal/pay` },
      });
    }
    item.sentAt = new Date();
  }

  return {
    periodFor,

    /** Everything the pay run screen needs for one period (default: the oldest unfinished run, else the current period). */
    async overview(user, { from } = {}) {
      const company = await Company.findById(user.company._id);
      const today = todayIn(company.timeZone);
      const current = periodFor(company, today);
      let period = from ? periodFor(company, from) : null;
      if (!period) {
        const open = await PayRun.findOne({ company: company._id, status: { $ne: 'completed' } }).sort({ periodStart: 1 });
        period = open ? periodFor(company, open.periodStart) : current;
      }
      const [run, hours, recent] = await Promise.all([
        PayRun.findOne({ company: company._id, periodStart: period.from }).populate('approvedBy', 'firstName lastName'),
        hoursSummary(company, period),
        PayRun.find({ company: company._id }, 'periodStart status totals.net').sort({ periodStart: -1 }).limit(12).lean(),
      ]);
      const status = new Map(recent.map((r) => [r.periodStart, r]));
      const periods = Array.from({ length: 8 }, (_, k) => periodFor(company, addDays(current.from, -14 * (6 - k))))
        .concat(recent.filter((r) => r.periodStart < addDays(current.from, -14 * 6)).map((r) => periodFor(company, r.periodStart)))
        .sort((a, b) => b.from.localeCompare(a.from))
        .map((p) => ({ ...p, status: status.get(p.from)?.status ?? null, net: status.get(p.from)?.totals?.net ?? null, current: p.from === current.from }));
      return { today, period, run: run ? presentRun(run) : null, hours, periods };
    },

    async listRuns(user) {
      const runs = await PayRun.find({ company: user.company._id }).sort({ periodStart: -1 }).limit(26).populate('approvedBy', 'firstName lastName');
      return runs.map((r) => ({ ...presentRun(r), items: undefined, employees: r.items.length }));
    },

    /** Step 2: gross to net for every employee with approved hours or paid leave. Replaces an existing draft. */
    async calculate(user, { from }) {
      const company = await Company.findById(user.company._id);
      const period = periodFor(company, from);
      const existing = await PayRun.findOne({ company: company._id, periodStart: period.from });
      if (existing && existing.status !== 'draft') throw AppError.conflict('PAY_RUN_LOCKED', 'This period has already been approved.');

      const hours = await hoursSummary(company, period);
      if (hours.unapproved) {
        throw AppError.conflict('HOURS_NOT_APPROVED', `${hours.unapproved} timesheet${hours.unapproved === 1 ? ' is' : 's are'} still unapproved — approve ${hours.unapproved === 1 ? 'it' : 'them'} before calculating pay.`);
      }

      const [entries, leave, appraisals, ytd] = await Promise.all([
        TimeEntry.find({ company: company._id, date: { $gte: period.from, $lte: period.to }, status: { $in: ['approved', 'processed'] } }),
        paidLeaveInPeriod(company._id, period.from, period.to),
        Appraisal.find({ company: company._id, status: { $in: ['signed', 'acknowledged'] }, bonusMultiplier: { $gt: 1 }, bonusPaidRun: null }),
        priorYtd(company._id, period),
      ]);
      const hoursBy = new Map();
      for (const e of entries) {
        const id = String(e.employee);
        if (!hoursBy.has(id)) hoursBy.set(id, []);
        hoursBy.get(id).push(e.hours);
      }
      const bonusBy = new Map(appraisals.map((a) => [String(a.employee), a]));
      const ids = [...new Set([...hoursBy.keys(), ...leave.keys()])];
      if (!ids.length) throw AppError.badRequest('NOTHING_TO_PAY', 'There are no approved hours or paid leave in this period.');

      const employees = await User.find({ _id: { $in: ids }, company: company._id }).select('+tfnEncrypted').populate('outlet', 'name');
      const items = employees
        .sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
        .map((e) => {
          const id = String(e._id);
          const appraisal = bonusBy.get(id);
          const pay = calculatePay({
            rate: e.baseRate ?? 0,
            employmentType: e.employmentType,
            hasTfn: Boolean(e.tfnEncrypted),
            taxFreeThreshold: e.taxFreeThreshold ?? true,
            hasHecsHelp: e.hasHecsHelp ?? false,
            hours: sumHours(hoursBy.get(id) ?? []),
            leave: leave.get(id) ?? [],
            bonusMultiplier: appraisal?.bonusMultiplier ?? 1,
          });
          const prior = ytd.get(id) ?? { gross: 0, payg: 0, hecsHelp: 0, super: 0, net: 0 };
          if (prior.hecsHelp == null) prior.hecsHelp = 0;
          return {
            employee: e._id,
            name: nameOf(e),
            employeeId: e.employeeId,
            position: e.position ?? '',
            outlet: e.outlet?.name ?? '',
            employmentType: e.employmentType,
            rate: e.baseRate ?? 0,
            hasTfn: Boolean(e.tfnEncrypted),
            ...pay,
            bank: e.bankAccount?.last4 ? { accountName: e.bankAccount.accountName, bsb: e.bankAccount.bsb, last4: e.bankAccount.last4 } : undefined,
            superFund: e.superFund?.name ?? '',
            ytd: Object.fromEntries(MONEY_KEYS.map((k) => [k, round2(prior[k] + pay[k])])),
            appraisal: appraisal && pay.lines.some((l) => l.kind === 'bonus') ? appraisal._id : null,
          };
        });

      const run = existing ?? new PayRun({ company: company._id, periodStart: period.from, periodEnd: period.to, payDate: period.payDate });
      Object.assign(run, {
        items,
        totals: { ...sumBy(items, MONEY_KEYS), ...sumBy(items, HOUR_KEYS), employees: items.length },
        entryIds: entries.map((e) => e._id),
        calculatedAt: new Date(),
        calculatedBy: user._id,
      });
      await run.save();
      return presentRun(run);
    },

    async discard(user, id) {
      const run = await loadRun(user, id, ['draft']);
      await run.deleteOne();
    },

    /** Step 3 gate: locks the run. Timesheets become processed, leave accrues, bonuses are marked paid. */
    async approve(user, id) {
      const run = await loadRun(user, id, ['draft']);
      const stillUnapproved = await TimeEntry.countDocuments({ company: user.company._id, date: { $gte: run.periodStart, $lte: run.periodEnd }, status: { $in: UNAPPROVED } });
      if (stillUnapproved) throw AppError.conflict('HOURS_NOT_APPROVED', 'New timesheets arrived since this was calculated — recalculate first.');

      await TimeEntry.updateMany({ _id: { $in: run.entryIds }, status: 'approved' }, { status: 'processed', processedBy: user._id, processedAt: new Date() });
      for (const item of run.items) {
        const inc = Object.fromEntries(Object.entries(item.accrual ?? {}).filter(([, v]) => v).map(([k, v]) => [`leaveBalances.${k}`, v]));
        const updated = Object.keys(inc).length
          ? await User.findByIdAndUpdate(item.employee, { $inc: inc }, { returnDocument: 'after' })
          : await User.findById(item.employee, 'leaveBalances');
        const b = updated?.leaveBalances ?? {};
        item.balances = { annual: round2(b.annual ?? 0), personal: round2(b.personal ?? 0), longService: round2(b.longService ?? 0) };
        if (item.appraisal) await Appraisal.updateOne({ _id: item.appraisal }, { bonusPaidRun: run._id });
      }
      Object.assign(run, { status: 'approved', approvedAt: new Date(), approvedBy: user._id });
      await run.save();
      await run.populate('approvedBy', 'firstName lastName');
      return presentRun(run);
    },

    /** Step 3: the ABA file. Needs the workplace's bank details and every payee's account. Supports split bank accounts. */
    async generateAba(user, id) {
      const run = await loadRun(user, id, ['approved', 'completed']);
      const company = await Company.findById(user.company._id);
      const people = await User.find({ _id: { $in: run.items.map((i) => i.employee) } }).select('+bankAccount.accountNumberEncrypted +bankAccounts.accountNumberEncrypted');
      const byId = new Map(people.map((p) => [String(p._id), p]));
      const payments = [];
      for (const i of run.items) {
        const p = byId.get(String(i.employee));
        const ref = `PAY ${i.employeeId ?? ''}`.trim();
        // If the employee has split bank accounts, generate one payment per split.
        if (p?.bankAccounts?.length > 1) {
          const { createBankAccountService } = await import('../bank-accounts/bank-account.service.js');
          const bankService = createBankAccountService({ config: { ENCRYPTION_KEY: app.config.ENCRYPTION_KEY } });
          const splits = bankService.splitPayments(p.bankAccounts, i.net);
          for (const s of splits) {
            const acct = p.bankAccounts[s.index];
            const enc = acct?.accountNumberEncrypted;
            payments.push({ name: i.name, bsb: acct?.bsb, accountNumber: enc ? cipher.decrypt(enc) : null, amount: s.amount, reference: ref });
          }
        } else {
          const enc = p?.bankAccount?.accountNumberEncrypted;
          payments.push({ name: i.name, bsb: p?.bankAccount?.bsb, accountNumber: enc ? cipher.decrypt(enc) : null, amount: i.net, reference: ref });
        }
      }
      const payer = company.payroll?.bank ?? {};
      const problems = abaProblems(payer, payments);
      if (problems.length) throw AppError.badRequest('ABA_NOT_READY', problems.join(' '));

      const { content, records, totalCents } = generateAba(payer, payments, { processDate: run.payDate });
      run.aba = { fileName: `${company.slug.toUpperCase()}_PAYRUN_${run.periodEnd}.aba`, content, records, totalCents, generatedAt: new Date() };
      await run.save();
      await run.populate('approvedBy', 'firstName lastName');
      return presentRun(run);
    },

    async abaFile(user, id) {
      const run = await loadRun(user, id, ['approved', 'completed']);
      if (!run.aba?.content) throw AppError.notFound('ABA_NOT_GENERATED', 'Generate the ABA file first.');
      return { fileName: run.aba.fileName, content: run.aba.content };
    },

    /** Step 4: report to the ATO (simulated unless an SSP is connected) and publish payslips. */
    async lodgeStp(user, id) {
      const run = await loadRun(user, id, ['approved']);
      if (!run.aba?.generatedAt) throw AppError.conflict('ABA_NOT_GENERATED', 'Generate the ABA file before reporting to the ATO.');
      const company = await Company.findById(user.company._id);
      const event = buildPayEvent({ company, run, items: run.items });
      const result = await lodge(event);
      run.stp = { ...result, submittedAt: new Date(), event };
      run.status = 'completed';
      run.completedAt = new Date();
      for (const item of run.items) await sendPayslip(company, run, item);
      await run.save();
      await run.populate('approvedBy', 'firstName lastName');
      return presentRun(run);
    },

    // --- Payslips (payroll view) ---
    async payslip(user, itemId) {
      const company = await Company.findById(user.company._id);
      const { run, item } = await findPayslip(company._id, itemId);
      return presentPayslip(run, item, company);
    },

    async payslipPdf(user, itemId, { employee } = {}) {
      const company = await Company.findById(user.company._id);
      const { run, item } = await findPayslip(company._id, itemId, employee ? { status: 'completed', 'items.employee': employee } : {});
      if (employee && String(item.employee) !== String(employee)) throw AppError.notFound('PAYSLIP_NOT_FOUND', 'That payslip was not found.');
      return { fileName: `payslip_${item.employeeId ?? 'employee'}_${run.periodEnd}.pdf`, buffer: renderPayslipPdf({ company, run, item: presentItem(item) }) };
    },

    async resend(user, itemId) {
      const company = await Company.findById(user.company._id);
      const { run, item } = await findPayslip(company._id, itemId, { status: 'completed' });
      await sendPayslip(company, run, item);
      await run.save();
      const employee = await User.findById(item.employee, 'email');
      return { sentTo: employee?.email ?? null, sentAt: item.sentAt };
    },

    // --- Employee portal ---
    async myPayslips(user) {
      const runs = await PayRun.find({ company: user.company._id, status: 'completed', 'items.employee': user._id }).sort({ periodStart: -1 }).limit(26);
      return runs.map((r) => {
        const i = r.items.find((x) => String(x.employee) === String(user._id));
        return { id: String(i._id), periodStart: r.periodStart, periodEnd: r.periodEnd, payDate: r.payDate, gross: i.gross, net: i.net, hours: round2(i.ordinaryHours + i.penaltyHours + i.overtimeHours + i.leaveHours) };
      });
    },

    async myPayslip(user, itemId) {
      const company = await Company.findById(user.company._id);
      const { run, item } = await findPayslip(company._id, itemId, { status: 'completed' });
      if (String(item.employee) !== String(user._id)) throw AppError.notFound('PAYSLIP_NOT_FOUND', 'That payslip was not found.');
      return presentPayslip(run, item, company);
    },
  };
}
