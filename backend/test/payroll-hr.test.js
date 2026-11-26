import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { buildApp } from '../src/app.js';
import { createPdf } from '../src/lib/pdf.js';
import { addDays, localParts, mondayOf } from '../src/lib/time.js';
import { hashSecret } from '../src/lib/crypto.js';
import { calculatePay, financialYearStart, hecsHelpWithholding, paygWithholding, periodContaining } from '../src/modules/payroll/pay.engine.js';
import { abaProblems, generateAba } from '../src/modules/payroll/aba.js';
import { bandFor, weightedScore } from '../src/modules/appraisals/appraisal.service.js';
import { User } from '../src/modules/users/user.model.js';
import { TimeEntry } from '../src/modules/timesheets/time-entry.model.js';
import { Shift } from '../src/modules/rosters/shift.model.js';
import { BankChangeRequest } from '../src/modules/bank-accounts/bank-change.model.js';
import { BankAudit } from '../src/modules/bank-accounts/bank-audit.model.js';
import { seedDemo } from '../scripts/demo-data.js';

const TZ = 'Australia/Sydney';
const KEY = 'b'.repeat(64);

// ---------------------------------------------------------------------------
// Pure engines
// ---------------------------------------------------------------------------

describe('PAYG withholding (pay.engine.js)', () => {
  test('scale 2 fortnightly: weekly formula on half the earnings, doubled', () => {
    // $2,236.78 a fortnight → x = 1118.99 → 0.3227x − 180.4789 = 180.62 → $181 a week → $362.
    assert.equal(paygWithholding(2236.78), 362);
  });
  test('nothing below the tax-free threshold, and nothing on zero', () => {
    assert.equal(paygWithholding(700), 0);
    assert.equal(paygWithholding(0), 0);
  });
  test('no TFN → top rate; no tax-free threshold → scale 1 withholds more', () => {
    assert.equal(paygWithholding(1000, { hasTfn: false }), 470);
    assert.ok(paygWithholding(1000, { taxFreeThreshold: false }) > paygWithholding(1000));
  });
});

describe('HECS/HELP withholding (pay.engine.js)', () => {
  test('below the first threshold → $0', () => {
    // $1000 fortnightly → annualised $26,071 < $54,435 threshold → 0%
    assert.equal(hecsHelpWithholding(1000), 0);
  });
  test('mid-range: 3% rate on $80k annualised', () => {
    // $80000 / (365/14) = ~3068.49 gross per fortnight. Annualised back = $80000, which falls in the 74855–79346 bracket = 3.5% wait...
    // Let's be precise: $2900 × (365/14) = $75,607 → between 74,855 and 79,346 → rate = 0.035
    const result = hecsHelpWithholding(2900);
    assert.equal(result, Math.round(2900 * 0.035 * 100) / 100); // 101.50
  });
  test('high income: 10% at the top bracket', () => {
    // $7000 × (365/14) = $182,500 → above $159,663 → rate = 0.10
    assert.equal(hecsHelpWithholding(7000), 700); // 10% of 7000
  });
  test('zero or negative gross → $0', () => {
    assert.equal(hecsHelpWithholding(0), 0);
    assert.equal(hecsHelpWithholding(-100), 0);
  });
});

describe('gross to net (calculatePay)', () => {
  const hours = { ordinary: 60, saturday: 8, overtime1: 2 };

  test('earnings use award multipliers; super is on ordinary time only', () => {
    const p = calculatePay({ rate: 30, employmentType: 'part_time', hours });
    assert.equal(p.gross, 60 * 30 + 8 * 30 * 1.25 + 2 * 30 * 1.5); // 1800 + 300 + 90
    assert.equal(p.ote, 2100);
    assert.equal(p.super, 252); // 12% of OTE, not of the overtime
    assert.equal(p.net, p.gross - p.payg);
    assert.deepEqual([p.ordinaryHours, p.penaltyHours, p.overtimeHours], [60, 8, 2]);
  });

  test('HECS/HELP deduction reduces net pay', () => {
    const without = calculatePay({ rate: 30, employmentType: 'full_time', hours, hasHecsHelp: false });
    const with_ = calculatePay({ rate: 30, employmentType: 'full_time', hours, hasHecsHelp: true });
    assert.equal(with_.gross, without.gross);
    assert.ok(with_.hecsHelp > 0, 'HECS/HELP deduction should be > 0');
    assert.equal(with_.net, Math.round((with_.gross - with_.payg - with_.hecsHelp) * 100) / 100);
    assert.ok(with_.net < without.net, 'net with HECS/HELP should be less');
  });

  test('no HECS/HELP when hasHecsHelp is false', () => {
    const p = calculatePay({ rate: 30, employmentType: 'full_time', hours, hasHecsHelp: false });
    assert.equal(p.hecsHelp, 0);
    assert.equal(p.net, Math.round((p.gross - p.payg) * 100) / 100);
  });

  test('leave accrues on ordinary time for permanent staff, never for casuals', () => {
    const perm = calculatePay({ rate: 30, employmentType: 'full_time', hours });
    assert.equal(perm.accrual.annual, Math.round(((68 * 4) / 52) * 100) / 100);
    const casual = calculatePay({ rate: 30, employmentType: 'casual', hours });
    assert.deepEqual(Object.values(casual.accrual), [0, 0, 0]);
  });

  test('annual leave pays the base rate plus 17.5% loading', () => {
    const p = calculatePay({ rate: 40, employmentType: 'full_time', leave: [{ type: 'annual', label: 'Annual leave', hours: 10, loading: true }] });
    assert.deepEqual(p.lines.map((l) => l.amount), [400, 70]);
    assert.equal(p.leaveHours, 10);
  });

  test('a performance bonus is (multiplier − 1) × ordinary-time earnings', () => {
    const p = calculatePay({ rate: 30, employmentType: 'full_time', hours: { ordinary: 10 }, bonusMultiplier: 1.05 });
    assert.equal(p.lines.find((l) => l.kind === 'bonus').amount, 15);
  });

  test('pay periods repeat every fortnight from the anchor; FY starts 1 July', () => {
    assert.deepEqual(periodContaining('2026-09-30', '2026-09-14'), { from: '2026-09-28', to: '2026-10-11' });
    assert.deepEqual(periodContaining('2026-09-10', '2026-09-14'), { from: '2026-08-31', to: '2026-09-13' });
    assert.equal(financialYearStart('2026-06-30'), '2025-07-01');
    assert.equal(financialYearStart('2026-07-01'), '2026-07-01');
  });
});

describe('ABA file (aba.js)', () => {
  const payer = { accountName: 'Harbour & Co', bsb: '062000', accountNumber: '12345678', bankCode: 'CBA', apcaId: '301500' };
  const payments = [
    { name: 'Aisha Rahman', bsb: '062-000', accountNumber: '10004417', amount: 1874.78, reference: 'PAY EMP-1042' },
    { name: 'Tom Whelan', bsb: '032002', accountNumber: '20029021', amount: 2128.4, reference: 'PAY EMP-1007' },
  ];

  test('fixed-width 120-character records that balance', () => {
    const { content, records, totalCents } = generateAba(payer, payments, { processDate: '2026-10-01' });
    const lines = content.split('\r\n').filter(Boolean);
    assert.ok(lines.every((l) => l.length === 120));
    assert.deepEqual(lines.map((l) => l[0]), ['0', '1', '1', '1', '7']);
    assert.equal(records, 2);
    assert.equal(totalCents, 400318);
    assert.equal(lines[0].slice(74, 80), '011026'); // DDMMYY
    assert.equal(lines[1].slice(20, 30), '0000187478');
    const trailer = lines.at(-1);
    assert.equal(trailer.slice(20, 30), '0000000000'); // net total: credits − debits
    assert.equal(trailer.slice(30, 40), '0000400318');
    assert.equal(trailer.slice(40, 50), '0000400318');
    assert.equal(trailer.slice(74, 80), '000003');
  });

  test('split bank accounts generate multiple ABA records per employee', () => {
    const splitPayments = [
      { name: 'Tom Whelan', bsb: '032002', accountNumber: '20029021', amount: 1702.72, reference: 'PAY EMP-1007' },
      { name: 'Tom Whelan', bsb: '032002', accountNumber: '20029099', amount: 425.68, reference: 'PAY EMP-1007' },
    ];
    const { records } = generateAba(payer, splitPayments, { processDate: '2026-10-01' });
    assert.equal(records, 2, 'should have two ABA records for split accounts');
  });

  test('lists exactly what is missing', () => {
    const problems = abaProblems({ ...payer, apcaId: '' }, [{ ...payments[0], accountNumber: null }]);
    assert.equal(problems.length, 2);
    assert.match(problems[1], /Aisha Rahman/);
  });
});

describe('PDF writer (lib/pdf.js)', () => {
  test('produces a valid single-page PDF with a correct xref table', () => {
    const pdf = createPdf({ title: 'Test' });
    pdf.text('Net pay $1,234.56 – paid (Fri)', 40, 60, { bold: true });
    pdf.text('Right', 555, 80, { align: 'right' });
    pdf.rect(40, 90, 100, 10, { fill: '#4318FF' });
    pdf.line(40, 110, 555, 110);
    const buf = pdf.toBuffer();
    const s = buf.toString('latin1');
    assert.ok(s.startsWith('%PDF-1.4'));
    assert.ok(s.trimEnd().endsWith('%%EOF'));
    const xref = Number(s.match(/startxref\n(\d+)/)[1]);
    assert.equal(s.slice(xref, xref + 4), 'xref');
    // Every object offset in the xref table points at "<n> 0 obj".
    const offsets = [...s.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => assert.equal(s.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
    assert.match(s, /\\\(Fri\\\)/); // parentheses escaped
  });
});

describe('appraisal scoring', () => {
  const kpis = [
    { weight: 0.35, score: 4 },
    { weight: 0.2, score: 5 },
    { weight: 0.25, score: 3 },
    { weight: 0.2, score: 4 },
  ];
  test('weighted score and band', () => {
    assert.equal(weightedScore(kpis), 3.95);
    assert.equal(bandFor(3.95).label, 'On track');
    assert.equal(bandFor(4.6).bonusMultiplier, 1.15);
    assert.equal(weightedScore([{ weight: 1, score: null }]), null);
  });
});

// ---------------------------------------------------------------------------
// HTTP flows against the demo workplace
// ---------------------------------------------------------------------------

describe('HTTP flows (demo workplace)', () => {
  let mongo;
  let app;
  const outbox = [];
  const mailTransport = { name: 'test', version: '1', send: (mail, cb) => (outbox.push(mail.data), cb(null, {})) };
  const call = (method, url, cookies, payload) => app.inject({ method, url, cookies, payload });
  const sessionOf = (res) => ({ rp_session: res.cookies.find((c) => c.name === 'rp_session').value });
  const today = () => localParts(new Date(), TZ).date;

  async function staff(email) {
    const login = await call('POST', '/api/auth/login', undefined, { email, password: 'RosterPro2026!' });
    if (login.cookies.some((c) => c.name === 'rp_session')) return sessionOf(login);
    const code = outbox.at(-1).subject.match(/^(\d{6})/)[1];
    return sessionOf(await call('POST', '/api/auth/mfa/verify', undefined, { challengeId: login.json().challengeId, code }));
  }
  const employee = async (employeeId, pin = '246810') => sessionOf(await call('POST', '/api/auth/employee/login', undefined, { company: 'harbourco', employeeId, pin }));

  let s;

  before(async () => {
    mongo = await MongoMemoryServer.create();
    app = await buildApp({
      logger: false,
      mailTransport,
      env: { MONGODB_URI: mongo.getUri(), JWT_SECRET: 'test-secret-test-secret-test-secret-1234', ENCRYPTION_KEY: KEY, RATE_LIMIT_ENABLED: 'false' },
    });
    await app.ready();
    await seedDemo({ encryptionKey: KEY });
    s = {
      manager: await staff('manager@harbourandco.com.au'),
      payroll: await staff('payroll@harbourandco.com.au'),
      hr: await staff('hr@harbourandco.com.au'),
      admin: await staff('owner@harbourandco.com.au'),
      aisha: await employee('EMP-1042'),
      tom: await employee('EMP-1007'),
    };
  });

  after(async () => {
    await app?.close();
    await mongo?.stop();
  });

  test('a signed-up business manager sets up their workplace and becomes its admin', async () => {
    await User.create({ firstName: 'Sam', lastName: 'Lee', email: 'sam@example.com', role: 'manager', emailVerifiedAt: new Date(), passwordHash: await hashSecret('RosterPro2026!') });
    const sam = await staff('sam@example.com');
    assert.equal((await call('GET', '/api/dashboard', sam)).json().code, 'NO_WORKPLACE');
    assert.equal((await call('GET', '/api/companies/slug-available?slug=harbourco', sam)).json().available, false);

    const taken = await call('POST', '/api/companies', sam, { name: "Sam\u2019s Caf\u00e9", slug: 'harbourco', outlet: { name: 'Newtown' } });
    assert.equal(taken.statusCode, 409);
    assert.equal(taken.json().fields.slug, 'That identifier is taken. Try another.');

    const res = await call('POST', '/api/companies', sam, { name: "Sam\u2019s Caf\u00e9", slug: 'sams-cafe', timeZone: 'Australia/Melbourne', outlet: { name: 'Fitzroy', state: 'VIC' } });
    assert.equal(res.statusCode, 201);
    assert.equal(res.json().user.role, 'admin');
    assert.equal(res.json().user.company.slug, 'sams-cafe');
    assert.equal((await call('GET', '/api/dashboard', sam)).statusCode, 200);
    assert.equal((await call('GET', '/api/outlets', sam)).json().outlets[0].name, 'Fitzroy');
    assert.equal((await call('POST', '/api/companies', sam, { name: 'Again', slug: 'again', outlet: { name: 'X' } })).json().code, 'ALREADY_SET_UP');
  });

  test('admins invite staff by email; the last admin cannot be demoted', async () => {
    const invited = await call('POST', '/api/companies/staff', s.admin, { firstName: 'Kim', lastName: 'Ho', email: 'kim@example.com', role: 'payroll' });
    assert.equal(invited.statusCode, 201);
    assert.equal(invited.json().staff.status, 'invited');
    assert.match(outbox.at(-1).html, /reset-password\?token=/);
    const owner = (await call('GET', '/api/companies/staff', s.admin)).json().staff.find((x) => x.role === 'admin');
    assert.equal((await call('PATCH', `/api/companies/staff/${owner.id}`, s.admin, { role: 'hr' })).json().code, 'LAST_ADMIN');
    assert.equal((await call('GET', '/api/companies/staff', s.manager)).statusCode, 403);
  });

  test('access groups: payroll is payroll-only, leave is for approvers, employees stay in the portal', async () => {
    assert.equal((await call('GET', '/api/payroll/overview', s.manager)).statusCode, 403);
    assert.equal((await call('GET', '/api/payroll/overview', s.payroll)).statusCode, 200);
    assert.equal((await call('GET', '/api/leave', s.payroll)).statusCode, 403);
    assert.equal((await call('GET', '/api/leave', s.aisha)).statusCode, 403);
    assert.equal((await call('GET', '/api/reports/workforce-cost', s.hr)).json().weeks.length, 8);
  });

  test('team: HR adds an employee with a one-time PIN; pay details are masked and hidden from managers', async () => {
    const outlets = (await call('GET', '/api/outlets', s.hr)).json().outlets;
    const res = await call('POST', '/api/employees', s.hr, { firstName: 'Riley', lastName: 'Tan', outlet: outlets[0].id, position: 'Barista', employmentType: 'casual', baseRate: 27 });
    assert.equal(res.statusCode, 201);
    const { employee: riley, login } = res.json();
    assert.match(login.employeeId, /^EMP-\d+$/);
    assert.match(login.pin, /^\d{6}$/);
    const rileySession = await employee(login.employeeId, login.pin);

    const own = await call('PUT', '/api/me/pay-details', rileySession, { bankAccount: { accountName: 'Riley Tan', bsb: '062 000', accountNumber: '9876543' }, tfn: '123456782' });
    assert.deepEqual(own.json().payDetails.bankAccount, { accountName: 'Riley Tan', bsb: '062-000', last4: '6543' });
    assert.equal(own.json().payDetails.tfnLast3, '782');
    assert.equal((await call('PUT', '/api/me/pay-details', rileySession, { tfn: '123456789' })).json().fields.tfn, 'This TFN is not valid. Check the digits.');

    const asHr = (await call('GET', `/api/employees/${riley.id}/profile`, s.hr)).json().employee;
    assert.equal(asHr.payDetails.bankAccount.last4, '6543');
    assert.ok(!JSON.stringify(asHr).includes('9876543'));
    assert.equal((await call('GET', `/api/employees/${riley.id}/profile`, s.manager)).json().employee.payDetails, null);

    const reset = (await call('POST', `/api/employees/${riley.id}/reset-pin`, s.hr)).json().login;
    assert.notEqual((await call('GET', '/api/me/profile', rileySession)).statusCode, 200); // old session revoked
    await employee(login.employeeId, reset.pin);
  });

  test('HECS/HELP: pay details show hasHecsHelp and it can be toggled', async () => {
    // Tom has hasHecsHelp: true from demo data
    const tomProfile = (await call('GET', `/api/employees/${(await User.findOne({ employeeId: 'EMP-1007' }))._id}/profile`, s.hr)).json().employee;
    assert.equal(tomProfile.payDetails.hasHecsHelp, true);

    // Toggle it off
    const tomId = (await User.findOne({ employeeId: 'EMP-1007' }))._id.toString();
    await call('PUT', `/api/employees/${tomId}/pay-details`, s.hr, { hasHecsHelp: false });
    const updated = (await call('GET', `/api/employees/${tomId}/profile`, s.hr)).json().employee;
    assert.equal(updated.payDetails.hasHecsHelp, false);

    // Toggle it back on
    await call('PUT', `/api/employees/${tomId}/pay-details`, s.hr, { hasHecsHelp: true });
  });

  test('leave: request → approve deducts the balance, opens the shifts and blocks re-rostering', async () => {
    const from = addDays(mondayOf(today()), 14);
    // Give Aisha a published shift that week so approval has something to open up.
    const shift = await call('POST', '/api/rosters/shifts', s.manager, { employee: (await User.findOne({ employeeId: 'EMP-1042' }))._id.toString(), outlet: (await call('GET', '/api/outlets', s.manager)).json().outlets[0].id, date: addDays(from, 1), start: '06:00', end: '14:00' });
    await call('POST', '/api/rosters/publish', s.manager, { from, days: 7 });

    const before = (await call('GET', '/api/me/leave', s.aisha)).json();
    const req = await call('POST', '/api/me/leave', s.aisha, { type: 'annual', from, to: addDays(from, 1), note: 'Moving house' });
    assert.equal(req.statusCode, 201);
    const { request } = req.json();
    assert.equal(request.hours, 7.5 + 7.6); // the rostered shift's paid hours + a standard day

    const decided = (await call('POST', `/api/leave/${request.id}/decide`, s.manager, { approve: true })).json();
    assert.equal(decided.request.status, 'approved');
    assert.equal(decided.openedShifts, 1);
    const after = (await call('GET', '/api/me/leave', s.aisha)).json();
    assert.equal(Math.round((before.balances.annual - after.balances.annual) * 10) / 10, 15.1);

    const opened = await Shift.findById(shift.json().shift.id);
    assert.equal(opened.employee, null);
    assert.equal(opened.live.employee, null);
    const back = await call('PATCH', `/api/rosters/shifts/${opened._id}`, s.manager, { employee: String(request.employee.id) });
    const roster = (await call('GET', `/api/rosters?from=${from}&days=7`, s.manager)).json();
    assert.ok(back.statusCode === 409 || roster.issues.some((i) => i.code === 'ON_LEAVE'));

    const overlap = await call('POST', '/api/me/leave', s.aisha, { type: 'unpaid', from, to: from });
    assert.equal(overlap.json().fields.from, 'You already have leave in those dates.');
  });

  test('pay run: hours gate → calculate → approve → ABA → STP → payslips in the portal', async () => {
    const overview = (await call('GET', '/api/payroll/overview', s.payroll)).json();
    assert.ok(overview.hours.unapproved > 0);
    const from = overview.period.from;
    assert.equal((await call('POST', '/api/payroll/runs', s.payroll, { from })).json().code, 'HOURS_NOT_APPROVED');

    // Approve everything in the period (and close anything still on the clock) so it can be paid.
    await TimeEntry.updateMany({ date: { $gte: from, $lte: overview.period.to }, status: { $in: ['open', 'submitted', 'queried'] } }, { status: 'approved', clockOut: { at: new Date() } });
    const calc = await call('POST', '/api/payroll/runs', s.payroll, { from });
    assert.equal(calc.statusCode, 200);
    const run = calc.json().run;
    assert.equal(run.status, 'draft');
    const tom = run.items.find((i) => i.employee.name === 'Tom Whelan');
    assert.ok(tom.lines.some((l) => l.key === 'leave_compassionate'), 'compassionate leave is paid');
    // Tom has hasHecsHelp: true, so his HECS/HELP deduction should be in the response
    assert.ok(tom.hecsHelp >= 0, 'hecsHelp should be present in pay item');
    assert.ok(run.items.every((i) => Math.abs(i.net - (i.gross - i.payg - (i.hecsHelp ?? 0))) < 0.005));

    assert.equal((await call('POST', `/api/payroll/runs/${run.id}/stp`, s.payroll)).json().code, 'PAY_RUN_STATE');
    const approved = (await call('POST', `/api/payroll/runs/${run.id}/approve`, s.payroll)).json().run;
    assert.equal(approved.status, 'approved');
    assert.equal(await TimeEntry.countDocuments({ date: { $gte: from, $lte: overview.period.to }, status: 'approved' }), 0);
    assert.equal((await call('POST', `/api/payroll/runs/${run.id}/stp`, s.payroll)).json().code, 'ABA_NOT_GENERATED');

    const aba = (await call('POST', `/api/payroll/runs/${run.id}/aba`, s.payroll)).json().run.aba;
    // ABA records may be more than items due to split bank accounts (Tom has two accounts)
    assert.ok(aba.records >= run.items.length, 'ABA should have at least one record per employee (more for splits)');
    const file = await call('GET', `/api/payroll/runs/${run.id}/aba`, s.payroll);
    assert.match(file.headers['content-disposition'], /\.aba"/);
    assert.ok(file.body.split('\r\n').filter(Boolean).every((l) => l.length === 120));

    const done = (await call('POST', `/api/payroll/runs/${run.id}/stp`, s.payroll)).json().run;
    assert.equal(done.status, 'completed');
    assert.match(done.stp.receipt, /^SIM-STP-/);

    const mine = (await call('GET', '/api/me/payslips', s.aisha)).json().payslips;
    assert.equal(mine[0].periodStart, from);
    const pdf = await call('GET', `/api/me/payslips/${mine[0].id}/pdf`, s.aisha);
    assert.equal(pdf.headers['content-type'], 'application/pdf');
    assert.ok(pdf.rawPayload.subarray(0, 8).toString() === '%PDF-1.4');
    // Someone else's payslip is not found.
    assert.equal((await call('GET', `/api/me/payslips/${mine[0].id}`, s.tom)).statusCode, 404);
  });

  test('bank accounts: list, change request, approve workflow and audit', async () => {
    const tomId = (await User.findOne({ employeeId: 'EMP-1007' }))._id.toString();

    // List Tom's split accounts
    const accounts = (await call('GET', `/api/bank-accounts/${tomId}`, s.hr)).json().accounts;
    assert.equal(accounts.length, 2, 'Tom should have 2 bank accounts');
    assert.ok(accounts.some((a) => a.isPrimary));
    assert.ok(accounts.some((a) => a.splitType === 'percentage' && a.splitValue === 20));

    // Sofia's pending bank change request exists from seeder
    const pending = (await call('GET', '/api/bank-accounts/requests/pending', s.hr)).json().requests;
    assert.ok(pending.length >= 1, 'at least one pending request from seeder');
    const sofiaReq = pending.find((r) => r.proposed?.last4 === '9999');
    assert.ok(sofiaReq, "Sofia's pending request should exist");

    // Approve it
    const reviewed = (await call('POST', `/api/bank-accounts/requests/${sofiaReq.id}/review`, s.hr, { approved: true, note: 'Looks good' })).json().request;
    assert.equal(reviewed.status, 'approved');

    // Check audit log
    const sofiaId = (await User.findOne({ employeeId: 'EMP-1076' }))._id.toString();
    const audit = (await call('GET', `/api/bank-accounts/${sofiaId}/audit`, s.hr)).json().entries;
    assert.ok(audit.length >= 1, 'audit entry exists after approval');
    assert.equal(audit[0].action, 'approve');

    // Can't approve again
    const double = await call('POST', `/api/bank-accounts/requests/${sofiaReq.id}/review`, s.hr, { approved: true });
    assert.equal(double.json().code, 'ALREADY_REVIEWED');
  });

  test('employee portal: bank account list and change request', async () => {
    // Tom can list his own bank accounts
    const mine = (await call('GET', '/api/me/bank-accounts', s.tom)).json().accounts;
    assert.equal(mine.length, 2, 'Tom sees his 2 accounts in the portal');

    // Tom requests a change
    const req = await call('POST', '/api/me/bank-accounts/request', s.tom, {
      type: 'add',
      proposed: { accountName: 'Tom Emergency', bsb: '032-002', accountNumber: '20029100', splitType: 'fixed', splitValue: 50 },
    });
    assert.equal(req.statusCode, 201);
    assert.equal(req.json().request.type, 'add');
    assert.equal(req.json().request.status, 'pending');
  });

  test('Excel reports: workforce cost xlsx is a valid file', async () => {
    const xlsx = await call('GET', '/api/reports/workforce-cost.xlsx', s.hr);
    assert.equal(xlsx.statusCode, 200);
    assert.match(xlsx.headers['content-type'], /spreadsheetml/);
    assert.ok(xlsx.rawPayload.length > 100, 'xlsx file should have content');
  });

  test('Excel reports: salary register, tax summary, super and leave liability', async () => {
    for (const path of ['/api/reports/salary-register.xlsx', '/api/reports/tax-summary.xlsx', '/api/reports/super-liability.xlsx', '/api/reports/leave-liability.xlsx']) {
      const res = await call('GET', path, s.hr);
      assert.equal(res.statusCode, 200, `${path} should return 200`);
      assert.match(res.headers['content-type'], /spreadsheetml/, `${path} should be xlsx`);
      assert.ok(res.rawPayload.length > 100, `${path} should have content`);
    }
  });

  test('onboarding: auto tasks tick themselves from the data; manual ones by HR', async () => {
    const [o] = (await call('GET', '/api/onboarding', s.hr)).json().onboardings;
    const bank = o.tasks.find((t) => t.key === 'bank');
    assert.equal(bank.done, false);
    await call('PUT', `/api/employees/${o.employee.id}/pay-details`, s.hr, { bankAccount: { accountName: 'Harper Calloway', bsb: '062-014', accountNumber: '55501234' } });
    const after = (await call('GET', `/api/onboarding/${o.id}`, s.hr)).json().onboarding;
    assert.equal(after.tasks.find((t) => t.key === 'bank').done, true);
    assert.equal((await call('PATCH', `/api/onboarding/${o.id}/tasks/bank`, s.hr, { done: false })).json().code, 'AUTO_TASK');
    const ticked = (await call('PATCH', `/api/onboarding/${o.id}/tasks/foodSafety`, s.hr, { done: true })).json().onboarding;
    assert.equal(ticked.compliance.find((c) => c.key === 'foodSafety').ok, true);
  });

  test('appraisals: self-assessment → score → sign → acknowledge, bonus queued for the next run', async () => {
    const [mine] = (await call('GET', '/api/me/appraisals', s.aisha)).json().appraisals;
    assert.equal(mine.status, 'self_assessment');
    const missing = await call('POST', `/api/me/appraisals/${mine.id}/self`, s.aisha, { scores: { quality: 5 } });
    assert.equal(missing.statusCode, 400);
    const self = (await call('POST', `/api/me/appraisals/${mine.id}/self`, s.aisha, { scores: { quality: 5, teamwork: 5, compliance: 4, growth: 5 }, comment: 'Great half' })).json().appraisal;
    assert.equal(self.status, 'review');

    assert.equal((await call('POST', `/api/appraisals/${mine.id}/sign`, s.hr)).json().code, 'REVIEW_INCOMPLETE');
    await call('PATCH', `/api/appraisals/${mine.id}/scores`, s.hr, { scores: { quality: 5, teamwork: 5, compliance: 4, growth: 5 } });
    const signed = (await call('POST', `/api/appraisals/${mine.id}/sign`, s.hr)).json().appraisal;
    assert.equal(signed.overall, 4.75);
    assert.equal(signed.band.label, 'Exceeds expectations');
    assert.equal(signed.bonusMultiplier, 1.15);
    assert.equal((await call('PATCH', `/api/appraisals/${mine.id}/scores`, s.hr, { scores: { quality: 1 } })).json().code, 'REVIEW_SIGNED');
    assert.equal((await call('POST', `/api/me/appraisals/${mine.id}/acknowledge`, s.aisha)).json().appraisal.status, 'acknowledged');
    assert.equal((await call('GET', '/api/appraisals', s.manager)).statusCode, 403);
  });
});
