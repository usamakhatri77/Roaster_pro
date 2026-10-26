import { createAuthService } from './auth.service.js';
import * as s from './auth.schemas.js';

/** Stricter limits for endpoints that guess secrets or send email. */
const limit = (max) => ({ config: { rateLimit: { max, timeWindow: '1 minute' } } });

const ok = { ok: true };

/** Mounted at /api/auth. */
export default async function authRoutes(app) {
  const auth = createAuthService(app);

  /** A service result with `user` means "sign them in"; anything else is returned as-is. */
  async function respond(reply, result) {
    if (!result?.user) return result;
    await reply.startSession(result.user, { remember: result.remember });
    return { user: result.user };
  }

  // --- Sign up and email confirmation ---
  app.post('/register', { schema: s.registerSchema, ...limit(10) }, async (req, reply) => {
    reply.code(201);
    return auth.register(req.body);
  });
  app.post('/email/verify', { schema: s.tokenSchema, ...limit(20) }, async (req) => {
    await auth.verifyEmail(req.body);
    return ok;
  });
  app.post('/email/resend', { schema: s.emailOnlySchema, ...limit(5) }, async (req) => {
    await auth.resendVerification(req.body);
    return ok;
  });

  // --- Staff sign in (email + password, then MFA when required) ---
  app.post('/login', { schema: s.loginSchema, ...limit(10) }, async (req, reply) => respond(reply, await auth.login(req.body)));
  app.post('/mfa/verify', { schema: s.mfaVerifySchema, ...limit(10) }, async (req, reply) => respond(reply, await auth.verifyMfa(req.body)));
  app.post('/mfa/resend', { schema: s.mfaResendSchema, ...limit(5) }, async (req) => auth.resendMfa(req.body));

  // --- Employee sign in (company + employee ID + PIN) ---
  app.get('/companies/:slug', { schema: s.companyParamsSchema, ...limit(30) }, async (req) => ({
    company: await auth.findCompany(req.params.slug),
  }));
  app.post('/employee/login', { schema: s.employeeLoginSchema, ...limit(10) }, async (req, reply) =>
    respond(reply, await auth.employeeLogin(req.body)),
  );

  // --- Password recovery ---
  app.post('/password/forgot', { schema: s.emailOnlySchema, ...limit(5) }, async (req) => {
    await auth.forgotPassword(req.body);
    return ok;
  });
  app.post('/password/reset', { schema: s.resetPasswordSchema, ...limit(10) }, async (req, reply) => {
    await auth.resetPassword(req.body);
    reply.endSession();
    return ok;
  });

  // --- Session ---
  app.get('/me', { preHandler: app.authenticate }, async (req) => ({ user: req.user }));
  app.post('/logout', async (_req, reply) => {
    reply.endSession();
    return ok;
  });
}
