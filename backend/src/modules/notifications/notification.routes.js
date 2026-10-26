import { listNotifications, markRead } from './notification.service.js';

const objectId = { type: 'string', pattern: '^[a-f0-9]{24}$' };

/** Mounted at /api/notifications — for every signed-in user. */
export default async function notificationRoutes(app) {
  const signedIn = { preHandler: app.authenticate };

  app.get('/', signedIn, async (req) => listNotifications(req.user._id));

  app.post(
    '/read',
    {
      ...signedIn,
      schema: { body: { type: 'object', additionalProperties: false, properties: { ids: { type: 'array', items: objectId, maxItems: 100 } } } },
    },
    async (req) => {
      await markRead(req.user._id, req.body?.ids);
      return { ok: true };
    },
  );
}
