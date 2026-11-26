import { ACCESS } from '../../config/access.policy.js';
import { body, idParams, isoDate, objectId, optionalStr, query, str } from '../../lib/schema.js';
import { EMPLOYMENT_TYPES } from '../users/user.model.js';
import { createEmployeeService } from './employee.service.js';
import { createTeamService } from './team.service.js';

const hours = { anyOf: [{ type: 'number', minimum: 0, maximum: 80 }, { type: 'null' }] };
const rate = { type: 'number', minimum: 0, maximum: 500 };
const nullableDate = { anyOf: [isoDate, { type: 'string', maxLength: 0 }] };
const email = { anyOf: [{ type: 'string', format: 'email', maxLength: 254, transform: ['trim', 'toLowerCase'] }, { type: 'string', maxLength: 0 }] };

const updateSchema = {
  ...idParams,
  body: {
    type: 'object',
    additionalProperties: false,
    minProperties: 1,
    properties: {
      outlet: objectId,
      position: str(60),
      skills: { type: 'array', items: str(60), maxItems: 20 },
      employmentType: { type: 'string', enum: EMPLOYMENT_TYPES },
      baseRate: rate,
      minWeeklyHours: hours,
      maxWeeklyHours: hours,
    },
  },
};

/** Personal details HR keeps (used by create and update). */
const personal = {
  firstName: str(80),
  lastName: str(80),
  email,
  phone: optionalStr(30),
  address: optionalStr(300),
  dateOfBirth: nullableDate,
  startDate: isoDate,
  outlet: objectId,
  position: str(60),
  employmentType: { type: 'string', enum: EMPLOYMENT_TYPES },
  baseRate: rate,
  emergencyContact: {
    type: 'object',
    additionalProperties: false,
    properties: { name: optionalStr(80), phone: optionalStr(30), relationship: optionalStr(40) },
  },
  workRights: {
    type: 'object',
    additionalProperties: false,
    properties: { status: { type: 'string', enum: ['pending', 'verified'] }, note: optionalStr(200) },
    required: ['status'],
  },
};

/** Adding someone to the team (also used by onboarding a new hire). */
export const newEmployeeSchema = body(personal, ['firstName', 'lastName', 'outlet', 'position', 'employmentType', 'baseRate']);
const detailsSchema = { ...idParams, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: personal } };

/** Bank, super and tax — shared with the portal (/api/me/pay-details). */
export const payDetailsBody = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    bankAccount: {
      type: 'object',
      additionalProperties: false,
      properties: { accountName: str(32), bsb: str(7), accountNumber: str(12) },
      required: ['accountName', 'bsb', 'accountNumber'],
    },
    superFund: {
      type: 'object',
      additionalProperties: false,
      properties: { name: str(80), usi: optionalStr(20), memberNumber: optionalStr(30) },
      required: ['name'],
    },
    tfn: str(11),
    taxFreeThreshold: { type: 'boolean' },
    hasHecsHelp: { type: 'boolean' },
  },
};

/** Mounted at /api/employees. */
export default async function employeeRoutes(app) {
  const employees = createEmployeeService();
  const team = createTeamService(app);
  const manage = app.access(ACCESS.manageTeam);

  // Rostering view (used by the roster builder) and rostering settings.
  app.get('/', app.access(ACCESS.viewWorkforce), async (req) => ({ employees: await employees.list(req.user) }));
  app.patch('/:id', { ...app.access(ACCESS.editEmployees), schema: updateSchema }, async (req) => ({
    employee: await employees.update(req.user, req.params.id, req.body),
  }));

  // Team directory and HR profile.
  app.get('/team', { ...app.access(ACCESS.viewTeam), schema: query({ inactive: { type: 'boolean', default: false } }) }, async (req) => ({
    employees: await team.list(req.user, { includeInactive: req.query.inactive }),
  }));
  app.get('/:id/profile', { ...app.access(ACCESS.viewTeam), schema: idParams }, async (req) => ({ employee: await team.profile(req.user, req.params.id) }));

  app.post('/', { ...manage, schema: newEmployeeSchema }, async (req, reply) => {
    reply.code(201);
    return team.create(req.user, req.body);
  });
  app.patch('/:id/details', { ...manage, schema: detailsSchema }, async (req) => ({ employee: await team.updateDetails(req.user, req.params.id, req.body) }));
  app.put('/:id/pay-details', { ...app.access(ACCESS.managePayDetails), schema: { ...idParams, body: payDetailsBody } }, async (req) => ({
    employee: await team.updatePayDetails(req.user, req.params.id, req.body),
  }));
  app.post('/:id/reset-pin', { ...manage, schema: idParams }, async (req) => team.resetPin(req.user, req.params.id));
  app.post('/:id/active', { ...manage, schema: { ...idParams, ...body({ isActive: { type: 'boolean' } }) } }, async (req) => ({
    employee: await team.setActive(req.user, req.params.id, req.body.isActive),
  }));
}
