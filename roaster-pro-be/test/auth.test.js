import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { buildApp } from '../src/app.js';
import { Company } from '../src/modules/companies/company.model.js';
import { User } from '../src/modules/users/user.model.js';
import { hashSecret } from '../src/lib/crypto.js';

/** Captures every email instead of sending it. */
const outbox = [];
const mailTransport = {
  name: 'test',
  version: '1',
  send(mail, cb) {
    outbox.push(mail.data);
    cb(null, { messageId: String(outbox.length) });
  },
};
const lastMail = () => outbox.at(-1);
const tokenFrom = (mail) => new URL(mail.text.match(/https?:\/\/\S+/)[0]).searchParams.get('token');
const codeFrom = (mail) => mail.subject.match(/^(\d{6})/)[1];

let mongo;
let app;

const post = (url, payload, cookies) => app.inject({ method: 'POST', url: `/api/auth${url}`, payload, cookies });
const sessionOf = (res) => res.cookies.find((c) => c.name === 'rp_session')?.value;

const signup = {
  firstName: 'Aisha',
  lastName: 'Rahman',
  email: 'Aisha.Rahman@Example.com',
  password: 'Harbour#2026ok',
  address: '12 Harbour St, Sydney NSW 2000',
  phone: '0412 345 678',
  tfn: '123 456 782',
  agree: true,
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  app = await buildApp({
    logger: false,
    mailTransport,
    env: {
      MONGODB_URI: mongo.getUri(),
      JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
      ENCRYPTION_KEY: 'a'.repeat(64),
      RATE_LIMIT_ENABLED: 'false',
    },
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
});

describe('sign up and email confirmation', () => {
  test('registers, blocks sign-in until confirmed, then signs in with MFA', async () => {
    const reg = await post('/register', signup);
    assert.equal(reg.statusCode, 201);
    assert.equal(reg.json().email, 'aisha.rahman@example.com');

    const stored = await User.findOne({ email: 'aisha.rahman@example.com' }).select('+tfnEncrypted +passwordHash');
    assert.notEqual(stored.tfnEncrypted, '123456782', 'TFN must be encrypted');
    assert.notEqual(stored.passwordHash, signup.password);

    const early = await post('/login', { email: signup.email, password: signup.password });
    assert.equal(early.statusCode, 403);
    assert.equal(early.json().code, 'EMAIL_NOT_VERIFIED');

    const verify = await post('/email/verify', { token: tokenFrom(lastMail()) });
    assert.equal(verify.statusCode, 200);

    // Sign-up role is a manager, so MFA is required.
    const login = await post('/login', { email: signup.email, password: signup.password, remember: true });
    assert.equal(login.statusCode, 200);
    const { challengeId, maskedEmail, mfaRequired } = login.json();
    assert.equal(mfaRequired, true);
    assert.equal(maskedEmail, 'ai•••••@example.com');
    assert.equal(sessionOf(login), undefined, 'no session before MFA');

    const bad = await post('/mfa/verify', { challengeId, code: '000000' === codeFrom(lastMail()) ? '111111' : '000000' });
    assert.equal(bad.statusCode, 400);
    assert.equal(bad.json().code, 'MFA_INVALID');
    assert.match(bad.json().fields.code, /4 attempts left/);

    const mfa = await post('/mfa/verify', { challengeId, code: codeFrom(lastMail()) });
    assert.equal(mfa.statusCode, 200);
    const cookie = mfa.cookies.find((c) => c.name === 'rp_session');
    assert.ok(cookie.httpOnly);
    assert.ok(cookie.maxAge > 0, 'remember me sets a persistent cookie');

    const me = await app.inject({ method: 'GET', url: '/api/auth/me', cookies: { rp_session: cookie.value } });
    assert.equal(me.statusCode, 200);
    assert.equal(me.json().user.firstName, 'Aisha');
    assert.equal(me.json().user.passwordHash, undefined);
  });

  test('rejects duplicates, weak passwords and invalid TFNs with field errors', async () => {
    const weak = await post('/register', { ...signup, password: 'short', tfn: '123456789' });
    assert.equal(weak.statusCode, 400);
    assert.ok(weak.json().fields.password);
    assert.ok(weak.json().fields.tfn);

    await post('/register', signup);
    const dup = await post('/register', signup);
    assert.equal(dup.statusCode, 409);
    assert.ok(dup.json().fields.email);
  });

  test('schema validation returns a fields map', async () => {
    const res = await post('/register', { email: 'nope' });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().code, 'VALIDATION_ERROR');
    assert.equal(res.json().fields.firstName, 'This field is required.');
  });
});

describe('password recovery', () => {
  test('reset link changes the password and ends old sessions', async () => {
    await User.create({
      firstName: 'Sam',
      lastName: 'Lee',
      email: 'sam@example.com',
      role: 'employee',
      emailVerifiedAt: new Date(),
      passwordHash: await hashSecret('Original#Pass1'),
    });
    const login = await post('/login', { email: 'sam@example.com', password: 'Original#Pass1' });
    assert.equal(login.statusCode, 200, 'employee role skips MFA');
    const oldSession = sessionOf(login);

    const unknown = await post('/password/forgot', { email: 'nobody@example.com' });
    assert.equal(unknown.statusCode, 200, 'does not reveal unknown emails');
    assert.equal(outbox.length, 0);

    await post('/password/forgot', { email: 'sam@example.com' });
    const token = tokenFrom(lastMail());
    const reset = await post('/password/reset', { token, password: 'Brand#NewPass22' });
    assert.equal(reset.statusCode, 200);
    assert.match(lastMail().subject, /password was changed/);

    const reuse = await post('/password/reset', { token, password: 'Brand#NewPass22' });
    assert.equal(reuse.json().code, 'TOKEN_INVALID', 'links are single use');

    const me = await app.inject({ method: 'GET', url: '/api/auth/me', cookies: { rp_session: oldSession } });
    assert.equal(me.statusCode, 401);

    const relogin = await post('/login', { email: 'sam@example.com', password: 'Brand#NewPass22' });
    assert.equal(relogin.statusCode, 200);
  });
});

describe('employee sign in', () => {
  test('company lookup, PIN sign-in and lockout', async () => {
    const company = await Company.create({ name: 'Harbour & Co.', slug: 'harbourco', meta: '5 outlets · Sydney' });
    await User.create({ firstName: 'Aisha', lastName: 'Rahman', company: company._id, employeeId: 'EMP-1042', pinHash: await hashSecret('246810') });

    const found = await app.inject({ method: 'GET', url: '/api/auth/companies/HarbourCo' });
    assert.equal(found.json().company.name, 'Harbour & Co.');
    const missing = await app.inject({ method: 'GET', url: '/api/auth/companies/nope' });
    assert.equal(missing.statusCode, 404);

    const ok = await post('/employee/login', { company: 'harbourco', employeeId: 'emp-1042', pin: '246810' });
    assert.equal(ok.statusCode, 200);
    assert.ok(sessionOf(ok));

    for (let i = 0; i < 4; i += 1) {
      const wrong = await post('/employee/login', { company: 'harbourco', employeeId: 'EMP-1042', pin: '000000' });
      assert.equal(wrong.statusCode, 401);
    }
    const locked = await post('/employee/login', { company: 'harbourco', employeeId: 'EMP-1042', pin: '000000' });
    assert.equal(locked.statusCode, 429);
    assert.equal(locked.json().code, 'ACCOUNT_LOCKED');
    const stillLocked = await post('/employee/login', { company: 'harbourco', employeeId: 'EMP-1042', pin: '246810' });
    assert.equal(stillLocked.json().code, 'ACCOUNT_LOCKED');
  });
});

test('logout clears the cookie and /me requires a session', async () => {
  const me = await app.inject({ method: 'GET', url: '/api/auth/me' });
  assert.equal(me.statusCode, 401);
  assert.equal(me.json().code, 'UNAUTHENTICATED');
  const out = await post('/logout');
  assert.equal(out.statusCode, 200);
  assert.equal(sessionOf(out), '');
});
