/**
 * Turns an existing admin's company into a ready-to-present Domain A demo (rostering, time
 * tracking, employee portal, geofencing) on Brisbane outlets. Safe to re-run — re-run it
 * shortly before a demo so the demo employee has a shift running "now".
 *
 *   npm run demo:account -- usamaahmedautomation@gmail.com
 *
 * WARNING: wipes and rebuilds the company's shifts, timesheets, requests, templates, geofence
 * alerts, leave, pay runs, appraisals and notifications. Users are upserted, never deleted.
 * Staff/demo-employee emails are Gmail "+" aliases of the admin's address, so MFA codes land in
 * the admin's inbox.
 */
import mongoose from 'mongoose';
import { Company } from '../src/modules/companies/company.model.js';
import { Outlet } from '../src/modules/outlets/outlet.model.js';
import { User } from '../src/modules/users/user.model.js';
import { Shift } from '../src/modules/rosters/shift.model.js';
import { ShiftRequest } from '../src/modules/rosters/shift-request.model.js';
import { RosterTemplate } from '../src/modules/rosters/template.model.js';
import { TimeEntry } from '../src/modules/timesheets/time-entry.model.js';
import { GeoAlert } from '../src/modules/geofence/geo-alert.model.js';
import { Notification } from '../src/modules/notifications/notification.model.js';
import { LeaveRequest } from '../src/modules/leave/leave-request.model.js';
import { PayRun } from '../src/modules/payroll/pay-run.model.js';
import { Appraisal } from '../src/modules/appraisals/appraisal.model.js';
import { createPayrollService } from '../src/modules/payroll/payroll.service.js';
import { HR_POLICY } from '../src/config/hr.policy.js';
import { createCipher, hashSecret } from '../src/lib/crypto.js';
import { classifyHours } from '../src/lib/hours.js';
import { addDays, localParts, mondayOf, toHHMM, toMinutes, weekdayOf, zonedInstant } from '../src/lib/time.js';
import { plannedHours } from '../src/modules/rosters/roster.service.js';

const PASSWORD = 'BalunDemo2026!';
const PIN = '246810';
const DEMO_TFN = '123456782'; // passes the ATO checksum — demo only
const HISTORY_WEEKS = 5; // covers Labour Day (5 Oct) and two full pay fortnights

const OUTLETS = [
  { key: 'cbd', name: 'Brisbane CBD', code: 'BNE CBD', address: '120 Queen St, Brisbane City QLD 4000', lat: -27.4688, lng: 153.0251, ips: ['203.0.113.0/24'] },
  { key: 'sb', name: 'South Bank', code: 'South Bank', address: '1 Grey St, South Brisbane QLD 4101', lat: -27.4766, lng: 153.0215 },
  { key: 'fv', name: 'Fortitude Valley', code: 'Valley', address: '300 Brunswick St, Fortitude Valley QLD 4006', lat: -27.4574, lng: 153.0347 },
  { key: 'ch', name: 'Chermside', code: 'Chermside', address: '395 Hamilton Rd, Chermside QLD 4032', lat: -27.3856, lng: 153.031 },
  { key: 'in', name: 'Indooroopilly', code: 'Indro', address: '322 Moggill Rd, Indooroopilly QLD 4068', lat: -27.4997, lng: 152.9733 },
];
const T = { open: ['06:00', '14:00'], mid: ['10:00', '18:00'], close: ['14:00', '22:00'], am: ['07:00', '11:00'], pm: ['17:00', '21:00'], short: ['07:00', '12:00'] };

/** Slot k at each outlet: position, rate, type, home template, skills, extra settings. */
const SLOTS = [
  { position: 'Shift Supervisor', rate: 34.5, type: 'full_time', tpl: 'open', skills: ['Barista', 'Front of House'] },
  { position: 'Barista', rate: 28.4, type: 'part_time', tpl: 'open', skills: ['Front of House'], min: 20, prefs: { times: ['morning'] } },
  { position: 'Barista', rate: 27.5, type: 'casual', tpl: 'mid', skills: [] },
  { position: 'Cook', rate: 31.2, type: 'full_time', tpl: 'mid', skills: ['Kitchen Hand'] },
  { position: 'Front of House', rate: 26.9, type: 'casual', tpl: 'close', skills: ['Barista'], max: 25 },
  { position: 'Kitchen Hand', rate: 25.1, type: 'casual', tpl: 'close', skills: [] },
  { position: 'Front of House', rate: 26.9, type: 'part_time', tpl: 'mid', skills: [], min: 28 },
  { position: 'Barista', rate: 28.4, type: 'casual', tpl: 'close', skills: [], prefs: { times: ['evening'] } },
  { position: 'Cook', rate: 31.2, type: 'part_time', tpl: 'close', skills: ['Kitchen Hand'], min: 15 },
  { position: 'Kitchen Hand', rate: 25.1, type: 'part_time', tpl: 'open', skills: [] },
];
const COUNTS = { cbd: 8, sb: 6, fv: 10, ch: 5, in: 7 };
const FIRST = ['Olivia', 'Jack', 'Charlotte', 'William', 'Amelia', 'Lucas', 'Mia', 'Henry', 'Isla', 'Oliver', 'Ava', 'Leo', 'Grace', 'Ethan', 'Chloe', 'James', 'Zoe', 'Harrison', 'Ruby', 'Mason', 'Sienna', 'Cooper', 'Matilda', 'Archie', 'Ivy', 'Hudson', 'Willow', 'Lachlan', 'Evie', 'Riley', 'Hannah', 'Arjun', 'Mei', 'Kai', 'Fatima', 'Diego'];
const LAST = ['Smith', 'Nguyen', 'Patel', 'Williams', 'Brown', 'Chen', 'Taylor', 'Singh', 'Wilson', 'Kelly', 'Martin', 'Lee', 'Walker', 'Hall', 'Young', 'Khan', 'Wright', 'Clarke', 'Lopez', 'Murphy'];
const FUNDS = [{ name: 'AustralianSuper', usi: 'STA0100AU' }, { name: 'Hostplus', usi: 'HOS0001AU' }, { name: 'QSuper', usi: 'QSU0100AU' }];

const DEMO_EMPLOYEE = 'SMP-002'; // Jack — MFA on, shift running now, full portal history
const UNDER_MIN = 'SMP-007'; // Mia — minimum 32h but rostered 30h (warning)
const MINOR = 'SMP-014'; // Ethan — 16, after-school availability
const SPLIT = 'SMP-019'; // Ruby — split shifts (07–11 and 17–21)
const ON_CALL = 'SMP-018'; // Harrison — on-call Saturdays

let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const email = process.argv[2];
if (!email) throw new Error('Usage: npm run demo:account -- <admin email>');
await mongoose.connect(process.env.MONGODB_URI);
const owner = await User.findOne({ email });
if (!owner?.company) throw new Error(`No user with a company found for ${email}.`);
const alias = (tag) => email.replace('@', `+${tag}@`);
const cipher = createCipher(process.env.ENCRYPTION_KEY);

const company = await Company.findById(owner.company);
const TZ = company.timeZone;
const now = new Date();
const today = localParts(now, TZ).date;
const thisMonday = mondayOf(today);
const nextMonday = addDays(thisMonday, 7);
const firstMonday = addDays(thisMonday, -7 * HISTORY_WEEKS);
// Fortnights line up with the company's pay period start.
const periodStart = company.payroll?.periodStart ?? thisMonday;
const fortnightOf = (d) => addDays(periodStart, Math.floor((new Date(d) - new Date(periodStart)) / 86_400_000 / 14) * 14);
const currentFortnight = fortnightOf(today);

await Company.updateOne({ _id: company._id }, {
  meta: '5 outlets · Brisbane',
  weeklyWageBudget: company.weeklyWageBudget || 25000,
  ...(company.payroll?.bank?.bsb ? {} : { 'payroll.bank': { accountName: `${company.name} Pty Ltd`, bsb: '064-000', accountNumber: '12345678', bankCode: 'CBA', apcaId: '301500' } }),
});

// --- Outlets (geofences reset to the real addresses) ---
const outlets = {};
for (const o of OUTLETS) {
  outlets[o.key] = await Outlet.findOneAndUpdate(
    { company: company._id, name: o.name },
    { code: o.code, address: o.address, state: 'QLD', isActive: true, geofence: { enabled: true, lat: o.lat, lng: o.lng, radiusM: 150 }, allowedIps: o.ips ?? [] },
    { upsert: true, returnDocument: 'after' },
  );
}
const outletMeta = (id) => OUTLETS.find((o) => String(outlets[o.key]._id) === String(id));

// --- Staff logins ---
const passwordHash = await hashSecret(PASSWORD);
const pinHash = await hashSecret(PIN);
const reset = { isActive: true, lockUntil: null, failedLoginAttempts: 0 };
const STAFF = [
  { tag: 'manager1', firstName: 'Ryan', lastName: 'Fletcher', role: 'manager', outlet: 'cbd' },
  { tag: 'manager2', firstName: 'Sarah', lastName: 'Kowalski', role: 'manager', outlet: 'fv' },
  { tag: 'hr', firstName: 'Nadia', lastName: 'Hassan', role: 'hr' },
  { tag: 'payroll', firstName: 'Michael', lastName: 'Tran', role: 'payroll' },
];
const staff = {};
for (const s of STAFF) {
  staff[s.tag] = await User.findOneAndUpdate(
    { email: alias(s.tag) },
    { email: alias(s.tag), firstName: s.firstName, lastName: s.lastName, role: s.role, company: company._id, outlet: s.outlet ? outlets[s.outlet]._id : undefined, passwordHash, emailVerifiedAt: new Date(), ...reset },
    { upsert: true, returnDocument: 'after' },
  );
}

// --- Employees ---
const emps = []; // { user, outlet (key), slot, pattern: [[day, start, end, type?]] }
let n = 0;
for (const [oi, o] of OUTLETS.entries()) {
  for (let k = 0; k < COUNTS[o.key]; k += 1) {
    const slot = SLOTS[k];
    const employeeId = `SMP-${String(n + 1).padStart(3, '0')}`;
    const first = FIRST[n];
    const last = LAST[((n + 1) * 7) % LAST.length];
    const nDays = slot.type === 'full_time' ? 5 : slot.type === 'part_time' ? 4 : 3;
    let days = Array.from({ length: nDays }, (_, i) => (oi + k + i * (nDays === 5 ? 1 : 2)) % 7).sort();
    let pattern = days.map((d) => [d, ...T[slot.tpl]]);
    let availability = [];
    let age = 20 + ((n * 5) % 25);
    if (slot.type === 'casual') availability = [...new Set([...days, (days.at(-1) + 1) % 7])].map((day) => ({ day, start: '06:00', end: '23:00' }));
    if (employeeId === MINOR) {
      age = 16;
      availability = [0, 1, 2, 3, 4].map((day) => ({ day, start: '15:00', end: '21:00' })).concat([5, 6].map((day) => ({ day, start: '07:00', end: '21:00' })));
      pattern = [[5, ...T.short], [6, ...T.short]];
    }
    if (employeeId === SPLIT) pattern = days.flatMap((d) => [[d, ...T.am], [d, ...T.pm]]);
    if (employeeId === ON_CALL) pattern = [...pattern.filter(([d]) => d !== 5).slice(0, 4), [5, '08:00', '16:00', 'on_call']];

    const isDemo = employeeId === DEMO_EMPLOYEE;
    const acct = String(10000000 + n * 137911);
    const startDate = `202${4 + (k % 3)}-0${1 + (k % 9)}-1${k % 9}`;
    const user = await User.findOneAndUpdate(
      { company: company._id, employeeId },
      {
        firstName: first, lastName: last, role: 'employee', pinHash, ...reset,
        email: isDemo ? alias('jack') : undefined, emailVerifiedAt: isDemo ? new Date() : undefined, mfaEnabled: isDemo,
        phone: isDemo ? '0412345678' : undefined, address: isDemo ? '18 Boundary St, West End QLD 4101' : undefined,
        outlet: outlets[o.key]._id, position: slot.position, skills: slot.skills, employmentType: slot.type, baseRate: slot.rate,
        minWeeklyHours: employeeId === UNDER_MIN ? 32 : (slot.min ?? null), maxWeeklyHours: slot.max ?? null, availability,
        preferences: { outlets: isDemo ? [outlets.cbd._id, outlets.sb._id] : [], times: slot.prefs?.times ?? [], notes: isDemo ? 'Studying Tue/Thu evenings — mornings preferred.' : '' },
        dateOfBirth: new Date(Date.UTC(Number(today.slice(0, 4)) - age, (n * 3) % 12, 1 + (n % 27))),
        startDate,
        tfnEncrypted: cipher.encrypt(DEMO_TFN), taxFreeThreshold: true,
        bankAccount: { accountName: `${first} ${last}`, bsb: '064-000', accountNumberEncrypted: cipher.encrypt(acct), last4: acct.slice(-4) },
        superFund: { ...FUNDS[n % 3], memberNumber: `M${acct.slice(-6)}` },
        workRights: { status: 'verified', verifiedAt: new Date(`${startDate}T00:00:00Z`) },
        leaveBalances: slot.type === 'casual' ? { annual: 0, personal: 0, longService: 0 } : { annual: 40 + ((n * 13) % 60), personal: 20 + ((n * 7) % 30), longService: (n * 3) % 20 },
        emergencyContact: { name: 'Next of kin', phone: '0400000000', relationship: 'Family' },
      },
      { upsert: true, returnDocument: 'after' },
    );
    emps.push({ user, outlet: o.key, slot, pattern });
    n += 1;
  }
}
const byId = Object.fromEntries(emps.map((e) => [e.user.employeeId, e]));
const userIds = [owner, ...Object.values(staff), ...emps.map((e) => e.user)].map((u) => u._id);

// --- Wipe workforce data ---
const scope = { company: company._id };
await Promise.all([Shift, ShiftRequest, RosterTemplate, TimeEntry, GeoAlert, LeaveRequest, PayRun, Appraisal].map((M) => M.deleteMany(scope)));
await Notification.deleteMany({ user: { $in: userIds } });

// --- Leave (decided first so approved days are left off the roster) ---
const weekdaysFrom = (from, count) => {
  const out = [];
  for (let d = from; out.length < count; d = addDays(d, 1)) if (weekdayOf(d) < 5) out.push(d);
  return out;
};
const shiftDayOf = (e, monday) => addDays(monday, e.pattern.find(([d]) => d < 5)?.[0] ?? e.pattern[0][0]);
const LEAVE = [
  { emp: 'SMP-007', type: 'personal', from: shiftDayOf(byId['SMP-007'], addDays(thisMonday, -14)), days: 1, note: 'Sick — medical certificate attached.', status: 'approved' },
  { emp: 'SMP-012', type: 'compassionate', from: shiftDayOf(byId['SMP-012'], addDays(thisMonday, -21)), days: 1, note: 'Family funeral.', status: 'approved' },
  { emp: DEMO_EMPLOYEE, type: 'annual', from: addDays(thisMonday, 42), days: 3, note: 'Christmas with family in Cairns.', status: 'approved' },
  { emp: DEMO_EMPLOYEE, type: 'personal', from: shiftDayOf(byId[DEMO_EMPLOYEE], addDays(thisMonday, -28)), days: 1, note: 'Dentist.', status: 'approved' },
  { emp: 'SMP-001', type: 'annual', from: addDays(thisMonday, 21), days: 5, note: 'Family holiday to the Gold Coast.' },
  { emp: 'SMP-004', type: 'personal', from: addDays(today, 2), days: 1, note: 'Doctor’s appointment.' },
  { emp: 'SMP-010', type: 'annual', from: addDays(thisMonday, 28), days: 3, note: 'Long weekend in Noosa.' },
  { emp: 'SMP-016', type: 'longService', from: addDays(thisMonday, 49), days: 5, note: 'Overseas trip.' },
  { emp: 'SMP-020', type: 'unpaid', from: addDays(thisMonday, 14), days: 2, note: 'Moving house.' },
  { emp: 'SMP-027', type: 'unpaid', from: addDays(thisMonday, 7), days: 1, note: 'Uni exam.' },
  { emp: 'SMP-025', type: 'annual', from: nextMonday, days: 3, note: 'Too many people off that week.', status: 'declined' },
  { emp: 'SMP-031', type: 'unpaid', from: addDays(thisMonday, -5), days: 1, note: 'Personal matters.', status: 'cancelled' },
];
const onLeave = new Set();
for (const l of LEAVE) {
  const days = weekdaysFrom(l.from, l.days).map((date) => ({ date, hours: HR_POLICY.leave.hoursPerDay }));
  const status = l.status ?? 'pending';
  if (status === 'approved') for (const d of days) onLeave.add(`${byId[l.emp].user._id}|${d.date}`);
  await LeaveRequest.create({
    company: company._id, employee: byId[l.emp].user._id, type: l.type, from: days[0].date, to: days.at(-1).date, days,
    hours: days.length * HR_POLICY.leave.hoursPerDay, note: l.note, status,
    ...(status === 'pending' ? {} : { decidedBy: staff.hr._id, decidedAt: new Date() }),
  });
}

// --- Shifts: history, this week and next week published ---
const demo = byId[DEMO_EMPLOYEE];
const nowMinute = localParts(now, TZ).minutes;
const demoStart = Math.max(0, Math.floor(nowMinute / 30) * 30 - 60);
const demoToday = [toHHMM(demoStart), toHHMM((demoStart + 480) % 1440)];

const shiftDocs = [];
const place = ({ employee = null, outlet, date, start, end, position, type = 'standard', publish = true }) => {
  const doc = new Shift({ company: company._id, employee, outlet, date, start, end, position, type, createdBy: staff.manager1._id });
  if (publish) doc.publish(now);
  shiftDocs.push(doc);
  return doc;
};
for (let w = HISTORY_WEEKS; w >= -1; w -= 1) {
  const monday = addDays(thisMonday, -7 * w);
  for (const e of emps) {
    for (const [day, start, end, type] of e.pattern) {
      const date = addDays(monday, day);
      if (onLeave.has(`${e.user._id}|${date}`)) continue;
      if (e === demo && date === today) continue; // replaced below
      if (e === demo && date === addDays(today, 1) && demoStart + 480 > 20 * 60) continue; // keep 10h rest after tonight
      place({ employee: e.user._id, outlet: outlets[e.outlet]._id, date, start, end, position: e.slot.position, type });
    }
  }
}
// The demo employee always has a shift running now, so live clock-in works.
const demoShift = place({ employee: demo.user._id, outlet: outlets.cbd._id, date: today, start: demoToday[0], end: demoToday[1], position: demo.slot.position });

// Open shifts for the marketplace (this week's remaining days and next week).
const OPEN = [
  [5, 'mid', 'cbd', 'Barista'], [6, 'close', 'sb', 'Front of House'], [4, 'close', 'fv', 'Cook'], [5, 'open', 'ch', 'Kitchen Hand'], [6, 'mid', 'in', 'Barista'],
];
for (const monday of [thisMonday, nextMonday]) {
  for (const [day, tpl, o, position] of OPEN) {
    const date = addDays(monday, day);
    if (date > today) place({ outlet: outlets[o]._id, date, start: T[tpl][0], end: T[tpl][1], position });
  }
}

// Draft (unpublished) changes next week that break the rules — for the conflict-detection demo.
const draftDay = (e, nth = 0) => addDays(nextMonday, e.pattern[nth][0]);
const charlotte = byId['SMP-003'];
place({ employee: charlotte.user._id, outlet: outlets.sb._id, date: draftDay(charlotte), start: '12:00', end: '20:00', position: 'Barista', publish: false }); // double-booked across outlets
place({ employee: byId[MINOR].user._id, outlet: outlets.sb._id, date: addDays(nextMonday, 3), start: '16:00', end: '22:00', position: 'Kitchen Hand', publish: false }); // minor after 21:00
const olivia = byId['SMP-001'];
const oliviaFree = [0, 1, 2, 3, 4, 5, 6].find((d) => !olivia.pattern.some(([p]) => p === d));
place({ employee: olivia.user._id, outlet: outlets.cbd._id, date: addDays(nextMonday, oliviaFree), start: '06:00', end: '14:00', position: 'Shift Supervisor', publish: false }); // over 38h
const mason = byId['SMP-020'];
const masonOff = [0, 1, 2, 3, 4, 5, 6].find((d) => !mason.user.availability.some((a) => a.day === d));
place({ employee: mason.user._id, outlet: outlets.fv._id, date: addDays(nextMonday, masonOff), start: '10:00', end: '18:00', position: 'Kitchen Hand', publish: false }); // unavailable
const lucas = byId['SMP-006'];
const lucasFree = [0, 1, 2, 3, 4, 5, 6].find((d) => !lucas.pattern.some(([p]) => p === d) && lucas.user.availability.some((a) => a.day === d));
place({ employee: lucas.user._id, outlet: outlets.cbd._id, date: addDays(nextMonday, lucasFree ?? 0), start: '10:00', end: '16:00', position: 'Barista', publish: false }); // skill mismatch
place({ outlet: outlets.ch._id, date: addDays(nextMonday, 2), start: '10:00', end: '18:00', position: 'Barista', publish: false }); // new open shift for auto-schedule
place({ outlet: outlets.in._id, date: addDays(nextMonday, 3), start: '14:00', end: '22:00', position: 'Front of House', publish: false });
await Shift.insertMany(shiftDocs);

// --- Templates ---
const rel = (s, monday) => Math.round((new Date(s.date) - new Date(monday)) / 86_400_000);
const weekShifts = shiftDocs.filter((s) => s.live && s.employee && s.date >= addDays(thisMonday, -7) && s.date < thisMonday);
await RosterTemplate.create({
  company: company._id, name: 'Standard week — all outlets', days: 7, createdBy: staff.manager1._id,
  shifts: weekShifts.map((s) => ({ dayOffset: rel(s, addDays(thisMonday, -7)), employee: s.employee, outlet: s.outlet, start: s.start, end: s.end, position: s.position, type: s.type })),
});
await RosterTemplate.create({
  company: company._id, name: 'Weekend rush — open shifts', days: 7, createdBy: staff.manager1._id,
  shifts: OUTLETS.flatMap((o, i) => [5, 6].flatMap((day) => [
    { dayOffset: day, outlet: outlets[o.key]._id, start: '09:00', end: '17:00', position: i % 2 ? 'Front of House' : 'Barista', type: 'standard' },
    { dayOffset: day, outlet: outlets[o.key]._id, start: '11:00', end: '15:00', position: 'Kitchen Hand', type: 'standard' },
  ])),
});

// --- Timesheets for every finished published shift ---
const lastMonday = addDays(thisMonday, -7);
const entries = [];
const alerts = [];
const special = { // date → scenario, last week
  'SMP-016': { date: addDays(lastMonday, byId['SMP-016'].pattern[0][0]), kind: 'blocked' },
  'SMP-022': { date: addDays(lastMonday, byId['SMP-022'].pattern[1][0]), kind: 'outside_out' },
  'SMP-008': { date: addDays(lastMonday, byId['SMP-008'].pattern[0][0]), kind: 'ip' },
};
for (const s of shiftDocs.filter((x) => x.live?.employee && x !== demoShift)) {
  const e = emps.find((x) => String(x.user._id) === String(s.employee));
  const planned = plannedHours(s.live);
  const startAt = zonedInstant(s.date, toMinutes(s.start), TZ);
  const sp = special[e.user.employeeId]?.date === s.date ? special[e.user.employeeId].kind : null;
  const late = rand() < 0.12 ? 6 + Math.floor(rand() * 20) : Math.round(rand() * 6) - 3;
  const extra = rand() < 0.1 ? 30 + Math.floor(rand() * 60) : Math.round(rand() * 10) - 5;
  const inAt = new Date(startAt.getTime() + late * 60_000);
  const outAt = new Date(startAt.getTime() + (planned.minutes + extra) * 60_000);
  if (outAt > now) continue;
  const o = outletMeta(s.outlet);
  if (sp === 'blocked') {
    // Tried from home 2.3 km away and was refused; a manager added the shift's hours manually later.
    alerts.push({ company: company._id, employee: s.employee, outlet: s.outlet, kind: 'clock_in_blocked', date: s.date, distanceM: 2300, accuracyM: 15, ip: '198.51.100.24', reason: `You're 2.3 km from ${o.name}.`, createdAt: new Date(startAt.getTime() - 10 * 60_000) });
    continue; // no-show on the timesheet
  }
  if (rand() < 0.03) continue; // no-show
  const ev = (t, dist, extraFields = {}) => ({ at: t, lat: o.lat + dist / 111_000, lng: o.lng, accuracyM: 10, distanceM: dist, ip: '203.0.113.20', method: 'gps', insideFence: dist <= 150, ...extraFields });
  const inLocal = localParts(inAt, TZ);
  const bs = new Date(inAt.getTime() + 4 * 3_600_000);
  const breaks = planned.breakMinutes ? [{ start: bs, end: new Date(bs.getTime() + planned.breakMinutes * 60_000) }] : [];
  const calc = classifyHours({ date: inLocal.date, startMinute: inLocal.minutes, minutes: (outAt - inAt) / 60_000, breaks: breaks.map((b) => [(b.start - inAt) / 60_000, (b.end - inAt) / 60_000]) });
  const outDist = sp === 'outside_out' ? 1200 : 15 + Math.floor(rand() * 40);
  const flags = [...(late > 5 ? ['late_start'] : []), ...(extra >= 30 ? ['overtime'] : []), ...(sp === 'outside_out' ? ['outside_fence_out'] : []), ...(sp === 'ip' ? ['ip_verified'] : [])];
  entries.push({
    company: company._id, employee: s.employee, outlet: s.outlet, shift: s._id, date: s.date,
    clockIn: sp === 'ip' ? ev(inAt, 0, { accuracyM: 850, distanceM: undefined, lat: undefined, lng: undefined, method: 'ip', insideFence: true }) : ev(inAt, 15 + Math.floor(rand() * 40)),
    clockOut: ev(outAt, outDist), breaks,
    status: s.date < currentFortnight ? 'approved' : 'submitted',
    flags, hours: calc.hours, paidHours: calc.paidHours, breakMinutes: calc.breakMinutes, weightedHours: calc.weightedHours,
    rosteredHours: planned.paidHours, startVarianceMinutes: late,
    ...(s.date < currentFortnight ? { approvedBy: staff.manager1._id, approvedAt: new Date(`${s.date}T12:00:00Z`) } : {}),
  });
  if (sp === 'outside_out') alerts.push({ company: company._id, employee: s.employee, outlet: s.outlet, kind: 'clock_out_outside', date: s.date, distanceM: 1200, accuracyM: 10, ip: '203.0.113.20', reason: `You're 1.2 km from ${o.name}.`, createdAt: outAt });
}
await TimeEntry.insertMany(entries);
await GeoAlert.insertMany(alerts);

// --- Shift requests ---
const futureOf = (id, from = today) => shiftDocs.find((s) => s.live && String(s.employee) === String(byId[id].user._id) && s.date > from);
const openFuture = shiftDocs.filter((s) => s.live && !s.employee && s.date > today);
const swapA = futureOf('SMP-010');
if (swapA) await ShiftRequest.create({ company: company._id, type: 'swap', shift: swapA._id, requester: byId['SMP-010'].user._id, target: byId['SMP-011'].user._id, note: 'Uni exam that morning — Ava is keen to swap.' });
const swapB = futureOf('SMP-026');
if (swapB) await ShiftRequest.create({ company: company._id, type: 'swap', shift: swapB._id, requester: byId['SMP-026'].user._id, target: byId['SMP-027'].user._id, note: 'Kid’s school concert.' });
const release = futureOf('SMP-033');
if (release) await ShiftRequest.create({ company: company._id, type: 'release', shift: release._id, requester: byId['SMP-033'].user._id, note: 'Can anyone cover? Family visiting.' });
const claimBarista = openFuture.find((s) => s.position === 'Barista' && String(s.outlet) === String(outlets.cbd._id));
if (claimBarista) await ShiftRequest.create({ company: company._id, type: 'claim', shift: claimBarista._id, requester: byId['SMP-003'].user._id, note: 'Happy to pick this up.' });
const claimFoh = openFuture.find((s) => s.position === 'Front of House');
if (claimFoh) await ShiftRequest.create({ company: company._id, type: 'claim', shift: claimFoh._id, requester: byId['SMP-013'].user._id, note: 'I can do this one.' });
const pastDemo = shiftDocs.find((s) => s.live && String(s.employee) === String(demo.user._id) && s.date < thisMonday && s.date >= lastMonday);
if (pastDemo) await ShiftRequest.create({ company: company._id, type: 'swap', shift: pastDemo._id, requester: demo.user._id, target: byId['SMP-008'].user._id, note: 'Swapping for Henry’s Thursday.', status: 'approved', decidedBy: staff.manager1._id, decidedAt: addHours(now, -24 * 9) });

// --- Pay runs: two completed fortnights through the real payroll service ---
const payroll = createPayrollService({ config: { ENCRYPTION_KEY: process.env.ENCRYPTION_KEY, APP_URL: process.env.APP_URL }, mail: { send: async () => {} } });
const payUser = await User.findById(staff.payroll._id).populate('company');
const runs = [];
for (const from of [addDays(currentFortnight, -28), addDays(currentFortnight, -14)]) {
  if (from < firstMonday) continue;
  const run = await payroll.calculate(payUser, { from });
  await payroll.approve(payUser, run.id);
  await payroll.generateAba(payUser, run.id);
  await payroll.lodgeStp(payUser, run.id);
  runs.push(from);
}

// --- Performance reviews ---
const kpis = (self, score) => HR_POLICY.appraisals.kpis.map((k, i) => ({ key: k.key, label: k.label, weight: k.weight, self: self?.[i] ?? null, score: score?.[i] ?? null }));
const bandOf = (overall) => HR_POLICY.appraisals.bands.find((b) => overall >= b.min);
for (const [i, [cycle, overall]] of [['H1 FY25', 3.4], ['H2 FY25', 3.8], ['H1 FY26', 4.2]].entries()) {
  const signedAt = new Date(Date.UTC(2025 + Math.floor((i + 1) / 2), (i + 1) % 2 ? 0 : 6, 20));
  const band = bandOf(overall);
  await Appraisal.create({ company: company._id, employee: demo.user._id, reviewer: staff.hr._id, cycle, status: 'acknowledged', kpis: kpis([4, 4, 4, 3], [4, 4, 4, 4]), overall, band: band.label, bonusMultiplier: band.bonusMultiplier, employeeComment: 'Thanks — keen to train as a supervisor.', signedAt, acknowledgedAt: signedAt, createdAt: signedAt });
}
await Appraisal.create({ company: company._id, employee: demo.user._id, reviewer: staff.hr._id, cycle: 'H2 FY26', status: 'self_assessment', kpis: kpis() });
await Appraisal.create({ company: company._id, employee: byId['SMP-001'].user._id, reviewer: staff.hr._id, cycle: 'H2 FY26', status: 'review', kpis: kpis([4, 5, 4, 4], [4, 5, 3, 4]), employeeComment: 'Ran closing shifts and trained two new baristas.', selfSubmittedAt: now });

// --- Notifications ---
const ago = (h) => addHours(now, -h);
await Notification.insertMany([
  { user: demo.user._id, title: 'New roster published', body: 'Your shifts for next week are ready to view.', link: '/portal/roster', createdAt: ago(2) },
  { user: demo.user._id, title: 'Shift swap approved', body: 'Ryan approved your swap with Henry.', link: '/portal/roster', createdAt: ago(24 * 9), readAt: ago(24 * 9) },
  { user: demo.user._id, title: 'Leave approved', body: 'Your annual leave for Christmas was approved.', link: '/portal/leave', createdAt: ago(30) },
  { user: demo.user._id, title: 'Payslip ready', body: 'Your payslip for the last fortnight is available.', link: '/portal/pay', createdAt: ago(50) },
  { user: demo.user._id, title: 'Announcement: Christmas trading hours', body: 'All outlets open 7am–3pm on 24 December. Check the roster for your shifts.', link: '/portal', createdAt: ago(5) },
  { user: demo.user._id, title: 'Self-assessment open', body: 'Your H2 FY26 review is ready for your self-assessment.', link: '/portal/me', createdAt: ago(72) },
  ...[staff.manager1, staff.manager2, owner].flatMap((u) => [
    { user: u._id, title: 'Swap request', body: 'Oliver Martin wants to swap a shift with Ava Clarke.', link: '/roster', createdAt: ago(3) },
    { user: u._id, title: 'Geofence alert', body: `${byId['SMP-016'].user.firstName} ${byId['SMP-016'].user.lastName} was blocked from clocking in 2.3 km from Fortitude Valley.`, link: '/timesheets', createdAt: ago(24 * 5) },
    { user: u._id, title: 'Timesheets to approve', body: 'Last week’s timesheets are waiting for review.', link: '/timesheets', createdAt: ago(8) },
  ]),
]);

console.log(`Demo ready for ${company.name} (${company.slug}), ${TZ}:
  ${emps.length} employees across ${OUTLETS.length} outlets · ${shiftDocs.length} shifts · ${entries.length} timesheets · ${alerts.length} geofence alerts
  pay runs paid + lodged: ${runs.join(', ')} · demo employee ${DEMO_EMPLOYEE} shift today ${demoToday.join('–')} at Brisbane CBD
  Staff password ${PASSWORD} · employee PIN ${PIN}`);
await mongoose.disconnect();

function addHours(d, h) {
  return new Date(d.getTime() + h * 3_600_000);
}
