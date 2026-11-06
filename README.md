# RosterPro

| Folder | Stack |
| --- | --- |
| [`frontend`](frontend) | React 19 · React Router 8 (SPA) · Tailwind v4 — UI kit, auth, roster, timesheets, geofencing, employee portal, team, leave, pay run, payslips, onboarding, appraisals, reports |
| [`backend`](backend) | Node 22 · Fastify 5 · MongoDB/Mongoose · Nodemailer (fastify-mailer) |

One repo, two apps — each keeps its own `package.json`, docs and Vercel project.

```
dashboard/
├── backend/    API (Vercel project: roaster-pro-demo-api)
├── frontend/   SPA (Vercel project: roaster-pro-demo)
└── package.json  convenience scripts that run both
```

## Run everything locally

```bash
npm run setup   # installs backend + frontend
npm run dev     # API on :4000 (in-memory DB + demo data) and web on :5173
```

Or one at a time: `npm run dev:api` / `npm run dev:web`. Also `npm test` (API tests),
`npm run typecheck` and `npm run build` (frontend).

Open http://localhost:5173 and log in as `manager@harbourandco.com.au` / `RosterPro2026!`
(the MFA code is printed in the API log) for the roster builder, timesheets and locations, or as
employee `harbourco` / `EMP-1042` / `246810` for the portal (clock in with the "Demo: location"
picker set to the outlet). Same password for `payroll@…` (pay run, payslips), `hr@…` (team,
onboarding, appraisals, leave) and `owner@…` (admin: everything plus Settings).
A new account from **Sign up** goes through `/setup` to create its own workplace.
The component gallery is at http://localhost:5173/ui.

Docs: [workforce modules](frontend/docs/workforce.md) · [payroll & HR](frontend/docs/payroll-hr.md) · [frontend](frontend/docs/README.md) · [API](backend/docs/api.md) · [backend architecture](backend/docs/architecture.md)
