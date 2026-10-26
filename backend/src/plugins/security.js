import fp from 'fastify-plugin';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import sensible from '@fastify/sensible';

/**
 * HTTP hardening in one place. Rate limiting is opt-in per route:
 *   { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }
 */
export default fp(
  async function security(app) {
    const { config } = app;

    await app.register(sensible);
    await app.register(helmet);
    await app.register(cors, {
      origin: config.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    });
    if (!config.RATE_LIMIT_ENABLED) return;
    await app.register(rateLimit, {
      global: false,
      enableDraftSpec: true,
      errorResponseBuilder: (_req, ctx) => ({
        statusCode: 429,
        code: 'RATE_LIMITED',
        message: `Too many attempts. Try again in ${Math.ceil(ctx.ttl / 1000)} seconds.`,
      }),
    });
  },
  { name: 'security', dependencies: ['@fastify/env'] },
);
