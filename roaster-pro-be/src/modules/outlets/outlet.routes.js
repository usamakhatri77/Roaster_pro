import { ACCESS } from '../../config/access.policy.js';
import { AppError } from '../../lib/errors.js';
import { idParams, optionalStr, str } from '../../lib/schema.js';
import { Outlet } from './outlet.model.js';

const ipRule = { type: 'string', pattern: '^[0-9a-fA-F:.]+(/\\d{1,2})?$', maxLength: 64 };

const updateSchema = {
  ...idParams,
  body: {
    type: 'object',
    additionalProperties: false,
    minProperties: 1,
    properties: {
      name: str(80),
      code: str(20),
      address: optionalStr(300),
      geofence: {
        type: 'object',
        additionalProperties: false,
        properties: {
          enabled: { type: 'boolean' },
          lat: { type: 'number', minimum: -90, maximum: 90 },
          lng: { type: 'number', minimum: -180, maximum: 180 },
          radiusM: { type: 'integer', minimum: 25, maximum: 5000 },
        },
      },
      allowedIps: { type: 'array', items: ipRule, maxItems: 20 },
    },
  },
};

/** Mounted at /api/outlets. */
export default async function outletRoutes(app) {
  app.get('/', app.access(), async (req) => ({
    outlets: await Outlet.find({ company: req.user.company._id, isActive: true }).sort({ name: 1 }),
  }));

  app.patch('/:id', { ...app.access(ACCESS.manageOutlets), schema: updateSchema }, async (req) => {
    const outlet = await Outlet.findOne({ _id: req.params.id, company: req.user.company._id });
    if (!outlet) throw AppError.notFound('OUTLET_NOT_FOUND', 'That outlet was not found.');
    const { geofence, ...rest } = req.body;
    Object.assign(outlet, rest);
    if (geofence) Object.assign(outlet.geofence, geofence);
    await outlet.save();
    return { outlet };
  });
}
