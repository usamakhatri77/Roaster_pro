# RosterPro — Frontend

React 19 + React Router 8 (framework mode, SPA) + Tailwind CSS v4, built from the
**RosterPro** design (Nebula SaaS design system). Talks to the Fastify API in
[`../backend`](../backend).

## Quick start

```bash
npm install
cp .env.example .env         # optional — defaults work locally
npm run dev                  # http://localhost:5173
```

Start the API first (`cd ../backend && npm run dev:memory`). Vite forwards
`/api/*` to it, so the session cookie is first-party.

| Script              | What it does                          |
| ------------------- | ------------------------------------- |
| `npm run dev`       | Dev server with HMR                   |
| `npm run build`     | Production build → static files in `build/client/` |
| `npm start`         | Preview the production build on :3000 (proxies `/api`) |
| `npm run typecheck` | Generate route types and run `tsc`    |

> React Router 8 asks for Node **≥ 22.22**. Older 22.x versions still run it, but print a warning.

## Deploying

It's a static SPA. Serve `build/client/` from any static host, send unknown paths to
`index.html`, and put the API under the same domain at `/api`. The included `Dockerfile` does
exactly that with nginx:

```bash
docker build -t rosterpro-fe .
docker run -p 8080:80 -e API_UPSTREAM=http://host.docker.internal:4000 rosterpro-fe
```

**Vercel** — project `roaster-pro-demo` → https://roaster-pro-demo.vercel.app. `vercel.json`
serves `build/client/`, falls back to `index.html`, and proxies `/api/*` to the API project
(`roaster-pro-demo-api`), so the session cookie stays first-party. Deploy with
`vercel deploy --prod`.

## Pages

| URL                | What                                                    |
| ------------------ | ------------------------------------------------------- |
| `/login`           | Staff (email → password → MFA) or Employee (company → ID → PIN) |
| `/signup`          | Two-step registration → "check your inbox"              |
| `/verify-email`    | Target of the confirmation email                        |
| `/forgot-password` | Request a reset link                                    |
| `/reset-password`  | Target of the reset email                               |
| `/forgot-pin`      | How employees get a new PIN                             |
| `/dashboard`       | Staff dashboard: KPIs, actions, coverage, on shift now |
| `/roster`          | Roster builder (drag & drop, conflicts, auto-schedule, templates, publish) |
| `/timesheets`      | Timesheet approval, geofence alerts, overtime watch, CSV export |
| `/locations`       | Outlet geofences and trusted networks                  |
| `/portal/*`        | Employee portal: clock in/out, roster & swaps, timesheet, availability |
| `/ui`              | **Live UI kit** — every token and component             |

## Project layout

```
app/
  styles/theme.css        design tokens (the only place colours, type, radii… are defined)
  components/ui/          reusable UI kit — import from "~/components/ui"
  hooks/                  useForm, useCountdown, useDebouncedValue
  lib/                    api client, validation rules, cn, storage
  config/brand.ts         product name, logo icon, tagline
  features/auth/          everything auth: API calls, provider, guards, forms, copy
  features/workforce/     shared workforce code: API, types, permissions, app shell, providers
  features/roster|timesheets|locations|portal/   screen-specific components
  routes/                 thin route modules that compose the above
  routes.ts               route table
docs/                     documentation (start at docs/README.md)
```

## Documentation

- [docs/README.md](docs/README.md) — index
- [docs/theme.md](docs/theme.md) — tokens, typography presets, re-skinning
- [docs/components/](docs/components) — one page per component group
- [docs/auth-flow.md](docs/auth-flow.md) — how authentication works end to end
- [docs/workforce.md](docs/workforce.md) — roster, time tracking, geofencing, employee portal
- [docs/extending.md](docs/extending.md) — recipes: new page, new field rule, new component
