import { ACCESS } from '../../config/access.policy.js';
import { body, idParams, objectId, optionalStr, str } from '../../lib/schema.js';
import { createBankAccountService } from './bank-account.service.js';

const employeeParams = { params: { type: 'object', properties: { employeeId: objectId }, required: ['employeeId'] } };
const splitType = { type: 'string', enum: ['percentage', 'fixed', 'remainder'] };

const requestSchema = body({
  type: { type: 'string', enum: ['add', 'update', 'remove'] },
  proposed: {
    type: 'object',
    additionalProperties: false,
    properties: {
      accountName: str(32),
      bsb: str(7),
      accountNumber: str(12),
      splitType,
      splitValue: { type: 'number', minimum: 0, maximum: 100000 },
    },
  },
  existingAccountIndex: { type: 'integer', minimum: 0, maximum: 10 },
}, ['type']);

const reviewSchema = body({
  approved: { type: 'boolean' },
  note: optionalStr(500),
}, ['approved']);

/** Mounted at /api/bank-accounts. */
export default async function bankAccountRoutes(app) {
  const bank = createBankAccountService(app);
  const approve = app.access(ACCESS.approveBankChanges);
  const payDetails = app.access(ACCESS.managePayDetails);

  // Manager/HR/Payroll endpoints.
  app.get('/:employeeId', { ...payDetails, schema: employeeParams }, async (req) => ({
    accounts: await bank.listAccounts(req.user, req.params.employeeId),
  }));

  app.post('/:employeeId/request', { ...payDetails, schema: { ...employeeParams, ...requestSchema } }, async (req, reply) => {
    reply.code(201);
    return { request: await bank.requestChange(req.user, req.params.employeeId, req.body) };
  });

  app.get('/requests/pending', approve, async (req) => ({
    requests: await bank.pendingRequests(req.user),
  }));

  app.post('/requests/:id/review', { ...approve, schema: { ...idParams, ...reviewSchema } }, async (req) => ({
    request: await bank.reviewChange(req.user, req.params.id, req.body),
  }));

  app.get('/:employeeId/audit', { ...payDetails, schema: employeeParams }, async (req) => ({
    entries: await bank.auditHistory(req.user, req.params.employeeId),
  }));
}
