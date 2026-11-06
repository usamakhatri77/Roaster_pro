import { ACCESS, STAFF_ROLES } from '../../config/access.policy.js';
import { body, idParams, isoDate, optionalStr, query, str } from '../../lib/schema.js';
import { createCompanyService } from './company.service.js';

const slug = { type: 'string', pattern: '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$', transform: ['trim', 'toLowerCase'] };
const email = { type: 'string', format: 'email', maxLength: 254, transform: ['trim', 'toLowerCase'] };
const bsb = { type: 'string', pattern: '^(\\d{3}-?\\d{3})?$' };
/** IANA zones for Australian states and territories. */
export const AU_TIME_ZONES = ['Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Adelaide', 'Australia/Darwin', 'Australia/Perth', 'Australia/Hobart'];
const timeZone = { type: 'string', enum: AU_TIME_ZONES };

const setupSchema = body(
  {
    name: str(100),
    slug,
    timeZone,
    abn: optionalStr(20),
    outlet: { type: 'object', additionalProperties: false, properties: { name: str(80), address: optionalStr(300), state: optionalStr(10) }, required: ['name'] },
  },
  ['name', 'slug', 'outlet'],
);

const settingsSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    minProperties: 1,
    properties: {
      name: str(100),
      meta: optionalStr(100),
      timeZone,
      abn: optionalStr(20),
      weeklyWageBudget: { type: 'number', minimum: 0, maximum: 10_000_000 },
      payroll: {
        type: 'object',
        additionalProperties: false,
        properties: {
          periodStart: isoDate,
          bank: {
            type: 'object',
            additionalProperties: false,
            properties: {
              accountName: optionalStr(32),
              bsb,
              accountNumber: { type: 'string', pattern: '^\\d{0,9}$' },
              bankCode: { type: 'string', pattern: '^[A-Za-z]{0,3}$' },
              apcaId: { type: 'string', pattern: '^\\d{0,6}$' },
            },
          },
        },
      },
    },
  },
};

const role = { type: 'string', enum: STAFF_ROLES };

/** Mounted at /api/companies. */
export default async function companyRoutes(app) {
  const companies = createCompanyService(app);
  const admin = app.access(ACCESS.manageCompany);

  // First-run: a signed-up business manager creates their workplace (no company required yet).
  app.get('/slug-available', { preHandler: app.authenticate, schema: query({ slug }, ['slug']) }, async (req) => ({ available: await companies.slugAvailable(req.query.slug) }));
  app.post('/', { preHandler: app.authenticate, schema: setupSchema }, async (req, reply) => {
    reply.code(201);
    return companies.setup(req.user, req.body);
  });

  app.get('/current', admin, async (req) => ({ company: await companies.settings(req.user) }));
  app.patch('/current', { ...admin, schema: settingsSchema }, async (req) => ({ company: await companies.updateSettings(req.user, req.body) }));

  app.get('/staff', admin, async (req) => ({ staff: await companies.listStaff(req.user) }));
  app.post('/staff', { ...admin, schema: body({ firstName: str(60), lastName: str(60), email, role }) }, async (req, reply) => {
    reply.code(201);
    return { staff: await companies.inviteStaff(req.user, req.body) };
  });
  app.patch('/staff/:id', { ...admin, schema: { ...idParams, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: { role, isActive: { type: 'boolean' } } } } }, async (req) => ({
    staff: await companies.updateStaff(req.user, req.params.id, req.body),
  }));
}
