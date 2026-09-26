import fp from 'fastify-plugin';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import { User } from '../modules/users/user.model.js';
import { AppError } from '../lib/errors.js';
import { AUTH_POLICY } from '../config/auth.policy.js';

/**
 * Cookie-based sessions. The session is a signed JWT in an httpOnly cookie, so page
 * scripts can never read it.
 *
 * Adds:
 *   reply.startSession(user, { remember })   sign in
 *   reply.endSession()                       sign out
 *   app.authenticate                         preHandler: requires a session, sets request.user
 *   app.authorize(...roles)                  preHandler: requires one of the roles
 *   app.requireCompany                       preHandler: the user must belong to a workplace
 *   app.access(roles?)                       route options: { preHandler: [authenticate, requireCompany, authorize?] }
 *
 * Workforce routes use `app.access(ACCESS.editRoster)` — see config/access.policy.js.
 */
export default fp(
  async function auth(app) {
    const { config } = app;
    const cookieName = config.SESSION_COOKIE;
    const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.COOKIE_SECURE, path: '/' };

    await app.register(cookie);
    await app.register(jwt, { secret: config.JWT_SECRET, cookie: { cookieName, signed: false } });

    app.decorateReply('startSession', async function startSession(user, { remember = false } = {}) {
      const maxAge = remember ? AUTH_POLICY.sessionLongSeconds : AUTH_POLICY.sessionShortSeconds;
      const token = await this.jwtSign({ sub: String(user._id), role: user.role, tv: user.tokenVersion }, { expiresIn: maxAge });
      // Without `maxAge` the browser drops the cookie when it closes.
      this.setCookie(cookieName, token, remember ? { ...cookieOptions, maxAge } : cookieOptions);
      await user.markSignedIn();
    });

    app.decorateReply('endSession', function endSession() {
      this.clearCookie(cookieName, cookieOptions);
    });

    app.decorate('authenticate', async function authenticate(request) {
      let payload;
      try {
        payload = await request.jwtVerify();
      } catch {
        throw AppError.unauthorized('UNAUTHENTICATED', 'Please sign in to continue.');
      }
      const user = await User.findById(payload.sub).populate('company');
      if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
        throw AppError.unauthorized('SESSION_EXPIRED', 'Your session has ended. Please sign in again.');
      }
      request.user = user;
    });

    app.decorate('authorize', (...roles) => async function authorize(request) {
      if (!roles.includes(request.user?.role)) {
        throw AppError.forbidden('FORBIDDEN', "You don't have access to this.");
      }
    });

    app.decorate('requireCompany', async function requireCompany(request) {
      if (!request.user?.company) {
        throw AppError.forbidden('NO_WORKPLACE', 'Your account is not linked to a workplace yet.');
      }
    });

    app.decorate('access', (roles = []) => ({
      preHandler: [app.authenticate, app.requireCompany, ...(roles.length ? [app.authorize(...roles)] : [])],
    }));
  },
  { name: 'auth', dependencies: ['@fastify/env'] },
);
