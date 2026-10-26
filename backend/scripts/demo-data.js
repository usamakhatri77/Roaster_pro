import { Company } from '../src/modules/companies/company.model.js';
import { Outlet } from '../src/modules/outlets/outlet.model.js';
import { User } from '../src/modules/users/user.model.js';
import { Shift } from '../src/modules/rosters/shift.model.js';
import { ShiftRequest } from '../src/modules/rosters/shift-request.model.js';
import { RosterTemplate } from '../src/modules/rosters/template.model.js';
import { TimeEntry } from '../src/modules/timesheets/time-entry.model.js';
import { GeoAlert } from '../src/modules/geofence/geo-alert.model.js';
import { Notification } from '../src/modules/notifications/notification.model.js';
import { hashSecret } from '../src/lib/crypto.js';
import { classifyHours } from '../src/lib/hours.js';
import { addDays, localParts, mondayOf, toHHMM, toMinutes, weekdayOf, zonedInstant } from '../src/lib/time.js';
import { plannedHours } from '../src/modules/rosters/roster.service.js';

const TZ = 'Australia/Sydney';
const PASSWORD = 'RosterPro2026!';
const PIN = '246810';

/** The five outlets from the design, with real Sydney coordinates for their geofences. */
const OUTLETS = [
  { key: 'cbd', name: 'Sydney CBD', code: 'Syd CBD', address: '1 Martin Place, Sydney NSW 2000', lat: -33.8675, lng: 151.2090 },
  { key: 'bondi', name: 'Bondi Junction', code: 'Bondi', address: '500 Oxford St, Bondi Junction NSW 2022', lat: -33.8915, lng: 151.2505 },
  { key: 'parra', name: 'Parramatta', code: 'Parra', address: '159 Church St, Parramatta NSW 2150', lat: -33.8150, lng: 151.0011 },
  { key: 'chats', name: 'Chatswood', code: 'Chatswood', address: '1 Anderson St, Chatswood NSW 2067', lat: -33.7969, lng: 151.1810 },
  { key: 'newtown', name: 'Newtown', code: 'Newtown', address: '250 King St, Newtown NSW 2042', lat: -33.8981, lng: 151.1745 },
];

/** The team from the design. `age` sets a date of birth relative to today (Liam is under 18). */
const EMPLOYEES = [
  { key: 'e1', first: 'Aisha', last: 'Rahman', id: 'EMP-1042', position: 'Barista', skills: ['Front of House'], outlet: 'cbd', rate: 28.4, type: 'part_time', age: 26, prefs: { times: ['morning'] } },
  { key: 'e2', first: 'Tom', last: 'Whelan', id: 'EMP-1007', position: 'Shift Supervisor', skills: ['Barista', 'Front of House'], outlet: 'cbd', rate: 34.9, type: 'full_time', age: 34 },
  { key: 'e3', first: 'Priya', last: 'Naidu', id: 'EMP-1098', position: 'Barista', skills: [], outlet: 'bondi', rate: 27.5, type: 'casual', age: 22 },
  { key: 'e4', first: 'Jack', last: 'Moreau', id: 'EMP-1023', position: 'Cook', skills: ['Kitchen Hand'], outlet: 'parra', rate: 31.2, type: 'full_time', age: 41 },
  { key: 'e5', first: 'Ella', last: 'Nguyen', id: 'EMP-1110', position: 'Front of House', skills: ['Barista'], outlet: 'chats', rate: 26.9, type: 'part_time', age: 29, min: 15 },
  {
    key: 'e6', first: 'Liam', last: "O'Dea", id: 'EMP-1131', position: 'Kitchen Hand', skills: [], outlet: 'newtown', rate: 22.4, type: 'casual', age: 17,
    // After school on weekdays, any time on weekends.
    availability: [0, 1, 2, 3, 4].map((day) => ({ day, start: '15:00', end: '22:00' })).concat([5, 6].map((day) => ({ day, start: '06:00', end: '22:00' }))),
  },
  { key: 'e7', first: 'Sofia', last: 'Castellano', id: 'EMP-1076', position: 'Barista', skills: ['Front of House'], outlet: 'newtown', rate: 28.4, type: 'part_time', age: 31 },
  { key: 'e8', first: 'Noah', last: 'Brightwater', id: 'EMP-1145', position: 'Front of House', skills: ['Barista', 'Cook'], outlet: 'bondi', rate: 26.9, type: 'casual', age: 24, prefs: { outlets: ['bondi', 'parra'] } },
];

const T = { open: ['06:00', '14:00'], mid: ['10:00', '18:00'], close: ['14:00', '22:00'] };

/** [employee, day (0 = Mon), template, outlet] — the weekly pattern from the design. */
const PATTERN = [
  ['e1', 0, 'open', 'cbd'], ['e1', 1, 'open', 'cbd'], ['e1', 3, 'mid', 'cbd'], ['e1', 4, 'open', 'cbd'], ['e1', 5, 'mid', 'cbd'],
  ['e2', 0, 'mid', 'cbd'], ['e2', 1, 'close', 'cbd'], ['e2', 2, 'mid', 'cbd'], ['e2', 4, 'close', 'cbd'], ['e2', 5, 'close', 'cbd'],
  ['e3', 2, 'open', 'bondi'], ['e3', 3, 'open', 'bondi'], ['e3', 6, 'mid', 'bondi'],
  ['e4', 0, 'close', 'parra'], ['e4', 1, 'mid', 'parra'], ['e4', 2, 'close', 'parra'], ['e4', 3, 'close', 'parra'], ['e4', 4, 'mid', 'parra'],
  ['e5', 1, 'open', 'chats'], ['e5', 2, 'open', 'chats'], ['e5', 5, 'open', 'chats'], ['e5', 6, 'open', 'chats'],
  ['e6', 4, 'mid', 'newtown'],
  ['e7', 0, 'mid', 'newtown'], ['e7', 4, 'open', 'newtown'], ['e7', 5, 'close', 'newtown'], ['e7', 6, 'close', 'newtown'],
  ['e8', 1, 'mid', 'bondi'], ['e8', 3, 'mid', 'bondi'], ['e8', 6, 'mid', 'bondi'],
];

/** [day, template, outlet, position] — unassigned shifts for the marketplace. */
const OPEN = [
  [5, 'open', 'parra', 'Barista'],
  [6, 'close', 'chats', 'Front of House'],
  [4, 'close', 'bondi', 'Cook'],
];

const dobForAge = (age, today) => new Date(`${Number(today.slice(0, 4)) - age}-${today.slice(5)}T00:00:00Z`);

/**
 * Upserts the demo workplace from the design and rebuilds its workforce data around the current
 * week, so the roster, timesheets and portal always have something to show. Re-running resets the
 * demo company's shifts, timesheets, requests and alerts. Needs an open mongoose connection.
 */
export async function seedDemo() {
  const now = new Date();
  const today = localParts(now, TZ).date;
  const thisMonday = mondayOf(today);

  const company = await Company.findOneAndUpdate({ slug: 'harbourco' }, { name: 'Harbour & Co.', meta: '5 outlets · Sydney', timeZone: TZ }, { upsert: true, returnDocument: 'after' });

  const outletIds = {};
  for (const o of OUTLETS) {
    const doc = await Outlet.findOneAndUpdate(
      { company: company._id, name: o.name },
      { code: o.code, address: o.address, state: 'NSW', isActive: true, geofence: { enabled: true, lat: o.lat, lng: o.lng, radiusM: 150 } },
      { upsert: true, returnDocument: 'after' },
    );
    outletIds[o.key] = doc._id;
  }

  const passwordHash = await hashSecret(PASSWORD);
  const pinHash = await hashSecret(PIN);
  const reset = { isActive: true, lockUntil: null, failedLoginAttempts: 0 };
  const staff = [
    { email: 'manager@harbourandco.com.au', firstName: 'Priya', lastName: 'Nair', role: 'manager' },
    { email: 'payroll@harbourandco.com.au', firstName: 'Daniel', lastName: 'Okafor', role: 'payroll' },
  ];
  for (const s of staff) {
    await User.findOneAndUpdate({ email: s.email }, { ...s, company: company._id, emailVerifiedAt: new Date(), passwordHash, ...reset }, { upsert: true });
  }

  const emp = {};
  for (const e of EMPLOYEES) {
    const doc = await User.findOneAndUpdate(
      { company: company._id, employeeId: e.id },
      {
        firstName: e.first,
        lastName: e.last,
        role: 'employee',
        pinHash,
        ...reset,
        outlet: outletIds[e.outlet],
        position: e.position,
        skills: e.skills,
        employmentType: e.type,
        baseRate: e.rate,
        dateOfBirth: dobForAge(e.age, today),
        minWeeklyHours: e.min ?? null,
        maxWeeklyHours: null,
        availability: e.availability ?? [],
        preferences: { outlets: (e.prefs?.outlets ?? []).map((k) => outletIds[k]), times: e.prefs?.times ?? [], notes: '' },
      },
      { upsert: true, returnDocument: 'after' },
    );
    emp[e.key] = doc;
  }

  // Start the workforce data from scratch.
  const scope = { company: company._id };
  await Promise.all([Shift, ShiftRequest, RosterTemplate, TimeEntry, GeoAlert].map((M) => M.deleteMany(scope)));
  await Notification.deleteMany({ user: { $in: Object.values(emp).map((e) => e._id) } });

  // Aisha always has a shift running now, so clocking in works whenever the demo is opened.
  const nowMinute = localParts(now, TZ).minutes;
  const demoStart = Math.max(0, Math.floor(nowMinute / 30) * 30 - 60);
  const aishaToday = { start: toHHMM(demoStart), end: toHHMM(Math.min(demoStart + 480, 1439)) };

  const shiftDocs = [];
  const place = (monday, [key, day, tpl, outlet, position], { publish }) => {
    const date = addDays(monday, day);
    const isAishaToday = key === 'e1' && date === today;
    const [start, end] = isAishaToday ? [aishaToday.start, aishaToday.end] : T[tpl];
    const doc = new Shift({ company: company._id, employee: key ? emp[key]._id : null, outlet: outletIds[outlet], date, start, end, position: position ?? emp[key]?.position ?? '' });
    if (publish) doc.publish(now);
    shiftDocs.push(doc);
  };

  const lastMonday = addDays(thisMonday, -7);
  const nextMonday = addDays(thisMonday, 7);
  // This week's pattern with Aisha's shift moved onto today (keeping her at five shifts).
  const todayIndex = weekdayOf(today);
  const thisWeek = PATTERN.filter(([key, day]) => !(key === 'e1' && day === todayIndex));
  if (thisWeek.length === PATTERN.length) thisWeek.splice(thisWeek.findIndex(([key]) => key === 'e1'), 1);
  thisWeek.push(['e1', todayIndex, 'mid', 'cbd']);

  for (const row of PATTERN) place(lastMonday, row, { publish: true });
  for (const row of thisWeek) place(thisMonday, row, { publish: true });
  for (const [day, tpl, outlet, position] of OPEN) place(thisMonday, [null, day, tpl, outlet, position], { publish: true });
  // Draft changes this week that break the rules, like the design: a double-booking and a minor finishing late.
  place(thisMonday, ['e3', 2, 'mid', 'cbd'], { publish: false });
  place(thisMonday, ['e6', 3, 'close', 'newtown'], { publish: false });
  // Next week: published, with open shifts for the marketplace.
  for (const row of PATTERN) place(nextMonday, row, { publish: true });
  for (const [day, tpl, outlet, position] of OPEN) place(nextMonday, [null, day, tpl, outlet, position], { publish: true });
  await Shift.insertMany(shiftDocs);

  // Timesheets for every published, assigned shift that has already finished.
  const variations = { e2: [0, 105], e3: [2, 0], e5: [1, -90] }; // [late start min, extra minutes at the end]
  const entries = [];
  const alerts = [];
  for (const s of shiftDocs.filter((x) => x.live?.employee)) {
    const planned = plannedHours(s.live);
    const startAt = zonedInstant(s.date, toMinutes(s.start), TZ);
    const key = Object.keys(emp).find((k) => String(emp[k]._id) === String(s.employee));
    const [late, extra] = variations[key] ?? [Math.round(Math.random() * 4) - 2, Math.round(Math.random() * 6) - 3];
    const inAt = new Date(startAt.getTime() + late * 60_000);
    const outAt = new Date(startAt.getTime() + (planned.minutes + extra) * 60_000);
    if (outAt > now) continue;

    const outlet = OUTLETS.find((o) => String(outletIds[o.key]) === String(s.outlet));
    const outside = key === 'e3' && s.date >= thisMonday;
    const at = (t, dist) => ({ at: t, lat: outlet.lat + dist / 111_000, lng: outlet.lng, accuracyM: 12, distanceM: dist, ip: '203.0.113.10', method: 'gps', insideFence: dist <= 150 });
    const inLocal = localParts(inAt, TZ);
    const breakStart = new Date(inAt.getTime() + 4 * 3_600_000);
    const breaks = planned.breakMinutes ? [{ start: breakStart, end: new Date(breakStart.getTime() + planned.breakMinutes * 60_000) }] : [];
    const calc = classifyHours({
      date: inLocal.date,
      startMinute: inLocal.minutes,
      minutes: (outAt - inAt) / 60_000,
      breaks: breaks.map((b) => [(b.start - inAt) / 60_000, (b.end - inAt) / 60_000]),
    });
    entries.push({
      company: company._id,
      employee: s.employee,
      outlet: s.outlet,
      shift: s._id,
      date: s.date,
      clockIn: at(inAt, 20),
      clockOut: at(outAt, outside ? 1400 : 30),
      breaks,
      status: s.date < thisMonday ? 'approved' : 'submitted',
      flags: [...(late > 5 ? ['late_start'] : []), ...(outside ? ['outside_fence_out'] : [])],
      hours: calc.hours,
      paidHours: calc.paidHours,
      breakMinutes: calc.breakMinutes,
      weightedHours: calc.weightedHours,
      rosteredHours: planned.paidHours,
      startVarianceMinutes: late,
    });
    if (outside) {
      alerts.push({ company: company._id, employee: s.employee, outlet: s.outlet, kind: 'clock_out_outside', date: s.date, distanceM: 1400, accuracyM: 12, reason: `You're 1.4 km from ${outlet.name}.` });
    }
  }
  await TimeEntry.insertMany(entries);
  await GeoAlert.insertMany(alerts);

  // A pending swap and claim for the manager to decide, when there's a future shift to use.
  const future = shiftDocs.filter((s) => s.live && s.date > today);
  const swapShift = future.find((s) => String(s.employee) === String(emp.e7._id));
  if (swapShift) {
    await ShiftRequest.create({ company: company._id, type: 'swap', shift: swapShift._id, requester: emp.e7._id, target: emp.e1._id, note: 'Uni exam that morning — Aisha is keen.' });
  }
  const openShift = future.find((s) => !s.employee && s.position === 'Front of House');
  if (openShift) await ShiftRequest.create({ company: company._id, type: 'claim', shift: openShift._id, requester: emp.e8._id, note: 'Happy to pick this up.' });

  await Notification.create({ user: emp.e1._id, title: 'New roster published', body: 'Your shifts for this week are ready to view.', link: '/portal/roster' });
}

export const DEMO_SUMMARY = `Demo accounts:
  Manager   manager@harbourandco.com.au / ${PASSWORD}  (MFA code is emailed — see the API log or Mailpit)
  Payroll   payroll@harbourandco.com.au / ${PASSWORD}
  Employee  company harbourco · EMP-1042 (Aisha, has a shift running now) · PIN ${PIN}
            every EMP-10xx / EMP-11xx employee uses the same PIN`;
