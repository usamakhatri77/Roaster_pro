import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { buildApp } from '../src/app.js';
import { classifyHours } from '../src/lib/hours.js';
import { distanceMetres, ipMatches } from '../src/lib/geo.js';
import { addDays, localParts, mondayOf, toHHMM, zonedInstant } from '../src/lib/time.js';
import { checkRoster } from '../src/modules/rosters/roster.rules.js';
import { autoSchedule } from '../src/modules/rosters/roster.autoschedule.js';
import { verifyLocation } from '../src/modules/geofence/geofence.service.js';
import { Company } from '../src/modules/companies/company.model.js';
import { Outlet } from '../src/modules/outlets/outlet.model.js';
import { User } from '../src/modules/users/user.model.js';
import { Shift } from '../src/modules/rosters/shift.model.js';
import { hashSecret } from '../src/lib/crypto.js';

// ---------------------------------------------------------------------------
// Pure engines
// ---------------------------------------------------------------------------

describe('award hours (lib/hours.js)', () => {
  test('8h weekday shift → 30 min automatic break, 7.5 ordinary hours', () => {
    const r = classifyHours({ date: '2026-09-14', startMinute: 6 * 60, minutes: 480 });
    assert.equal(r.paidHours, 7.5);
    assert.equal(r.breakMinutes, 30);
    assert.equal(r.hours.ordinary, 7.5);
  });

  test('recorded breaks count towards the required break', () => {
    const r = classifyHours({ date: '2026-09-14', startMinute: 360, minutes: 480, breaks: [[240, 270]] });
    assert.equal(r.breakMinutes, 30);
    assert.equal(r.paidHours, 7.5);
  });

  test('weekday evening, Saturday, Sunday and public holiday rates', () => {
    const evening = classifyHours({ date: '2026-09-14', startMinute: 17 * 60, minutes: 240 }).hours;
    assert.deepEqual([evening.ordinary, evening.evening], [2, 2]); // 17–19 ordinary, 19–21 evening
    assert.equal(classifyHours({ date: '2026-09-19', startMinute: 600, minutes: 240 }).hours.saturday, 4);
    assert.equal(classifyHours({ date: '2026-09-20', startMinute: 600, minutes: 240 }).hours.sunday, 4);
    const labourDay = classifyHours({ date: '2026-10-05', startMinute: 600, minutes: 240 });
    assert.equal(labourDay.hours.publicHoliday, 4);
    assert.equal(labourDay.weightedHours, 10); // 4h × 2.5
  });

  test('overtime after 7.6 paid hours: 2h at 1.5×, the rest at 2×', () => {
    const r = classifyHours({ date: '2026-09-14', startMinute: 360, minutes: 12 * 60 });
    assert.equal(r.paidHours, 11); // 12h − 60 min break
    assert.equal(r.hours.overtime1, 2);
    assert.equal(r.hours.overtime2, 1.4);
  });
});

describe('roster rules (roster.rules.js)', () => {
  const emp = (id, extra = {}) => [id, { id, name: id, position: 'Barista', skills: [], dob: '1995-01-01', availability: [], ...extra }];
  const shift = (id, employee, date, start, end, extra = {}) => ({ id, employee, outlet: 'o1', date, start, end, position: 'Barista', ...extra });
  const check = (shifts, employees) => checkRoster({ shifts, employees: new Map(employees), from: '2026-09-14', days: 7 });

  test('flags overlapping shifts across outlets but allows split shifts', () => {
    const overlap = check([shift('a', 'e1', '2026-09-16', '06:00', '14:00'), shift('b', 'e1', '2026-09-16', '10:00', '18:00', { outlet: 'o2' })], [emp('e1')]);
    assert.deepEqual(overlap.map((i) => i.code), ['OVERLAP']);
    const split = check([shift('a', 'e1', '2026-09-16', '07:00', '11:00'), shift('b', 'e1', '2026-09-16', '17:00', '21:00')], [emp('e1')]);
    assert.equal(split.filter((i) => i.severity === 'error').length, 0);
  });

  test('under-18s may not finish after 21:00', () => {
    const issues = check([shift('a', 'e1', '2026-09-17', '14:00', '22:00')], [emp('e1', { dob: '2010-01-01' })]);
    assert.equal(issues[0].code, 'MINOR_HOURS');
  });

  test('weekly cap blocks, minimum hours and availability warn', () => {
    const six = [14, 15, 16, 17, 18, 19].map((d) => shift(`s${d}`, 'e1', `2026-09-${d}`, '06:00', '14:00'));
    assert.ok(check(six, [emp('e1')]).some((i) => i.code === 'OVER_MAX_HOURS' && i.severity === 'error'));
    const under = check([six[0]], [emp('e1', { minWeeklyHours: 20 })]);
    assert.ok(under.some((i) => i.code === 'UNDER_MIN_HOURS' && i.severity === 'warning'));
    const unavailable = check([six[0]], [emp('e1', { availability: [{ day: 0, start: '12:00', end: '20:00' }] })]);
    assert.ok(unavailable.some((i) => i.code === 'UNAVAILABLE'));
  });

  test('auto-schedule respects skills and conflicts, prefers the home outlet', () => {
    const employees = [
      { id: 'cook', name: 'Cook', position: 'Cook', skills: [], dob: '1990-01-01', availability: [], outlet: 'o1' },
      { id: 'barista1', name: 'B1', position: 'Barista', skills: [], dob: '1990-01-01', availability: [], outlet: 'o2' },
      { id: 'barista2', name: 'B2', position: 'Barista', skills: [], dob: '1990-01-01', availability: [], outlet: 'o1' },
    ];
    const busy = shift('x', 'barista2', '2026-09-16', '06:00', '14:00');
    const open = [shift('o-a', null, '2026-09-16', '10:00', '18:00'), shift('o-b', null, '2026-09-17', '10:00', '18:00')];
    const { assignments } = autoSchedule({ openShifts: open, shifts: [busy], employees });
    assert.deepEqual(assignments, [
      { shiftId: 'o-a', employeeId: 'barista1' }, // barista2 is busy, the cook lacks the skill
      { shiftId: 'o-b', employeeId: 'barista2' }, // home outlet wins
    ]);
  });
});

describe('geofencing (geo.js, geofence.service.js)', () => {
  const outlet = { name: 'Sydney CBD', geofence: { enabled: true, lat: -33.8675, lng: 151.209, radiusM: 150 }, allowedIps: ['203.0.113.0/24'] };

  test('distance and IP matching', () => {
    assert.ok(Math.abs(distanceMetres({ lat: -33.8675, lng: 151.209 }, { lat: -33.88, lng: 151.209 }) - 1390) < 20);
    assert.ok(ipMatches('::ffff:203.0.113.44', ['203.0.113.0/24']));
    assert.ok(!ipMatches('198.51.100.1', ['203.0.113.0/24']));
  });

  test('GPS inside / outside, and IP fallback when GPS is missing or inaccurate', () => {
    assert.equal(verifyLocation({ outlet, position: { lat: -33.8676, lng: 151.2091, accuracy: 10 } }).ok, true);
    const far = verifyLocation({ outlet, position: { lat: -33.88, lng: 151.209, accuracy: 10 }, ip: '203.0.113.9' });
    assert.equal(far.ok, false, 'an accurate GPS fix outside the fence is not overridden by the IP');
    assert.equal(verifyLocation({ outlet, position: null, ip: '203.0.113.9' }).method, 'ip');
    assert.equal(verifyLocation({ outlet, position: { lat: -33.88, lng: 151.209, accuracy: 900 }, ip: '10.0.0.1' }).ok, false);
    assert.equal(verifyLocation({ outlet: { ...outlet, geofence: { enabled: false } }, position: null }).ok, true);
  });
});

// ---------------------------------------------------------------------------
// HTTP flows
// ---------------------------------------------------------------------------

const TZ = 'Australia/Sydney';
const AT_OUTLET = { lat: -33.8676, lng: 151.2091, accuracy: 10 };
const FAR_AWAY = { lat: -33.88, lng: 151.209, accuracy: 10 };

describe('HTTP flows', () => {
  let mongo;
  let app;
  const outbox = [];
  const mailTransport = { name: 'test', version: '1', send: (mail, cb) => (outbox.push(mail.data), cb(null, {})) };

  const call = (method, url, cookies, payload) => app.inject({ method, url, cookies, payload });
  const sessionOf = (res) => ({ rp_session: res.cookies.find((c) => c.name === 'rp_session').value });

  let ids;
  let manager;
  let aisha;
  let tom;

  before(async () => {
    mongo = await MongoMemoryServer.create();
    app = await buildApp({
      logger: false,
      mailTransport,
      env: { MONGODB_URI: mongo.getUri(), JWT_SECRET: 'test-secret-test-secret-test-secret-1234', ENCRYPTION_KEY: 'a'.repeat(64), RATE_LIMIT_ENABLED: 'false' },
    });
    await app.ready();
  });

  after(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    outbox.length = 0;
    await mongoose.connection.db.dropDatabase();
    await mongoose.syncIndexes();

    const company = await Company.create({ name: 'Harbour & Co.', slug: 'harbourco', timeZone: TZ });
    const outlet = await Outlet.create({ company: company._id, name: 'Sydney CBD', code: 'Syd CBD', geofence: { enabled: true, lat: -33.8675, lng: 151.209, radiusM: 150 } });
    const pinHash = await hashSecret('246810');
    await User.create({ firstName: 'Priya', lastName: 'Nair', email: 'manager@example.com', role: 'manager', company: company._id, emailVerifiedAt: new Date(), passwordHash: await hashSecret('RosterPro2026!') });
    const base = { role: 'employee', company: company._id, pinHash, outlet: outlet._id, position: 'Barista', baseRate: 30 };
    const a = await User.create({ ...base, firstName: 'Aisha', lastName: 'Rahman', employeeId: 'EMP-1' });
    const t = await User.create({ ...base, firstName: 'Tom', lastName: 'Whelan', employeeId: 'EMP-2' });
    ids = { company: company._id, outlet: String(outlet._id), aisha: String(a._id), tom: String(t._id) };

    const login = await call('POST', '/api/auth/login', undefined, { email: 'manager@example.com', password: 'RosterPro2026!' });
    const code = outbox.at(-1).subject.match(/^(\d{6})/)[1];
    manager = sessionOf(await call('POST', '/api/auth/mfa/verify', undefined, { challengeId: login.json().challengeId, code }));
    const emp = async (employeeId) => sessionOf(await call('POST', '/api/auth/employee/login', undefined, { company: 'harbourco', employeeId, pin: '246810' }));
    aisha = await emp('EMP-1');
    tom = await emp('EMP-2');
  });

  /** A shift for Aisha that is running right now (local time). */
  function runningShift() {
    const now = localParts(new Date(), TZ);
    const start = Math.max(0, now.minutes - 60);
    return { date: now.date, start: toHHMM(start), end: toHHMM(Math.min(start + 240, 1439)) };
  }

  describe('roster builder → publish → employee portal', () => {
    test('conflicts block publishing; fixing them publishes and notifies', async () => {
      const monday = mondayOf(localParts(new Date(), TZ).date);
      const day = addDays(monday, 9); // next week, Wednesday
      const mk = (payload) => call('POST', '/api/rosters/shifts', manager, { outlet: ids.outlet, ...payload });
      const a = await mk({ employee: ids.aisha, date: day, start: '06:00', end: '14:00' });
      assert.equal(a.statusCode, 201);
      const b = (await mk({ employee: ids.aisha, date: day, start: '10:00', end: '18:00' })).json().shift;

      const from = addDays(monday, 7);
      const roster = (await call('GET', `/api/rosters?from=${from}&days=7`, manager)).json();
      assert.equal(roster.issues[0].code, 'OVERLAP');
      assert.equal((await call('POST', '/api/rosters/publish', manager, { from })).json().code, 'ROSTER_HAS_CONFLICTS');

      // Staff see nothing before publishing.
      const range = `from=${from}&to=${addDays(from, 6)}`;
      assert.equal((await call('GET', `/api/me/roster?${range}`, aisha)).json().shifts.length, 0);

      await call('PATCH', `/api/rosters/shifts/${b.id}`, manager, { employee: ids.tom });
      const published = (await call('POST', '/api/rosters/publish', manager, { from })).json();
      assert.deepEqual(published, { published: 2, notified: 2 });
      assert.equal((await call('GET', `/api/me/roster?${range}`, aisha)).json().shifts.length, 1);

      // Edits after publishing stay invisible to staff until the next publish.
      await call('PATCH', `/api/rosters/shifts/${b.id}`, manager, { start: '11:00' });
      assert.equal((await call('GET', `/api/me/roster?${range}`, tom)).json().shifts[0].start, '10:00');
      const after = (await call('GET', `/api/rosters?from=${from}&days=7`, manager)).json();
      assert.equal(after.summary.status, 'draft');
      assert.equal((await call('GET', '/api/notifications', aisha)).json().unread, 1);
    });

    test('swap request needs manager approval and then moves the shift', async () => {
      const day = addDays(localParts(new Date(), TZ).date, 3);
      const shift = (await call('POST', '/api/rosters/shifts', manager, { outlet: ids.outlet, employee: ids.aisha, date: day, start: '09:00', end: '17:00' })).json().shift;
      await call('POST', '/api/rosters/publish', manager, { from: day });

      const req = await call('POST', '/api/me/requests', aisha, { type: 'swap', shift: shift.id, target: ids.tom });
      assert.equal(req.statusCode, 201);
      assert.equal((await call('POST', '/api/me/requests', tom, { type: 'release', shift: shift.id })).json().code, 'NOT_YOUR_SHIFT');

      const decided = await call('POST', `/api/rosters/requests/${req.json().request.id}/decide`, manager, { approve: true });
      assert.equal(decided.json().request.status, 'approved');
      const moved = await Shift.findById(shift.id);
      assert.equal(String(moved.employee), ids.tom);
      assert.equal(String(moved.live.employee), ids.tom);
    });

    test('a saved template applies to another week as drafts; month view works', async () => {
      const from = addDays(mondayOf(localParts(new Date(), TZ).date), 7);
      await call('POST', '/api/rosters/shifts', manager, { outlet: ids.outlet, employee: ids.aisha, date: addDays(from, 1), start: '06:00', end: '14:00' });
      const saved = await call('POST', '/api/rosters/templates', manager, { name: 'Standard week', from, days: 7 });
      assert.equal(saved.statusCode, 201);

      const target = addDays(from, 7);
      const applied = await call('POST', `/api/rosters/templates/${saved.json().template.id}/apply`, manager, { from: target });
      assert.deepEqual(applied.json(), { created: 1 });
      const month = (await call('GET', `/api/rosters?from=${from}&days=28`, manager)).json();
      assert.equal(month.shifts.filter((s) => s.date === addDays(target, 1)).length, 1);
    });
  });

  describe('employee MFA', () => {
    test('employees with MFA on get an emailed code after their PIN', async () => {
      await User.updateOne({ _id: ids.aisha }, { email: 'aisha@example.com', mfaEnabled: true });
      const login = await call('POST', '/api/auth/employee/login', undefined, { company: 'harbourco', employeeId: 'EMP-1', pin: '246810' });
      assert.equal(login.json().mfaRequired, true);
      assert.equal(login.cookies.length, 0, 'no session before the second factor');
      const code = outbox.at(-1).subject.match(/^(\d{6})/)[1];
      const verified = await call('POST', '/api/auth/mfa/verify', undefined, { challengeId: login.json().challengeId, code });
      assert.equal(verified.json().user.employeeId, 'EMP-1');
    });
  });

  describe('clocking with geofence → approval → processing', () => {
    test('blocks clock-in outside the fence, then records a full day', async () => {
      const s = runningShift();
      await Shift.create({ company: ids.company, employee: ids.aisha, outlet: ids.outlet, ...s, live: { employee: ids.aisha, outlet: ids.outlet, ...s, position: '', type: 'standard' } });

      const blocked = await call('POST', '/api/me/clock/in', aisha, { position: FAR_AWAY });
      assert.equal(blocked.statusCode, 403);
      assert.equal(blocked.json().code, 'OUTSIDE_GEOFENCE');
      const noLocation = await call('POST', '/api/me/clock/in', aisha, { position: null });
      assert.equal(noLocation.json().code, 'LOCATION_UNVERIFIED');

      const alerts = (await call('GET', `/api/timesheets/geofence-alerts?from=${s.date}&to=${s.date}`, manager)).json().alerts;
      assert.equal(alerts.length, 2);
      assert.equal(alerts[0].kind, 'clock_in_blocked');

      const clockIn = await call('POST', '/api/me/clock/in', aisha, { position: AT_OUTLET });
      assert.equal(clockIn.statusCode, 200);
      assert.equal((await call('POST', '/api/me/clock/in', aisha, { position: AT_OUTLET })).json().code, 'ALREADY_CLOCKED_IN');
      assert.equal((await call('POST', '/api/me/clock/break/start', aisha)).statusCode, 200);
      assert.equal((await call('GET', '/api/me/clock', aisha)).json().entry.onBreak, true);
      await call('POST', '/api/me/clock/break/end', aisha);

      const out = (await call('POST', '/api/me/clock/out', aisha, { position: FAR_AWAY })).json().entry;
      assert.equal(out.status, 'submitted');
      assert.ok(out.flags.includes('outside_fence_out'), 'clock-out outside is allowed but flagged');
      assert.equal(out.clean, false);

      // "Approve all clean" skips the flagged entry; approving it by id works.
      const range = { from: s.date, to: s.date };
      assert.equal((await call('POST', '/api/timesheets/approve', manager, { ...range, cleanOnly: true })).json().approved, 0);
      assert.equal((await call('POST', '/api/timesheets/approve', manager, { ids: [out.id] })).json().approved, 1);

      // Managers can't process for payroll.
      assert.equal((await call('POST', '/api/timesheets/process', manager, { ids: [out.id] })).statusCode, 403);
      const csv = await call('GET', `/api/timesheets/export.csv?from=${s.date}&to=${s.date}`, manager);
      assert.match(csv.body, /Aisha Rahman,EMP-1,Sydney CBD/);
    });

    test('employees cannot reach manager endpoints and vice versa', async () => {
      const monday = mondayOf(localParts(new Date(), TZ).date);
      assert.equal((await call('GET', `/api/rosters?from=${monday}`, aisha)).statusCode, 403);
      assert.equal((await call('GET', '/api/me/clock', manager)).statusCode, 403);
      assert.equal((await call('GET', '/api/outlets', aisha)).statusCode, 200);
    });

    test('zonedInstant round-trips local times', () => {
      const at = zonedInstant('2026-10-05', 9 * 60 + 30, TZ);
      assert.deepEqual(localParts(at, TZ), { date: '2026-10-05', minutes: 570 });
    });
  });
});
