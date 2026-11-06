import { ACCESS } from '../../config/access.policy.js';
import { HR_POLICY } from '../../config/hr.policy.js';
import { body, idParams, objectId, optionalStr, str } from '../../lib/schema.js';
import { createAppraisalService } from './appraisal.service.js';

const rating = { type: 'integer', minimum: 1, maximum: 5 };
/** `{ quality: 4, teamwork: 5, … }` — only the policy's KPI keys. */
export const scoresSchema = {
  type: 'object',
  additionalProperties: false,
  properties: Object.fromEntries(HR_POLICY.appraisals.kpis.map((k) => [k.key, rating])),
};

/** Mounted at /api/appraisals. Employees self-assess and acknowledge through /api/me/appraisals. */
export default async function appraisalRoutes(app) {
  const appraisals = createAppraisalService();
  const manage = app.access(ACCESS.manageAppraisals);

  app.get('/policy', manage, async () => appraisals.policy());
  app.get('/', manage, async (req) => ({ appraisals: await appraisals.list(req.user) }));
  app.get('/:id', { ...manage, schema: idParams }, async (req) => ({ appraisal: await appraisals.get(req.user, req.params.id) }));
  app.post('/', { ...manage, schema: body({ employee: objectId, cycle: str(40) }) }, async (req, reply) => {
    reply.code(201);
    return { appraisal: await appraisals.create(req.user, req.body) };
  });
  app.patch('/:id/scores', { ...manage, schema: { ...idParams, ...body({ scores: scoresSchema, reviewerComment: optionalStr(1000) }, []) } }, async (req) => ({
    appraisal: await appraisals.score(req.user, req.params.id, req.body),
  }));
  app.post('/:id/sign', { ...manage, schema: idParams }, async (req) => ({ appraisal: await appraisals.sign(req.user, req.params.id) }));
  app.put('/:id/pip', { ...manage, schema: { ...idParams, ...body({ active: { type: 'boolean' }, notes: optionalStr(1000), weeks: { type: 'integer', minimum: 1, maximum: 26 } }, ['active']) } }, async (req) => ({
    appraisal: await appraisals.setPip(req.user, req.params.id, req.body),
  }));
  app.delete('/:id', { ...manage, schema: idParams }, async (req) => {
    await appraisals.remove(req.user, req.params.id);
    return { ok: true };
  });
}
