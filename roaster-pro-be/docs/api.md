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
| `EMAIL_NOT_VERIFIED` | 403 | sign-in before confirming email |
| `FORBIDDEN` | 403 | role not allowed |
| `COMPANY_NOT_FOUND` | 404 | unknown company identifier |
| `EMAIL_TAKEN` | 409 | registration with an existing email |
| `ACCOUNT_LOCKED` | 429 | 5 failed sign-ins → locked for 15 minutes |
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
`{ "company": "harbourco", "employeeId": "EMP-1042", "pin": "246810", "remember": false }` → `{ "user": User }` and the cookie is set.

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
