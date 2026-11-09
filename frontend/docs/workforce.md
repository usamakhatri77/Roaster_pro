# Workforce management (Modules 01–04)

The core of RosterPro: **rostering**, **time tracking**, the **employee portal** and
**geofencing**. Business rules live in the API (`backend/src/config/workforce.policy.js`);
the frontend displays what the API decides.

## Screens

| URL | Who | What |
| --- | --- | --- |
| `/dashboard` | staff | KPIs, "Needs your action", coverage by outlet, who's on shift now |
| `/roster` | staff (edit: admin, manager) | Roster builder — see below |
| `/timesheets` | staff (approve: admin, manager · process: admin, payroll) | Rostered vs actual, geofence alerts, overtime watch, CSV export |
| `/locations` | admin, manager | Each outlet's geofence and trusted networks |
| `/portal` | employees | Clock in/out (+ breaks), this week's hours, next shifts |
| `/portal/roster` | employees | Published shifts, swap / give away, open-shift marketplace, my requests |
| `/portal/timesheet` | employees | Hours per day with approval status |
| `/portal/leave` | employees | Leave balances, apply for leave, my requests (see [payroll-hr.md](payroll-hr.md)) |
| `/portal/pay` | employees | Payslips (+ PDF), bank / super / tax details |
| `/portal/me` | employees (avatar in the portal header) | Current performance review, availability & preferences, personal details, sign out |

After login, `homePathFor()` sends employees to `/portal` and everyone else to `/dashboard`.
`routes/staff-layout.tsx` and `routes/portal/layout.tsx` redirect people who land in the wrong one.

## How the roster works

- **Draft vs published.** Managers edit drafts. Staff only see the copy made at the last
  **Publish**, so editing a published week changes nothing for staff until it's published again.
  Unpublished shifts show a white dot; the toolbar badge counts the changes.
- **Compliance.** Every load returns `issues`. `error` issues (red: double-booking across
  outlets, under-18 finishing after 21:00, over the weekly cap, shift over 12 h) block
  publishing. `warning` issues (amber ring: outside availability, skill mismatch, short rest,
  under minimum hours) don't.
- **Drag and drop.** Drag a chip to another person/day, an open shift onto the grid to fill
  it, or a grid shift onto *Open shifts* to unassign it. Click a chip to edit; click an empty
  cell to add.
- **Auto-schedule** fills open shifts with people who pass every rule, are available and have
  the skill — preferring the home outlet, stated preferences and people with fewer hours.
- **Templates** save the current week/fortnight/month (4 weeks) and add it to any other period as drafts.
- **Requests** from the portal (swap, give away, pick up) appear on the roster page; approving
  applies the change to the draft *and* the published copy, after a rules check.
- Click a person's name to edit their rostering settings (home outlet, skills, min/max hours, rate).

## How time tracking works

1. The employee taps **Clock in**. The browser reads GPS once (`useGeolocation`).
2. The API finds their current shift (clock-in opens 30 min early), checks the geofence, and
   either creates an open entry or refuses with `OUTSIDE_GEOFENCE` / `LOCATION_UNVERIFIED`
   (and alerts managers).
3. Breaks are recorded with Start/End break. Missing required break time is deducted
   automatically.
4. **Clock out** is never blocked (only flagged when outside). The entry is priced into
   ordinary / evening / Saturday / Sunday / public-holiday / overtime hours and submitted.
5. Managers approve (or "Approve all clean" — skips flagged entries) or **Query** with a note
   (the employee is notified). Payroll then **Processes** approved entries for the pay run.

### Demo location

GPS on a laptop won't be at a Sydney outlet. In development, or when the build has
`VITE_DEMO_MODE=true`, the clock card shows a **"Demo: location"** picker to pretend to be on
site or 1.4 km away (`config/demo.ts`). Never enable it for a real workplace.

## Code map

```
features/workforce/   shared: types, api (workforceApi, portalApi, notificationsApi), permissions,
                      labels, nav, WorkforceProvider (outlets, time zone, outlet filter), usePeriod,
                      AppShell, PageHeader, NotificationBell, PeriodNavigator, Loadable
features/roster/      RosterGrid, ShiftChip, ShiftDialog, IssuesPanel, OpenShiftsCard,
                      RequestsCard, RosterSummaryCard, TemplatesDialog, EmployeeSettingsDialog
features/timesheets/  TimesheetTable, QueryDialog, OvertimeAlertsCard, GeofenceAlertsCard
features/locations/   OutletGeofenceCard
features/portal/      PortalLayout, PortalCard, ClockCard, WeekLoadCard, ShiftRow, RequestDialog,
                      AvailabilityForm, ProfileForm
hooks/                useQuery (load + reload), useAction (button actions → toasts),
                      useGeolocation (one-shot GPS), useNow (ticking clock)
lib/dates.ts          'YYYY-MM-DD' helpers in the workplace time zone (mirrors the API's time.js)
lib/format.ts         hours, money, distance, plural
```

### Conventions

- **Data loading:** `const q = useQuery(() => workforceApi.x(), [deps])` and render with
  `<Loadable query={q}>{(data) => …}</Loadable>` (spinner / error+retry / content). After a
  change, `await q.reload()`.
- **Buttons that call the API:** `const a = useAction(async () => …)`, `<Button loading={a.pending} onClick={() => a.run()}>`.
  Errors become toasts. Forms keep using `useForm` (field errors inline).
- **Permissions:** `can(user, "editRoster")` from `features/workforce/permissions.ts` only
  hides UI; the API enforces the same groups (`src/config/access.policy.js`).
- **Period in the URL:** `usePeriod()` keeps `?from=&days=` so views are shareable.
- **Outlet filter:** the header picker (`PageHeader outletPicker`) sets `outletFilter` in
  `WorkforceProvider`; screens use `matchesOutlet(id)`.
- **Labels and tones** for statuses live in `features/workforce/labels.ts` — never inline them.

## Related

Approved leave blocks roster slots: the employee's shifts in the range become open shifts and the
roster rules raise an `ON_LEAVE` error if someone puts them back. Payroll, HR and workplace setup
are in [payroll-hr.md](payroll-hr.md). Still not built: web push notifications (in-app only) and
employee MFA (employees log in with company + ID + PIN).
