# Extending — recipes

## Add a protected page

1. Create `app/routes/timesheets.tsx`:
   ```tsx
   import { pageTitle } from "~/config/brand";
   export const meta = () => [{ title: pageTitle("Timesheets") }];
   export default function Timesheets() { /* compose ~/components/ui */ }
   ```
2. Register it inside the protected layout in `app/routes.ts`:
   ```ts
   layout("routes/protected-layout.tsx", [route("dashboard", …), route("timesheets", "routes/timesheets.tsx")]),
   ```
Guests are now redirected to `/login?redirectTo=/timesheets` and come back after signing in.

## Add a staff screen to the app shell

Staff pages go inside `routes/staff-layout.tsx` (sidebar, outlet picker, `WorkforceProvider`):
1. Register it in `app/routes.ts` next to `roster`.
2. Add a menu entry to `STAFF_NAV` in `features/workforce/nav.ts` with the permission it needs.
3. Start the page with `<PageHeader title="…" outletPicker />` and load data with
   `useQuery` + `<Loadable>` (see [workforce.md](workforce.md#conventions)).

## Restrict a page to roles

```tsx
const { user } = useAuth();
if (user?.role === "employee") return <Navigate to="/dashboard" replace />;
```
For many pages, make a `RequireRole` layout next to `RequireAuth` in `features/auth/components/guards.tsx`.

## Send users somewhere different after sign-in

Edit `homePathFor(user)` in `features/auth/paths.ts`, e.g. employees → `/portal`.

## Call a new API endpoint

```ts
// features/<feature>/api.ts
import { api } from "~/lib/api";
export const rosterApi = { list: () => api.get<{ rosters: Roster[] }>("/rosters") };
```
Errors throw `ApiError { status, code, message, fields }`. Inside `form.handleSubmit` they are
displayed automatically.

## Add a validation rule

Add a factory to `lib/validation.ts` that returns `(value, values) => string | undefined`.
If the API enforces it too, mirror it in `backend/src/lib/validators.js`.

## Add a UI component

1. `app/components/ui/Thing.tsx`: typed props, semantic tokens, `className` for layout only.
2. Export it from `app/components/ui/index.ts`.
3. Show it on `/ui` (`routes/ui.tsx`) and document it under `docs/components/`.

## Change copy, brand or policy

| What | Where |
| --- | --- |
| Product name, logo icon, tagline | `app/config/brand.ts` |
| Hero text on auth screens | `app/features/auth/content.ts` |
| Password rules | `app/lib/validation.ts` **and** API `src/lib/validators.js` |
| Lockout, MFA roles, token lifetimes | API `src/config/auth.policy.js` |
| Roster rules, breaks, pay rates, geofence radius | API `src/config/workforce.policy.js` |
| Who can do what (roles) | API `src/config/access.policy.js` **and** `app/features/workforce/permissions.ts` |
| Email wording | API `src/modules/mail/templates/index.js` |
