import { ACCESS } from '../../config/access.policy.js';
import { idParams, objectId, str } from '../../lib/schema.js';
import { EMPLOYMENT_TYPES } from '../users/user.model.js';
import { createEmployeeService } from './employee.service.js';

const hours = { anyOf: [{ type: 'number', minimum: 0, maximum: 80 }, { type: 'null' }] };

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
      baseRate: { type: 'number', minimum: 0, maximum: 500 },
      minWeeklyHours: hours,
      maxWeeklyHours: hours,
    },
  },
};

/** Mounted at /api/employees. */
export default async function employeeRoutes(app) {
  const employees = createEmployeeService();

  app.get('/', app.access(ACCESS.viewWorkforce), async (req) => ({ employees: await employees.list(req.user) }));
  app.patch('/:id', { ...app.access(ACCESS.editEmployees), schema: updateSchema }, async (req) => ({
    employee: await employees.update(req.user, req.params.id, req.body),
  }));
}
