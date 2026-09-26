# RosterPro

| Folder | Stack |
| --- | --- |
| [`roaster-pro-fe`](roaster-pro-fe) | React 19 · React Router 8 (SPA) · Tailwind v4 — UI kit + auth screens |
| [`roaster-pro-be`](roaster-pro-be) | Node 22 · Fastify 5 · MongoDB/Mongoose · Nodemailer (fastify-mailer) |

## Run everything locally

```bash
# terminal 1 — API with an in-memory database and demo data
cd roaster-pro-be && npm install && npm run dev:memory

# terminal 2 — frontend (proxies /api to :4000)
cd roaster-pro-fe && npm install && npm run dev
```

Open http://localhost:5173 and sign in as `manager@harbourandco.com.au` / `RosterPro2026!`
(the MFA code is printed in terminal 1), or as employee `harbourco` / `EMP-1042` / `246810`.
The component gallery is at http://localhost:5173/ui.

Docs: [frontend](roaster-pro-fe/docs/README.md) · [API](roaster-pro-be/docs/api.md) · [backend architecture](roaster-pro-be/docs/architecture.md)
