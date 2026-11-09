# API reference

Base path `/api`. JSON in and out. Sessions use the httpOnly cookie `rp_session`; call with
`credentials: "include"`.

## Error format

Every error has the same shape:

```json
{ "statusCode": 400, "code": "VALIDATION_ERROR", "message": "Please fix the highlighted fields.",
  "fields": { "email": "Enter a valid value." } }
```

`fields` is present when the problem belongs to specific inputs. The frontend shows those
inline and everything else as a banner.

| Code | Status | When |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | schema or business-rule failure (see `fields`) |
| `TOKEN_INVALID` | 400 | email link invalid, expired or already used |
| `CHALLENGE_EXPIRED` | 400 / 429 | MFA challenge expired, or too many wrong codes |
| `MFA_INVALID` | 400 | wrong MFA code (`fields.code` says how many attempts remain) |
| `INVALID_CREDENTIALS` | 401 | wrong email/password or employee ID/PIN |
| `UNAUTHENTICATED` / `SESSION_EXPIRED` | 401 | no, bad, or revoked session |
| `EMAIL_NOT_VERIFIED` | 403 | login before confirming email |
| `FORBIDDEN` | 403 | role not allowed |
| `COMPANY_NOT_FOUND` | 404 | unknown company identifier |
| `EMAIL_TAKEN` | 409 | registration with an existing email |
| `ACCOUNT_LOCKED` | 429 | 5 failed logins → locked for 15 minutes |
| `RESEND_COOLDOWN` | 429 | MFA resend within 30 s |
| `RATE_LIMITED` | 429 | per-IP route limit hit |

## Endpoints — `/api/auth`

### `POST /register` · 10/min
```json
{ "firstName": "Aisha", "lastName": "Rahman", "email": "aisha@example.com",
  "password": "Harbour#2026ok", "address": "12 Harbour St, Sydney NSW 2000",
  "phone": "0412 345 678", "tfn": "123 456 782", "website": "", "agree": true }
```
→ `201 { "email": "aisha@example.com", "resendAfter": 30 }` and sends the `verifyEmail` email.
Password: 12+ characters, a number and a symbol. TFN: ATO checksum; stored encrypted. Phone:
AU format, stored normalised.

### `POST /email/verify` · 20/min
`{ "token": "<from email link>" }` → `{ "ok": true }`

### `POST /email/resend` · 5/min
`{ "email": "…" }` → always `{ "ok": true }`, so the response doesn't reveal whether the account exists.

### `POST /login` · 10/min
`{ "email": "…", "password": "…", "remember": true }`
- No MFA needed → `{ "user": User }` and the session cookie is set.
- MFA needed → `{ "mfaRequired": true, "challengeId": "…", "maskedEmail": "ma•••••@…", "resendAfter": 30 }`, and the code is emailed.

### `POST /mfa/verify` · 10/min
`{ "challengeId": "…", "code": "482913" }` → `{ "user": User }` and the cookie is set.

### `POST /mfa/resend` · 5/min
`{ "challengeId": "…" }` → a new challenge object (new `challengeId`).

### `GET /companies/:slug` · 30/min
→ `{ "company": { "id", "name", "slug", "meta" } }`

### `POST /employee/login` · 10/min
`{ "company": "harbourco", "employeeId": "EMP-1042", "pin": "246810", "remember": false }` → `{ "user": User }` and the cookie is set. Employees with `mfaEnabled` and an email get the same MFA challenge as staff login instead (finish with `/mfa/verify`).

### `POST /password/forgot` · 5/min
`{ "email": "…" }` → always `{ "ok": true }`. Sends `resetPassword` (link valid 60 min).

### `POST /password/reset` · 10/min
`{ "token": "…", "password": "…" }` → `{ "ok": true }`. Bumps `tokenVersion` (signs out every
session), clears any lock, and sends `passwordChanged`.

### `GET /me` 🔒
→ `{ "user": User }` (with `company` populated)

### `POST /logout`
→ `{ "ok": true }` and clears the cookie.

### `GET /api/health`
→ `{ "ok": true }`

## `User` shape

```json
{ "id": "…", "firstName": "Priya", "lastName": "Nair", "fullName": "Priya Nair",
  "email": "manager@harbourandco.com.au", "role": "manager",
  "company": { "id": "…", "name": "Harbour & Co.", "slug": "harbourco", "meta": "5 outlets · Sydney" },
  "emailVerifiedAt": "…", "lastLoginAt": "…", "mfaEnabled": false,
  "isActive": true, "createdAt": "…", "updatedAt": "…" }
```

Secrets (`passwordHash`, `pinHash`, `tfnEncrypted`, `tokenVersion`, lock counters) are never serialised.

---

# Workforce API (Modules 01–04)

All endpoints below need a session (🔒) **and** a workplace (`403 NO_WORKPLACE` otherwise).
Role groups come from `src/config/access.policy.js`:

| Group | Roles |
| --- | --- |
| view | admin, manager, hr, payroll |
| editRoster · approveTimesheets · manageOutlets | admin, manager |
| processTimesheets | admin, payroll |
| editEmployees | admin, manager, hr |
| selfService (`/api/me`) | employee |

Dates are local workplace dates `YYYY-MM-DD`, times `HH:MM` (24 h). A shift whose `end` is
earlier than its `start` finishes the next day.

### Extra error codes

| Code | Status | When |
| --- | --- | --- |
| `NO_WORKPLACE` | 403 | account isn't linked to a company |
| `ROSTER_HAS_CONFLICTS` | 409 | publish while `error` issues remain |
| `BREAKS_ROSTER_RULES` | 409 | approving a swap/claim the taker can't legally work |
| `REQUEST_STALE` / `REQUEST_EXISTS` / `SHIFT_TAKEN` / `NOT_YOUR_SHIFT` / `SHIFT_IN_PAST` | 409 / 403 / 400 | shift request checks |
| `OUTSIDE_GEOFENCE` | 403 | accurate GPS fix outside the outlet's fence (alert raised) |
| `LOCATION_UNVERIFIED` | 403 | no / imprecise GPS and not on a trusted network (alert raised) |
| `TOO_EARLY` / `NO_SHIFT` | 400 | clock-in more than 30 min before the shift / nothing to clock into |
| `ALREADY_CLOCKED_IN` / `NOT_CLOCKED_IN` / `ON_BREAK` / `NOT_ON_BREAK` | 409 | clock state |
| `*_NOT_FOUND` | 404 | shift, template, request, entry, employee, outlet |

## Outlets & employees

| | |
| --- | --- |
| `GET /outlets` 🔒 any | `{ outlets: Outlet[] }` — `Outlet = { id, name, code, address, state, geofence: { enabled, lat, lng, radiusM }, allowedIps[] }` |
| `PATCH /outlets/:id` 🔒 manageOutlets | any of `name, code, address, geofence{enabled,lat,lng,radiusM(25–5000)}, allowedIps[]` (IPs or IPv4 CIDR) |
| `GET /employees` 🔒 view | `{ employees: Employee[] }` — `{ id, name, employeeId, position, skills[], employmentType, baseRate, outlet, minWeeklyHours, maxWeeklyHours, availability[], minor }` |
| `PATCH /employees/:id` 🔒 editEmployees | any of `outlet, position, skills[], employmentType, baseRate, minWeeklyHours, maxWeeklyHours` (`null` clears a limit) |

## Rosters — `/api/rosters`

### `GET /?from=YYYY-MM-DD&days=7|14` 🔒 view
`from` is snapped to its Monday.
```json
{ "period": { "from": "2026-09-21", "to": "2026-09-27", "days": 7 },
  "employees": [Employee],
  "shifts": [{ "id", "employee": "…|null", "outlet", "date", "start": "06:00", "end": "14:00", "position", "type": "standard|on_call",
               "notes", "breakMinutes": 30, "paidHours": 7.5, "status": "new|changed|published" }],
  "issues": [{ "code": "OVERLAP", "severity": "error|warning", "employee", "shiftIds": [], "date", "message": "Double-booked on Wed 23 Sep — …" }],
  "summary": { "shiftCount", "openShifts", "hours", "wageCost", "overCap", "errors", "warnings", "unpublishedChanges", "status": "empty|draft|published", "lastPublishedAt" } }
```
Issue codes — errors: `OVERLAP`, `MINOR_HOURS`, `SHIFT_TOO_LONG`, `OVER_MAX_HOURS`; warnings:
`UNAVAILABLE`, `SKILL_MISMATCH`, `SHORT_REST`, `UNDER_MIN_HOURS`.

| | |
| --- | --- |
| `POST /publish` 🔒 editRoster | `{ from, days }` → `{ published, notified }`; `409 ROSTER_HAS_CONFLICTS` while errors remain. Notifies affected employees. |
| `POST /auto-schedule` 🔒 editRoster | `{ from, days }` → `{ assigned, unfilled }` (drafts only) |
| `POST /shifts` 🔒 editRoster | `{ outlet, date, start, end, employee?: id|null, position?, type?, notes? }` → `201 { shift }` |
| `PATCH /shifts/:id` 🔒 editRoster | any shift field → `{ shift }` |
| `DELETE /shifts/:id` 🔒 editRoster | never-published → deleted; published → removed on the next publish |
| `GET /templates` 🔒 view | `{ templates: [{ id, name, days, shiftCount, createdAt }] }` |
| `POST /templates` 🔒 editRoster | `{ name, from, days }` → `201 { template }` |
| `POST /templates/:id/apply` 🔒 editRoster | `{ from }` → `{ created }` (drafts; leavers become open shifts) |
| `DELETE /templates/:id` 🔒 editRoster | `{ ok }` |
| `GET /requests?status=pending|approved|declined|cancelled|all` 🔒 view | `{ requests: ShiftRequest[] }` |
| `POST /requests/:id/decide` 🔒 editRoster | `{ approve: boolean, note? }` → `{ request }`. Approval moves the shift in draft **and** published copy. |

`ShiftRequest = { id, type: "swap|release|claim", status, note, decisionNote, createdAt, requester{id,name}, target{id,name}|null, shift }`

## Timesheets — `/api/timesheets`

| | |
| --- | --- |
| `GET /?from&to&status?&outlet?&employee?` 🔒 view | `{ entries: TimeEntry[] }` |
| `GET /summary?from&to` 🔒 view | `{ pending, approved, onTheClock, paidHours, overtimeHours, varianceHours, hours{…}, geofenceAlerts, overtimeAlerts[] }` |
| `GET /attendance` 🔒 view | `{ attendance: [{ employee, outlet, shift, start, status: "On site|On break|Not clocked in|Geofence alert|Starts 14:00|Finished…", tone }] }` |
| `GET /geofence-alerts?from&to` 🔒 view | `{ alerts: [{ id, kind: "clock_in_blocked|clock_in_outside|clock_out_outside", date, at, employee, outlet, distanceM, accuracyM, reason }] }` |
| `GET /export.csv?from&to` 🔒 view | CSV (UTF-8 BOM, opens in Excel) — one row per entry with every hour category |
| `POST /approve` 🔒 approveTimesheets | `{ ids }` or `{ from, to, cleanOnly: true }` → `{ approved }`. Clean = no `outside_fence_*` / `unrostered` flag. |
| `POST /:id/query` 🔒 approveTimesheets | `{ note }` → `{ entry }`; notifies the employee |
| `POST /process` 🔒 processTimesheets | `{ ids }` → `{ processed }` (approved → processed, locked for the pay run) |

```json
TimeEntry = { "id", "employee": { "id", "name", "employeeId" }, "outlet": { "id", "name", "code" }, "date",
  "shift": { "id", "date", "start", "end" } | null,
  "clockIn": { "at", "time": "06:02", "method": "gps|ip|none", "distanceM", "insideFence" }, "clockOut": … | null,
  "onBreak", "breakMinutes", "status": "open|submitted|approved|queried|processed",
  "flags": ["late_start", "unrostered", "outside_fence_in", "outside_fence_out", "ip_verified"], "clean",
  "hours": { "ordinary", "evening", "saturday", "sunday", "publicHoliday", "overtime1", "overtime2" },
  "paidHours", "rosteredHours", "varianceHours", "startVarianceMinutes", "estimatedPay", "note", "managerNote" }
```

## Dashboard — `GET /api/dashboard` 🔒 view
`{ today, period, roster: RosterSummary, timesheets: TimesheetSummary, coverage: [{ outlet, rosteredHours, openHours }], attendance, pendingRequests }` for the current week.

## Employee portal — `/api/me` 🔒 selfService

| | |
| --- | --- |
| `GET /roster?from&to` | `{ shifts }` — the employee's **published** shifts |
| `GET /open-shifts` | `{ shifts }` — published open shifts from today, each with `matchesSkills` |
| `GET /colleagues` | `{ colleagues: [{ id, name, position }] }` |
| `GET /requests` · `POST /requests` · `DELETE /requests/:id` | list mine · `{ type, shift, target? (swap), note? }` → `201 { request }` (managers notified) · cancel a pending one |
| `GET /clock` | `{ entry|null, shift|null (canClockIn), outlet (geofence, requiresLocation), clockInOpensAt, week: { workedHours, remainingHours, projectedHours, capHours, alert } }` |
| `POST /clock/in` · 20/min | `{ position: { lat, lng, accuracy } | null }` → `{ entry, location }` or `403 OUTSIDE_GEOFENCE / LOCATION_UNVERIFIED` |
| `POST /clock/break/start` · `/clock/break/end` | `{ entry }` |
| `POST /clock/out` · 20/min | `{ position, note? }` → `{ entry, location }` (never blocked; flagged when outside) |
| `GET /timesheets?from&to` | `{ entries, totals: { paidHours, hours } }` |
| `GET /profile` | `{ profile: { firstName, lastName, employeeId, position, outlet, employmentType, phone, address, emergencyContact, availability[], preferences{outlets[],times[],notes} } }` |
| `PUT /availability` | `{ availability: [{ day: 0–6 (Mon–Sun), start, end }], preferences }` — empty list = available any time |
| `PATCH /profile` | any of `phone, address, emergencyContact{name,phone,relationship}` (AU phone numbers) |

## Notifications — `/api/notifications` 🔒 any logged-in user
`GET /` → `{ notifications: [{ id, title, body, link, read, createdAt }], unread }` · `POST /read` `{ ids? }` (all when omitted). Kept 90 days.

---

# Payroll, HR and workplace (Modules 05–13)

Access groups are in `src/config/access.policy.js`. 🔒 = needs a session; the group follows.

## Workplace — `/api/companies`

| Endpoint | Access | Notes |
| --- | --- | --- |
| `GET /slug-available?slug=` | 🔒 any | `{ available }` — for the setup form |
| `POST /` | 🔒 staff **without** a workplace | `{ name, slug, timeZone?, abn?, outlet: { name, address?, state? } }` → `201 { user, company }`. Creates the workplace + first outlet; the caller becomes `admin`. `409 SLUG_TAKEN` (field `slug`), `409 ALREADY_SET_UP` |
| `GET /current` · `PATCH /current` | manageCompany | name, meta, timeZone, abn, `weeklyWageBudget`, `payroll: { periodStart, bank: { accountName, bsb, accountNumber, bankCode, apcaId } }` |
| `GET /staff` · `POST /staff` · `PATCH /staff/:id` | manageCompany | Invite `{ firstName, lastName, email, role }` (emails a choose-password link, 72 h). Patch `{ role?, isActive? }`; `400 LAST_ADMIN` |

`POST /api/outlets` (`{ name, code?, address?, state? }`) and `DELETE /api/outlets/:id` (`400 LAST_OUTLET`) — manageOutlets.

## Team — `/api/employees`

| Endpoint | Access | Notes |
| --- | --- | --- |
| `GET /team?inactive=true` | viewTeam | HR profiles. `payDetails` is null unless managePayDetails, and always masked (`bankAccount.last4`, `tfnLast3`) |
| `GET /:id/profile` | viewTeam | one profile |
| `POST /` | manageTeam | `{ firstName, lastName, outlet, position, employmentType, baseRate, email?, phone?, address?, dateOfBirth?, startDate?, emergencyContact?, workRights? }` → `201 { employee, login: { company, employeeId, pin } }` — the PIN is shown once |
| `PATCH /:id/details` | manageTeam | any of the above |
| `PUT /:id/pay-details` | managePayDetails | `{ bankAccount?: { accountName, bsb, accountNumber }, superFund?: { name, usi?, memberNumber? }, tfn?, taxFreeThreshold? }` — account number and TFN are AES-encrypted |
| `POST /:id/reset-pin` | manageTeam | `{ login }`, unlocks the account and signs out old sessions |
| `POST /:id/active` | manageTeam | `{ isActive }` |

## Leave — `/api/leave` (manageLeave)

`GET /?status=pending|approved|declined|cancelled|all` — each request has `balanceAfter` and an
`insight { tone, text }`. `GET /summary` — `{ pending, onLeaveThisWeek, lowBalances, liability, holidays }`.
`POST /:id/decide { approve, note? }` → `{ request, openedShifts }`; `409 INSUFFICIENT_BALANCE`.

## Payroll — `/api/payroll` (runPayroll)

| Endpoint | Notes |
| --- | --- |
| `GET /overview?from=` | `{ today, period, run, hours: { …, unapproved, unapprovedPeople }, periods }` |
| `GET /runs` | recent runs (no items) |
| `POST /runs { from }` | calculate (or recalculate) the draft. `409 HOURS_NOT_APPROVED`, `409 PAY_RUN_LOCKED`, `400 NOTHING_TO_PAY` |
| `DELETE /runs/:id` | discard a draft |
| `POST /runs/:id/approve` | lock: timesheets → processed, leave accrues, bonuses paid |
| `POST /runs/:id/aba` · `GET /runs/:id/aba` | generate · download the ABA file. `400 ABA_NOT_READY` lists what's missing |
| `POST /runs/:id/stp` | lodge (simulated by default) → `completed`, payslips published + emailed. `409 ABA_NOT_GENERATED` |
| `GET /payslips/:id` · `GET /payslips/:id/pdf` · `POST /payslips/:id/send` | payslip (item id), PDF, resend |

## Onboarding — `/api/onboarding` (manageTeam)

`GET /` · `GET /:id` · `POST /` (same body as `POST /api/employees`; → `{ onboarding, login }`) ·
`POST /start { employee }` · `PATCH /:id/tasks/:key { done }` (`400 AUTO_TASK` for tasks that tick
themselves) · `DELETE /:id`.

## Appraisals — `/api/appraisals` (manageAppraisals)

`GET /policy` (KPIs, bands) · `GET /` · `GET /:id` (with `history`) · `POST /{ employee, cycle }` ·
`PATCH /:id/scores { scores?, reviewerComment? }` · `POST /:id/sign` (`400 REVIEW_INCOMPLETE`) ·
`PUT /:id/pip { active, notes?, weeks? }` · `DELETE /:id`. Signed reviews are read-only (`409 REVIEW_SIGNED`).

## Reports — `/api/reports` (viewReports)

`GET /workforce-cost` (8 weeks: series, by outlet, period-over-period) · `GET /workforce-cost.csv` · `GET /workforce-cost.pdf`.

## Employee portal additions — `/api/me` (selfService)

`GET /leave` · `POST /leave { type, from, to, note? }` · `DELETE /leave/:id` (pending only) ·
`GET /payslips` · `GET /payslips/:id` · `GET /payslips/:id/pdf` (completed runs, own only) ·
`GET /pay-details` · `PUT /pay-details` (same body as HR) ·
`GET /appraisals` (reviewer scores hidden until signed) · `POST /appraisals/:id/self { scores, comment? }` ·
`POST /appraisals/:id/acknowledge`.

`GET /api/dashboard` now also returns `wageCost: { from, to, days[{ date, cost, planned }], total, budget }`.
