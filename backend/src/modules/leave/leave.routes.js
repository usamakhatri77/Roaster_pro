import { ACCESS } from '../../config/access.policy.js';
import { body, idParams, optionalStr, query } from '../../lib/schema.js';
import { createLeaveService } from './leave.service.js';

const decideSchema = { ...idParams, ...body({ approve: { type: 'boolean' }, note: optionalStr(300) }, ['approve']) };
const listSchema = query({ status: { type: 'string', enum: ['pending', 'approved', 'declined', 'cancelled', 'all'], default: 'pending' } });

/** Mounted at /api/leave. Managers and HR decide; employees request through /api/me/leave. */
export default async function leaveRoutes(app) {
  const leave = createLeaveService();
  const manage = app.access(ACCESS.manageLeave);

  app.get('/', { ...manage, schema: listSchema }, async (req) => ({ requests: await leave.list(req.user, req.query) }));
  app.get('/summary', manage, async (req) => leave.summary(req.user));
  app.post('/:id/decide', { ...manage, schema: decideSchema }, async (req) => leave.decide(req.user, req.params.id, req.body));
}
