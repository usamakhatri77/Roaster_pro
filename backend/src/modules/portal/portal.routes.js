import { ACCESS } from '../../config/access.policy.js';
import { AppError } from '../../lib/errors.js';
import { body, hhmm, idParams, isoDate, objectId, optionalStr, query, str } from '../../lib/schema.js';
import { normalizeAuPhone } from '../../lib/validators.js';
import { findEmployee, listEmployeeDocs } from '../employees/employee.service.js';
import { createRosterService } from '../rosters/roster.service.js';
import { createRequestSchema } from '../rosters/roster.schemas.js';
import { createTimesheetService } from '../timesheets/timesheet.service.js';
import { SHIFT_TIMES, User } from '../users/user.model.js';
import { createAppraisalService } from '../appraisals/appraisal.service.js';
import { scoresSchema } from '../appraisals/appraisal.routes.js';
import { payDetailsBody } from '../employees/employee.routes.js';
import { createTeamService } from '../employees/team.service.js';
import { createBankAccountService } from '../bank-accounts/bank-account.service.js';
import { LEAVE_TYPES } from '../leave/leave-request.model.js';
import { createLeaveService } from '../leave/leave.service.js';
import { createPayrollService } from '../payroll/payroll.service.js';

const range = query({ from: isoDate, to: isoDate }, ['from', 'to']);
const position = {
  anyOf: [
    {
      type: 'object',
      additionalProperties: false,
      properties: { lat: { type: 'number', minimum: -90, maximum: 90 }, lng: { type: 'number', minimum: -180, maximum: 180 }, accuracy: { type: 'number', minimum: 0 } },
      required: ['lat', 'lng'],
    },
    { type: 'null' },
  ],
};
const clockLimit = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };

const availabilitySchema = body({
  availability: {
    type: 'array',
    maxItems: 21,
    items: { type: 'object', additionalProperties: false, properties: { day: { type: 'integer', minimum: 0, maximum: 6 }, start: hhmm, end: hhmm }, required: ['day', 'start', 'end'] },
  },
  preferences: {
    type: 'object',
    additionalProperties: false,
    properties: {
      outlets: { type: 'array', items: objectId, maxItems: 20 },
      times: { type: 'array', items: { type: 'string', enum: SHIFT_TIMES }, uniqueItems: true },
      notes: optionalStr(500),
    },
  },
});

const profileSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    minProperties: 1,
    properties: {
      phone: optionalStr(30),
      address: optionalStr(300),
      emergencyContact: {
        type: 'object',
        additionalProperties: false,
        properties: { name: optionalStr(80), phone: optionalStr(30), relationship: optionalStr(40) },
      },
    },
  },
};

const presentProfile = (u) => ({
  firstName: u.firstName,
  lastName: u.lastName,
  employeeId: u.employeeId,
  position: u.position ?? '',
  outlet: u.outlet ? String(u.outlet) : null,
  employmentType: u.employmentType ?? null,
  phone: u.phone ?? '',
  address: u.address ?? '',
  emergencyContact: { name: u.emergencyContact?.name ?? '', phone: u.emergencyContact?.phone ?? '', relationship: u.emergencyContact?.relationship ?? '' },
  availability: u.availability ?? [],
  preferences: { outlets: (u.preferences?.outlets ?? []).map(String), times: u.preferences?.times ?? [], notes: u.preferences?.notes ?? '' },
});

const leaveSchema = body({ type: { type: 'string', enum: LEAVE_TYPES }, from: isoDate, to: isoDate, note: optionalStr(300) }, ['type', 'from', 'to']);

/**
 * Mounted at /api/me. The employee self-service portal: roster, requests, clocking, timesheets,
 * leave, payslips, pay details, reviews and profile.
 */
export default async function portalRoutes(app) {
  const roster = createRosterService();
  const timesheets = createTimesheetService();
  const leave = createLeaveService();
  const payroll = createPayrollService(app);
  const team = createTeamService(app);
  const appraisals = createAppraisalService();
  const bank = createBankAccountService(app);
  const me = app.access(ACCESS.selfService);

  // --- Roster ---
  app.get('/roster', { ...me, schema: range }, async (req) => ({ shifts: await roster.myShifts(req.user, req.query) }));
  app.get('/open-shifts', me, async (req) => ({ shifts: await roster.openShifts(req.user) }));
  app.get('/colleagues', me, async (req) => ({
    colleagues: (await listEmployeeDocs(req.user.company._id))
      .filter((e) => String(e._id) !== String(req.user._id))
      .map((e) => ({ id: String(e._id), name: `${e.firstName} ${e.lastName}`, position: e.position ?? '' })),
  }));

  // --- Shift requests ---
  app.get('/requests', me, async (req) => ({ requests: await roster.listRequests(req.user, { status: 'all', requester: req.user._id }) }));
  app.post('/requests', { ...me, schema: createRequestSchema }, async (req, reply) => {
    reply.code(201);
    return { request: await roster.createRequest(req.user, req.body) };
  });
  app.delete('/requests/:id', { ...me, schema: idParams }, async (req) => {
    await roster.cancelRequest(req.user, req.params.id);
    return { ok: true };
  });

  // --- Clock in / out ---
  app.get('/clock', me, async (req) => timesheets.clockStatus(req.user));
  app.post('/clock/in', { ...me, ...clockLimit, schema: body({ position }, []) }, async (req) => timesheets.clockIn(req.user, { position: req.body?.position, ip: req.ip }));
  app.post('/clock/out', { ...me, ...clockLimit, schema: body({ position, note: optionalStr(300) }, []) }, async (req) =>
    timesheets.clockOut(req.user, { position: req.body?.position, note: req.body?.note, ip: req.ip }),
  );
  app.post('/clock/break/start', { ...me, ...clockLimit }, async (req) => timesheets.startBreak(req.user));
  app.post('/clock/break/end', { ...me, ...clockLimit }, async (req) => timesheets.endBreak(req.user));
  app.get('/timesheets', { ...me, schema: range }, async (req) => timesheets.myEntries(req.user, req.query));

  // --- Availability, preferences and personal details ---
  app.get('/profile', me, async (req) => ({ profile: presentProfile(req.user) }));

  app.put('/availability', { ...me, schema: availabilitySchema }, async (req) => {
    const user = await findEmployee(req.user.company._id, req.user._id);
    const bad = req.body.availability.findIndex((w) => w.start === w.end);
    if (bad >= 0) throw AppError.badRequest('VALIDATION_ERROR', 'Start and end must differ.', { [`availability.${bad}`]: 'Start and end must differ.' });
    user.availability = req.body.availability;
    user.preferences = req.body.preferences;
    await user.save();
    return { profile: presentProfile(user) };
  });

  app.patch('/profile', { ...me, schema: profileSchema }, async (req) => {
    const user = await findEmployee(req.user.company._id, req.user._id);
    const { phone, address, emergencyContact } = req.body;
    const fields = {};
    if (phone !== undefined && phone !== '' && !normalizeAuPhone(phone)) fields.phone = 'Enter a 10-digit Australian number.';
    if (emergencyContact?.phone && !normalizeAuPhone(emergencyContact.phone)) fields['emergencyContact.phone'] = 'Enter a 10-digit Australian number.';
    if (Object.keys(fields).length) throw AppError.badRequest('VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
    if (phone !== undefined) user.phone = phone ? normalizeAuPhone(phone) : '';
    if (address !== undefined) user.address = address;
    if (emergencyContact) user.emergencyContact = { ...emergencyContact, phone: emergencyContact.phone ? normalizeAuPhone(emergencyContact.phone) : '' };
    await user.save();
    return { profile: presentProfile(user) };
  });

  // --- Leave ---
  app.get('/leave', me, async (req) => leave.mine(req.user));
  app.post('/leave', { ...me, schema: leaveSchema }, async (req, reply) => {
    reply.code(201);
    return { request: await leave.request(req.user, req.body) };
  });
  app.delete('/leave/:id', { ...me, schema: idParams }, async (req) => {
    await leave.cancel(req.user, req.params.id);
    return { ok: true };
  });

  // --- Payslips ---
  app.get('/payslips', me, async (req) => ({ payslips: await payroll.myPayslips(req.user) }));
  app.get('/payslips/:id', { ...me, schema: idParams }, async (req) => ({ payslip: await payroll.myPayslip(req.user, req.params.id) }));
  app.get('/payslips/:id/pdf', { ...me, schema: idParams }, async (req, reply) => {
    const { fileName, buffer } = await payroll.payslipPdf(req.user, req.params.id, { employee: req.user._id });
    return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `attachment; filename="${fileName}"`).send(buffer);
  });

  // --- Bank, super and tax (masked when read; full numbers never leave the API) ---
  app.get('/pay-details', me, async (req) => ({ payDetails: await team.ownPayDetails(req.user._id) }));
  app.put('/pay-details', { ...me, schema: { body: payDetailsBody } }, async (req) => {
    const user = await User.findById(req.user._id);
    team.applyPayDetails(user, req.body);
    await user.save();
    return { payDetails: await team.ownPayDetails(req.user._id) };
  });

  // --- Performance reviews ---
  app.get('/appraisals', me, async (req) => ({ appraisals: await appraisals.mine(req.user) }));
  app.post('/appraisals/:id/self', { ...me, schema: { ...idParams, ...body({ scores: scoresSchema, comment: optionalStr(1000) }, ['scores']) } }, async (req) => ({
    appraisal: await appraisals.selfAssess(req.user, req.params.id, req.body),
  }));
  app.post('/appraisals/:id/acknowledge', { ...me, schema: idParams }, async (req) => ({ appraisal: await appraisals.acknowledge(req.user, req.params.id) }));

  // --- Bank accounts (split payments) ---
  app.get('/bank-accounts', me, async (req) => ({ accounts: await bank.listAccounts(req.user, req.user._id) }));
  app.post('/bank-accounts/request', {
    ...me,
    schema: body({
      type: { type: 'string', enum: ['add', 'update', 'remove'] },
      proposed: {
        type: 'object',
        additionalProperties: false,
        properties: { accountName: str(32), bsb: str(7), accountNumber: str(12), splitType: { type: 'string', enum: ['percentage', 'fixed', 'remainder'] }, splitValue: { type: 'number', minimum: 0, maximum: 100000 } },
      },
      existingAccountIndex: { type: 'integer', minimum: 0, maximum: 10 },
    }, ['type']),
  }, async (req, reply) => {
    reply.code(201);
    return { request: await bank.requestChange(req.user, req.user._id, req.body) };
  });
}
