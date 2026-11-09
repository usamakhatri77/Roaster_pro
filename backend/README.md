# RosterPro — API

Node 22 · **Fastify 5** · **MongoDB** (Mongoose) · email with **Nodemailer via fastify-mailer**.
Plain ES modules, no build step.

## Quick start

No MongoDB installed? Use the in-memory database with demo data:

```bash
npm install
npm run dev:memory     # http://localhost:4000 — data resets on restart
```

With a real MongoDB and a local mail catcher:

```bash
docker compose up -d   # MongoDB :27017 + Mailpit (SMTP :1025, inbox http://localhost:8025)
cp .env.example .env   # set JWT_SECRET, ENCRYPTION_KEY; SMTP_HOST=localhost for Mailpit
npm run seed           # demo company + accounts
npm run dev            # watch mode
```

| Script | |
| --- | --- |
| `npm run dev` | API with `--watch`, reads `.env` |
| `npm run dev:memory` | API + throwaway in-memory MongoDB + demo data |
| `npm start` | production start |
| `npm run seed` | upsert demo data into `MONGODB_URI` |
| `npm run demo:account -- <admin email>` | turn that admin's company into a Domain A demo (5 Brisbane outlets, 36 staff, rosters with conflicts, timesheets, geofence alerts, leave, pay runs). **Wipes** the company's workforce data; re-run just before a demo so the demo employee has a shift running now |
| `npm test` | integration tests (`node:test` + in-memory MongoDB) |

**Demo accounts:** manager `manager@…`, payroll `payroll@…`, HR `hr@…` and admin `owner@harbourandco.com.au`,
all `RosterPro2026!` (the MFA code is emailed: check the log or Mailpit) · employee company
`harbourco`, `EMP-1042` (Aisha — always has a shift running now), PIN `246810` (every demo
employee uses that PIN). The seed builds eight weeks of rosters and timesheets plus next week,
open shifts, a pending swap/claim, geofence alerts, three completed pay runs (through the real
payroll service), pending leave, a new hire mid-onboarding and reviews. It needs
`ENCRYPTION_KEY` (bank accounts and TFNs are encrypted). Re-running `npm run seed` resets the
demo company's data.

With `SMTP_HOST` empty, emails aren't sent; each one is written to the log with its text.

## Docs

- [docs/api.md](docs/api.md) — every endpoint, request, response and error code
- [docs/architecture.md](docs/architecture.md) — structure, plugins, security, workforce design, how to extend

## Configuration

All variables are validated at boot (`src/config/env.schema.js`). See `.env.example`.

| Variable | Default | |
| --- | --- | --- |
| `MONGODB_URI` | — (required) | |
| `JWT_SECRET` | — (required, ≥ 32 chars) | signs session cookies |
| `ENCRYPTION_KEY` | — (required, 64 hex) | AES-256 key for the TFN |
| `APP_URL` | `http://localhost:5173` | frontend URL used in email links |
| `CORS_ORIGIN` | `http://localhost:5173` | comma-separated |
| `SESSION_COOKIE` | `rp_session` | |
| `COOKIE_SECURE` | `false` | set `true` behind HTTPS |
| `SMTP_HOST/PORT/SECURE/USER/PASS` | empty / 587 / false | empty host → log only |
| `MAIL_FROM` | `RosterPro <no-reply@rosterpro.local>` | |
| `RATE_LIMIT_ENABLED` | `true` | |
| `TRUST_PROXY` | `false` | set `true` behind a proxy (Vercel, nginx) |
| `PORT` / `HOST` / `LOG_LEVEL` | `4000` / `0.0.0.0` / `info` | |

## Deploying (Vercel)

Vercel project: `roaster-pro-demo-api` → https://roaster-pro-demo-api.vercel.app

`api/index.js` wraps the Fastify app as one serverless function and `vercel.json` rewrites every
path to it. Set the variables above in the Vercel project (production values:
`NODE_ENV=production`, `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `APP_URL`/`CORS_ORIGIN` =
the frontend URL), then:

```bash
vercel deploy --prod
```

MongoDB Atlas must allow connections from anywhere (`0.0.0.0/0`) — Vercel has no fixed IPs.
The browser never calls this domain directly: the frontend proxies `/api/*` here.
