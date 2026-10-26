# Authentication flow

## Moving parts

```
features/auth/
  api.ts            typed calls to /api/auth/*
  AuthProvider.tsx  user + status ("loading" | "authenticated" | "guest"), signIn/signOut
  components/guards RequireAuth (protected layout) · GuestOnly (sign-in pages layout)
  paths.ts          URLs, homePathFor(user), safeRedirect(), login notices
  content.ts        hero copy for the left panel
  components/       AuthLayout, StaffLoginForm, EmployeeLoginForm, MfaForm, EmailSentPanel, …
routes/auth/*.tsx   pages composing the above
```

**Session.** The API sets an **httpOnly cookie** (`rp_session`) holding a signed JWT.
JavaScript never sees the token. On boot, `AuthProvider` calls `GET /api/auth/me` to learn
who's signed in. In dev, Vite proxies `/api` to the API, so the cookie is same-origin.
In production, serve both behind one domain, or set `VITE_API_URL` and CORS/cookie settings
on the API.

**Guards** are layout routes in `routes.ts`:

- `RequireAuth` wraps app pages. Guests are sent to `/login?redirectTo=<where they were>`;
  after a sign-out, to `/login?notice=signed-out`.
- `GuestOnly` wraps sign-in pages. Once `signIn(user)` runs, it redirects to `redirectTo`
  (validated by `safeRedirect`, so only same-site paths) or `homePathFor(user)`. Pages
  therefore never navigate after signing in; they just call `signIn`.

## Staff sign-in (email + password + MFA)

```
StaffLoginForm ── POST /auth/login ──► { user }                    → signIn → redirect
                                   └─► { mfaRequired, challengeId,
                                         maskedEmail, resendAfter } → MfaForm
MfaForm ── POST /auth/mfa/verify { challengeId, code } ──► { user } → signIn → redirect
        ── POST /auth/mfa/resend { challengeId } ──► new challenge (30s cooldown)
```

- MFA is required for admin, HR, payroll and manager roles, or any user with `mfaEnabled`.
  The 6-digit code is **emailed** and valid for 10 minutes, with 5 attempts.
- "Keep me signed in" → 30-day persistent cookie; otherwise a 12-hour session cookie.
- `403 EMAIL_NOT_VERIFIED` → the error banner offers "Resend confirmation email".
- `429 ACCOUNT_LOCKED` after 5 wrong passwords (15-minute lock).
- An expired or exhausted challenge sends the user back to step 1 with a warning.

## Employee sign-in (company + employee ID + PIN)

```
EmployeeLoginForm ── GET /auth/companies/:slug (debounced, shows the ✓ company chip)
                  ── POST /auth/employee/login { company, employeeId, pin } ──► { user }
```

"Remember company on this device" stores **only** the company identifier and employee ID
in `localStorage` (never the PIN). "Forgot PIN?" explains that a manager resets PINs.

## Sign-up and email confirmation

```
/signup step 1 (name, email, password) → step 2 (address, phone, TFN, website, terms)
   POST /auth/register ──► 201 { email, resendAfter } → EmailSentPanel (resend: POST /auth/email/resend)
Email link → /verify-email?token=… ── POST /auth/email/verify ──► "Email confirmed" → /login?notice=verified
```

A server field error for a step-1 field (e.g. `409 EMAIL_TAKEN`) jumps back to step 1 with
the message under the field. The TFN is encrypted at rest (AES-256-GCM) by the API.

## Password recovery

```
/forgot-password ── POST /auth/password/forgot ──► always 200 (no account enumeration)
Email link → /reset-password?token=… ── POST /auth/password/reset ──► every session signed out
   → /login?notice=reset
```

Reset links are single-use and expire after 60 minutes. A bad or used token shows
"This link can't be used" with a "Request a new link" button.

## Login notices

`/login?notice=<key>` shows a banner. Keys are in `LOGIN_NOTICES` (`paths.ts`):
`verified`, `reset`, `signed-out`, `expired`. Build URLs with `loginUrl({ notice, redirectTo, email, as })`.

## Demo data

`npm run dev:memory` (API) seeds:

- Staff: `manager@harbourandco.com.au` / `RosterPro2026!`. The MFA code is printed in the API
  log, or appears in Mailpit when SMTP is configured.
- Employee: company `harbourco` · `EMP-1042` · PIN `246810`

The demo hint boxes on the login screen only render in development builds.
