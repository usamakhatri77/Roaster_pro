import { ACCESS } from '../../config/access.policy.js';
import { idParams } from '../../lib/schema.js';
import { createRosterService } from './roster.service.js';
import * as s from './roster.schemas.js';

const ok = { ok: true };

/** Mounted at /api/rosters. Manager-facing roster builder. Employee views live under /api/me. */
export default async function rosterRoutes(app) {
  const roster = createRosterService();
  const view = app.access(ACCESS.viewWorkforce);
  const edit = app.access(ACCESS.editRoster);

  app.get('/', { ...view, schema: s.periodQuerySchema }, async (req) => roster.getRoster(req.user, req.query));
  app.post('/publish', { ...edit, schema: s.periodBodySchema }, async (req) => roster.publish(req.user, req.body));
  app.post('/auto-schedule', { ...edit, schema: s.periodBodySchema }, async (req) => roster.autoSchedule(req.user, req.body));

  // --- Shifts ---
  app.post('/shifts', { ...edit, schema: s.createShiftSchema }, async (req, reply) => {
    reply.code(201);
    return { shift: await roster.createShift(req.user, req.body) };
  });
  app.patch('/shifts/:id', { ...edit, schema: s.updateShiftSchema }, async (req) => ({ shift: await roster.updateShift(req.user, req.params.id, req.body) }));
  app.delete('/shifts/:id', { ...edit, schema: idParams }, async (req) => {
    await roster.deleteShift(req.user, req.params.id);
    return ok;
  });

  // --- Templates ---
  app.get('/templates', view, async (req) => ({ templates: await roster.listTemplates(req.user) }));
  app.post('/templates', { ...edit, schema: s.saveTemplateSchema }, async (req, reply) => {
    reply.code(201);
    return { template: await roster.saveTemplate(req.user, req.body) };
  });
  app.post('/templates/:id/apply', { ...edit, schema: s.applyTemplateSchema }, async (req) => roster.applyTemplate(req.user, req.params.id, req.body));
  app.delete('/templates/:id', { ...edit, schema: idParams }, async (req) => {
    await roster.deleteTemplate(req.user, req.params.id);
    return ok;
  });

  // --- Shift requests from employees ---
  app.get('/requests', { ...view, schema: s.listRequestsSchema }, async (req) => ({ requests: await roster.listRequests(req.user, req.query) }));
  app.post('/requests/:id/decide', { ...edit, schema: s.decideRequestSchema }, async (req) => ({
    request: await roster.decideRequest(req.user, req.params.id, req.body),
  }));
}
