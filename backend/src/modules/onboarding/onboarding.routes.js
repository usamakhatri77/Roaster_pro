import { ACCESS } from '../../config/access.policy.js';
import { body, idParams, objectId, str } from '../../lib/schema.js';
import { createOnboardingService } from './onboarding.service.js';
import { newEmployeeSchema } from '../employees/employee.routes.js';

const taskSchema = {
  params: { type: 'object', properties: { id: objectId, key: str(40) }, required: ['id', 'key'] },
  ...body({ done: { type: 'boolean' } }),
};

/** Mounted at /api/onboarding. */
export default async function onboardingRoutes(app) {
  const onboarding = createOnboardingService(app);
  const manage = app.access(ACCESS.manageTeam);

  app.get('/', manage, async (req) => ({ onboardings: await onboarding.list(req.user) }));
  app.get('/:id', { ...manage, schema: idParams }, async (req) => ({ onboarding: await onboarding.get(req.user, req.params.id) }));
  app.post('/', { ...manage, schema: newEmployeeSchema }, async (req, reply) => {
    reply.code(201);
    return onboarding.create(req.user, req.body);
  });
  app.post('/start', { ...manage, schema: body({ employee: objectId }) }, async (req, reply) => {
    reply.code(201);
    return { onboarding: await onboarding.start(req.user, req.body.employee) };
  });
  app.patch('/:id/tasks/:key', { ...manage, schema: taskSchema }, async (req) => ({ onboarding: await onboarding.setTask(req.user, req.params.id, req.params.key, req.body.done) }));
  app.delete('/:id', { ...manage, schema: idParams }, async (req) => {
    await onboarding.remove(req.user, req.params.id);
    return { ok: true };
  });
}
