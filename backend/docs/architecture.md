# Architecture

```
src/
  server.js                 listen + graceful shutdown
  app.js                    buildApp(): env → error handler → plugins → modules (tests reuse it)
  config/
    env.schema.js           every env var, validated by @fastify/env → app.config
    auth.policy.js          every tunable auth rule (lockout, MFA roles, TTLs, session length)
    workforce.policy.js     roster rules, break table, pay multipliers, public holidays, clock windows, geofence
    payroll.policy.js       pay periods, PAYG coefficients, super rate, leave accrual, ABA codes, STP mode
    hr.policy.js            leave types, onboarding checklist, appraisal KPIs / bands / bonuses
    access.policy.js        role groups for every route (mirrored in the frontend)
  plugins/                  cross-cutting infrastructure (fastify-plugin, so decorators are global)
    security.js             @fastify/sensible, helmet, cors (credentials), rate-limit (opt-in per route)
    mongoose.js             connect, sync indexes, disconnect on close → app.mongoose
    mailer.js               fastify-mailer (Nodemailer) + app.mail.send(template, { to, data })
    auth.js                 cookie + JWT → reply.startSession / endSession, app.authenticate, app.authorize(...roles),
                            app.requireCompany, app.access(roles) (= authenticate + requireCompany + authorize)
  lib/
    errors.js               AppError (statusCode, code, message, fields) + Ajv → fields mapping
    crypto.js               bcrypt, random tokens / OTPs, sha256, timing-safe compare, AES-256-GCM
    validators.js           password rules, TFN checksum, AU phone, email masking
    schema.js               JSON Schema building blocks (str, objectId, isoDate, hhmm, body, query…)
    time.js                 local dates as 'YYYY-MM-DD', minutes ↔ 'HH:MM', zone conversion (Intl)
    hours.js                award interpretation: classifyHours() → ordinary/evening/weekend/PH/overtime
    geo.js                  haversine distance, IP / CIDR matching
    pdf.js                  dependency-free PDF writer (Helvetica text, lines, boxes) for payslips and reports
  modules/                  one folder per domain
    auth/                   auth.routes.js (thin) · auth.schemas.js (JSON Schema) · auth.service.js (use-cases)
    users/user.model.js     staff + employees in one collection
    companies/company.model.js
    tokens/                 single-use hashed tokens with TTL (email verify, reset, MFA)
    mail/templates/         layout.js (branded HTML) + index.js (template registry)
    outlets/                outlet model (geofence + trusted networks) and routes
    employees/              workforce profile helpers (toRuleEmployee, presentEmployee) and routes
    rosters/                shift, template, shift-request models · roster.rules.js (compliance engine)
                            roster.autoschedule.js · roster.service.js · roster.routes.js
    timesheets/             time-entry model · timesheet.service.js (clocking, pricing, approval) · routes
    geofence/               verifyLocation() + alert model
    notifications/          in-app notifications (notify, notifyManagers) and routes
    portal/                 /api/me — the employee self-service surface
    dashboard/              one aggregate endpoint for the staff dashboard (incl. wage cost vs budget)
    companies/              workplace setup, settings, staff invites (company.service.js)
    employees/team.service  HR profiles, add employee + one-time PIN, masked pay details
    leave/                  leave requests, balances, liability; approvedLeaveDates() feeds roster rules
    payroll/                pay.engine.js (gross to net, PAYG), aba.js, stp.js, payslip.pdf.js — pure;
                            pay-run.model.js, payroll.service.js, routes
    onboarding/             new-hire checklists with self-ticking tasks
    appraisals/             reviews: self-assessment → score → sign → acknowledge, PIP, bonus band
    reports/                workforce cost from timesheets, CSV and PDF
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

## Workforce design (Modules 01–04)

**Where rules live.** Everything tunable is in `config/workforce.policy.js`. The engines that
apply it are pure functions over plain objects — `rosters/roster.rules.js` (`checkRoster`,
`blockingIssues`), `rosters/roster.autoschedule.js`, `lib/hours.js` (`classifyHours`) and
`geofence/geofence.service.js` (`verifyLocation`) — so they're unit-tested without a database.
Services load documents, convert them with `toRuleShift` / `toRuleEmployee`, and call the engines.

**Draft vs published shifts.** A `Shift` holds the draft placement (`employee, outlet, date,
start, end, position, type`) plus `live`, a copy made when publishing. Managers read/write the
draft; employees only ever query `live.*`. So edits after publishing are invisible to staff
until the next publish, deletions are soft (`deletedAt`) until then, and "unpublished changes"
is simply `hasUnpublishedChanges()`. There's no separate roster document: a period's status is
derived from its shifts. Approved swaps/claims update both copies at once.

**Time.** Shifts are wall-clock (`date` + `HH:MM`) in the company's `timeZone`; clock events are
instants. `lib/time.js` converts with `Intl` (`localParts`, `zonedInstant`). Hour classification
walks wall-clock minutes (a shift spanning a DST change is off by that hour — documented trade-off).

**Pricing a period.** `classifyHours` tags each worked minute (public holiday › Sunday ›
Saturday › evening › ordinary), drops recorded breaks, deducts any shortfall against the break
table from the middle of the shift, then re-tags minutes beyond `dailyOrdinaryHours` as overtime.
The same function prices planned shifts (roster wage cost) and actual entries (stored on the
entry at clock-out so pay runs are reproducible).

**Clocking & geofencing.** Clock-in picks the published shift whose window (start − 30 min … end)
contains now; otherwise an unrostered entry at the home outlet (flagged) if the policy allows.
`verifyLocation` trusts an accurate GPS fix (≤ `maxAccuracyM`; inside if distance − accuracy ≤
radius) and falls back to the outlet's trusted networks. Outside + `enforce` → 403 and a
`GeoAlert` + manager notification. Clock-out is never blocked, only flagged. Location is captured
only at clock events and rounded to ~1 m; a partial unique index guarantees one open entry per person.

**Known limits.** Browser GPS can be spoofed (IP check and manager review are the backstops);
notifications are in-app only (push/email can be added inside `notification.service.js`); no audit
log collection yet; public holidays are a NSW list in the policy file.

## Payroll & HR design (Modules 05–13)

**Pure engines again.** `payroll/pay.engine.js` (`calculatePay`, `paygWithholding`), `aba.js`
(`generateAba`) and `stp.js` (`buildPayEvent`) take plain objects and are unit-tested directly.
`payroll.service.js` loads documents and calls them.

**Pay runs are snapshots.** A `PayRun` holds one item per employee (= the payslip) with name, rate,
lines, bank last 4 and YTD copied in at calculation time, so payslips never change afterwards.
draft (recalculate / discard) → approved (timesheets processed, leave accrued via `$inc`, bonuses
marked paid) → completed (ABA generated, STP lodged, payslips published). Periods repeat every 14
days from `company.payroll.periodStart`.

**Tax and super** use ATO Schedule 1 scale 2 / scale 1 coefficients and the 12% guarantee on
ordinary time earnings, all in `payroll.policy.js` — demo values to verify each financial year.

**ABA** is generated from decrypted account numbers at the moment it's requested and stored on
the run for download; it always includes a balancing debit so the file nets to zero.

**STP** runs in `simulate` mode: the pay event is built and stored with a `SIM-STP-…` receipt,
nothing is sent. Real lodgement needs an ATO-approved sending service provider plugged into
`stp.js → lodge()`.

**Leave ↔ roster.** Approving leave deducts the balance atomically (only if it still covers the
hours) and unassigns the employee's draft and published shifts in the range. `approvedLeaveDates()`
feeds `toRuleEmployee(user, leaveDates)`, and `checkRoster` raises an `ON_LEAVE` error, so
re-rostering them is blocked like any other hard rule.

**Secrets.** Bank account numbers and TFNs are AES-256-GCM encrypted (`ENCRYPTION_KEY`) and only
ever leave the API masked; the full account number is decrypted only to build the ABA file.

**Workplace setup.** Sign-up creates a `manager` with no company. `POST /api/companies` creates the
company, its first outlet and the pay period anchor, and promotes the caller to `admin`. Admins
invite other staff by email (a 72-hour password-reset token as the invite link).

## Testing

`npm test` boots the real app against `mongodb-memory-server` with a capturing mail transport,
then drives the HTTP API with `app.inject()`. It covers sign-up → confirmation → MFA login,
validation errors, password reset and session revocation, employee PIN login and lockout,
and logout. `test/workforce.test.js` unit-tests the hour classification, roster rules,
auto-scheduler and geofence decisions, then drives conflict → publish → portal visibility, swap
approval, geofence-blocked clock-in → breaks → flagged clock-out → approval, and role checks.
`test/payroll-hr.test.js` unit-tests PAYG, gross to net, ABA records and the PDF writer, then runs
against the seeded demo workplace: workplace setup, staff invites, access groups, adding an
employee, leave approval blocking the roster, a full pay run to portal payslips, onboarding
auto-tasks and the appraisal cycle.
