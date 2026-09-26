# Architecture

```
src/
  server.js                 listen + graceful shutdown
  app.js                    buildApp(): env → error handler → plugins → modules (tests reuse it)
  config/
    env.schema.js           every env var, validated by @fastify/env → app.config
    auth.policy.js          every tunable auth rule (lockout, MFA roles, TTLs, session length)
  plugins/                  cross-cutting infrastructure (fastify-plugin, so decorators are global)
    security.js             @fastify/sensible, helmet, cors (credentials), rate-limit (opt-in per route)
    mongoose.js             connect, sync indexes, disconnect on close → app.mongoose
    mailer.js               fastify-mailer (Nodemailer) + app.mail.send(template, { to, data })
    auth.js                 cookie + JWT → reply.startSession / endSession, app.authenticate, app.authorize(...roles)
  lib/
    errors.js               AppError (statusCode, code, message, fields) + Ajv → fields mapping
    crypto.js               bcrypt, random tokens / OTPs, sha256, timing-safe compare, AES-256-GCM
    validators.js           password rules, TFN checksum, AU phone, email masking
  modules/                  one folder per domain
    auth/                   auth.routes.js (thin) · auth.schemas.js (JSON Schema) · auth.service.js (use-cases)
    users/user.model.js     staff + employees in one collection
    companies/company.model.js
    tokens/                 single-use hashed tokens with TTL (email verify, reset, MFA)
    mail/templates/         layout.js (branded HTML) + index.js (template registry)
scripts/                    seed.js, dev-memory.js, demo-data.js
test/                       integration tests through app.inject()
```

## Request lifecycle

`route schema (Ajv: types, formats, trim/lowercase)` → `preHandler (app.authenticate / authorize)`
→ `handler (calls one service method)` → `service throws AppError or returns data` → `global error handler`.

Routes stay thin. When a service result contains `user`, the route helper `respond()` starts a session.

## Security decisions

| Concern | How |
| --- | --- |
| Session theft via XSS | JWT lives in an **httpOnly, SameSite=Lax** cookie; `COOKIE_SECURE` in prod |
| Revoking sessions | `tokenVersion` in the JWT must match the user; a password reset bumps it |
| Brute force | per-route rate limits + account lock after 5 failures (15 min); MFA: 5 tries per challenge |
| Leaked DB | passwords & PINs bcrypt(12); email/reset/MFA tokens stored as SHA-256; TFN AES-256-GCM |
| Account enumeration | forgot-password and resend always return 200 |
| Replay | tokens are single-use (`findOneAndDelete`) and expire via a MongoDB TTL index |
| Open redirect | only the frontend redirects, and `safeRedirect()` allows same-site paths only |
| Headers | `@fastify/helmet` |

## Extending

**New endpoint in auth:** add a schema to `auth.schemas.js`, a method to `auth.service.js`, and
a one-line route to `auth.routes.js`. Protect it with `{ preHandler: app.authenticate }` or
`{ preHandler: [app.authenticate, app.authorize('admin', 'hr')] }`.

**New module (e.g. rosters):**
```
src/modules/rosters/roster.model.js
src/modules/rosters/roster.schemas.js
src/modules/rosters/roster.service.js   export function createRosterService(app) { … }
src/modules/rosters/roster.routes.js    export default async function rosterRoutes(app) { … }
```
Then `await app.register(rosterRoutes, { prefix: '/api/rosters' })` in `app.js`.

**New email:** add `(data) => ({ subject, text, html })` to `mail/templates/index.js` using
the `layout()`/`html` helpers, then call `app.mail.send('name', { to, data })`.

**New single-use token purpose:** add it to `TOKEN_TYPES` in `token.model.js` and use
`issueToken` / `consumeToken` / `findChallenge`.

**Switching MFA to an authenticator app (TOTP):** `startMfaChallenge` / `verifyMfa` in
`auth.service.js` are the only places to change. Keep the same response shape and the
frontend keeps working.

**Mail provider:** set the SMTP_* variables (SES, Postmark, SendGrid all offer SMTP), or pass
any Nodemailer transport through the `mailer` plugin's `transport` option.

## Testing

`npm test` boots the real app against `mongodb-memory-server` with a capturing mail transport,
then drives the HTTP API with `app.inject()`. It covers sign-up → confirmation → MFA sign-in,
validation errors, password reset and session revocation, employee PIN sign-in and lockout,
and logout.
