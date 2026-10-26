import Fastify from 'fastify';
import fastifyEnv from '@fastify/env';
import ajvKeywords from 'ajv-keywords';
import { envSchema } from './config/env.schema.js';
import { AppError, validationFields } from './lib/errors.js';
import security from './plugins/security.js';
import mongoose from './plugins/mongoose.js';
import mailer from './plugins/mailer.js';
import auth from './plugins/auth.js';
import authRoutes from './modules/auth/auth.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import employeeRoutes from './modules/employees/employee.routes.js';
import notificationRoutes from './modules/notifications/notification.routes.js';
import outletRoutes from './modules/outlets/outlet.routes.js';
import portalRoutes from './modules/portal/portal.routes.js';
import rosterRoutes from './modules/rosters/roster.routes.js';
import timesheetRoutes from './modules/timesheets/timesheet.routes.js';

/**
 * Builds the app without listening, so tests can use `app.inject()`.
 *
 * @param {object} [opts]
 * @param {object} [opts.env]           overrides for process.env (tests)
 * @param {object} [opts.mailTransport] custom Nodemailer transport (tests)
 * @param {object|boolean} [opts.logger]
 */
export async function buildApp({ env = {}, mailTransport, logger } = {}) {
  const app = Fastify({
    logger: logger ?? { level: env.LOG_LEVEL ?? process.env.LOG_LEVEL ?? 'info' },
    ajv: { plugins: [[ajvKeywords, ['transform']]] },
    trustProxy: String(env.TRUST_PROXY ?? process.env.TRUST_PROXY) === 'true',
  });

  await app.register(fastifyEnv, { schema: envSchema, data: { ...process.env, ...env } });

  app.setErrorHandler((err, req, reply) => {
    if (err.validation) {
      return reply.status(400).send({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Please fix the highlighted fields.',
        fields: validationFields(err.validation),
      });
    }
    const statusCode = err.statusCode ?? 500;
    if (statusCode >= 500) req.log.error(err);
    const hide = statusCode >= 500 && !(err instanceof AppError);
    return reply.status(statusCode).send({
      statusCode,
      code: err.code ?? 'ERROR',
      message: hide ? 'Something went wrong. Please try again.' : err.message,
      ...(err.fields && { fields: err.fields }),
    });
  });

  app.setNotFoundHandler((req, reply) =>
    reply.status(404).send({ statusCode: 404, code: 'NOT_FOUND', message: `Route ${req.method} ${req.url} not found.` }),
  );

  await app.register(security);
  await app.register(mongoose);
  await app.register(mailer, { transport: mailTransport });
  await app.register(auth);

  app.get('/api/health', async () => ({ ok: true }));
  await app.register(authRoutes, { prefix: '/api/auth' });
  // Workforce management (Modules 01–04) — see docs/api.md.
  await app.register(outletRoutes, { prefix: '/api/outlets' });
  await app.register(employeeRoutes, { prefix: '/api/employees' });
  await app.register(rosterRoutes, { prefix: '/api/rosters' });
  await app.register(timesheetRoutes, { prefix: '/api/timesheets' });
  await app.register(dashboardRoutes, { prefix: '/api/dashboard' });
  await app.register(portalRoutes, { prefix: '/api/me' });
  await app.register(notificationRoutes, { prefix: '/api/notifications' });
  // Register new feature modules here.

  return app;
}
