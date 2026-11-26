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
import companyRoutes from './modules/companies/company.routes.js';
import leaveRoutes from './modules/leave/leave.routes.js';
import payrollRoutes from './modules/payroll/payroll.routes.js';
import onboardingRoutes from './modules/onboarding/onboarding.routes.js';
import appraisalRoutes from './modules/appraisals/appraisal.routes.js';
import reportRoutes from './modules/reports/report.routes.js';
import bankAccountRoutes from './modules/bank-accounts/bank-account.routes.js';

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
    // Connecting to a remote cluster and syncing indexes can take longer than the 10 s default.
    pluginTimeout: 30_000,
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
  await app.register(companyRoutes, { prefix: '/api/companies' });
  // Workforce management (Modules 01–04) — see docs/api.md.
  await app.register(outletRoutes, { prefix: '/api/outlets' });
  await app.register(employeeRoutes, { prefix: '/api/employees' });
  await app.register(rosterRoutes, { prefix: '/api/rosters' });
  await app.register(timesheetRoutes, { prefix: '/api/timesheets' });
  await app.register(dashboardRoutes, { prefix: '/api/dashboard' });
  await app.register(portalRoutes, { prefix: '/api/me' });
  await app.register(notificationRoutes, { prefix: '/api/notifications' });
  // Payroll (Modules 05–10) and HR (Modules 11–13).
  await app.register(leaveRoutes, { prefix: '/api/leave' });
  await app.register(payrollRoutes, { prefix: '/api/payroll' });
  await app.register(reportRoutes, { prefix: '/api/reports' });
  await app.register(onboardingRoutes, { prefix: '/api/onboarding' });
  await app.register(appraisalRoutes, { prefix: '/api/appraisals' });
  await app.register(bankAccountRoutes, { prefix: '/api/bank-accounts' });
  // Register new feature modules here.

  return app;
}
