# Payroll, HR and workplace setup (Modules 05–13)

Everything after the core workforce modules ([workforce.md](workforce.md)): the remaining screens of
the design (`RosterPro.dc.html` in the claude.ai/design project). Rules live in the API
(`backend/src/config/payroll.policy.js`, `hr.policy.js`); the frontend displays what the API decides.

## Screens

| URL | Who | What |
| --- | --- | --- |
| `/setup` | a business manager who signed up | Two steps: business (name, company identifier, time zone, ABN) → first outlet. Creates the workplace and makes them its **admin**. Staff without a workplace are sent here by `staff-layout.tsx`. |
| `/team` | all staff (edit: admin, HR · pay details: admin, HR, payroll) | Search + directory cards, employee profile, add employee (shows the portal login + one-time PIN), edit details, pay details, rostering settings, reset PIN, start onboarding / review, deactivate |
| `/leave` | admin, manager, HR | KPIs, requests to approve / decline (balance after + insight), leave liability at cost, public holidays |
| `/pay-run` | admin, payroll | 1 Verify hours → 2 Preview gross to net → 3 ABA file → 4 STP. Period in the URL (`?from=`) |
| `/payslips` | admin, payroll | Archive by run, Fair Work payslip, PDF, resend |
| `/onboarding` | admin, HR | New hire (adds them to the team), checklist, progress gauge, compliance checks, "ready for the first shift" |
| `/appraisals` | admin, HR | Weighted KPI sliders, sign-off, improvement plan, score history, review cycle |
| `/reports` | admin, HR, payroll | Wage cost · Overtime · By outlet · Super & tax (8 weeks), period-over-period, CSV and PDF |
| `/settings` | admin | Workplace details and weekly wage budget, payroll bank account + pay period start, outlets, staff accounts (invite by email, change role, deactivate) |
| `/portal/leave` | employees | Balances, apply, cancel pending |
| `/portal/pay` | employees | Payslips (+ PDF), bank / super / TFN |
| `/portal/me` | employees | Self-assessment and acknowledging a signed review (plus the existing profile forms) |

The dashboard also gained **Wage cost vs budget**: cumulative cost across the pay period (actual
from timesheets, then planned from the published roster) against `weeklyWageBudget × 2`.

Menus follow the design's roles (`features/workforce/nav.ts`): Outlet Manager — dashboard, roster,
timesheets, leave, team, locations. HR Admin — dashboard, leave, team, onboarding, appraisals,
reports. Payroll Officer — dashboard, timesheets, pay run, payslips, team, reports. Admin — all of
it plus settings.

## How the pay run works

1. **Verify hours.** Every timesheet in the fortnight must be approved. Unapproved ones block
   "Calculate" and are listed by name with a link to Timesheets.
2. **Preview.** The API prices each person: hours by award category × rate × multiplier, approved
   paid leave (+17.5% loading on annual leave), and a one-off performance bonus if a signed review
   qualifies. PAYG uses the ATO Schedule 1 formula; super is 12% of ordinary time earnings
   (overtime excluded). Recalculate as often as you like, or discard the draft.
3. **Approve** locks it: timesheets become *processed*, leave accrues (permanent staff only), bonuses
   are marked paid. Then **Generate ABA** builds the bank file (fails with a list if a payee or
   the workplace has no bank details) — download and upload it to the bank.
4. **Submit STP** builds the Phase 2 pay event. In the default `simulate` mode nothing is sent to
   the ATO and the screen says so; the run completes and payslips are published to the portal (and
   emailed to employees with an email address).

## How leave works

Employees pick a type and dates; the API works out the hours (rostered shift hours, otherwise a
7.6h weekday; public holidays skipped) and checks the balance. Managers / HR see the balance after
and an insight (shifts affected, others off, low balance). **Approve** deducts the balance and turns
the person's shifts in that range into open shifts (draft and published). Paid leave is paid by
the pay run whose fortnight contains each day.

## Onboarding

The checklist comes from `HR_POLICY.onboarding.tasks`. Tasks with `auto` tick themselves when
the data exists — TFN, super fund, bank account, verified work rights, first portal login, a
published shift on or after the start date — so HR only ticks the manual ones (offer letter,
food safety certificate).

## Code map

```
features/company/     api (setup, settings, staff), AU time zones / states, slugify
features/team/        api (TeamMember, PayDetails), EmployeeCard, ProfilePanel, EmployeeFormDialog,
                      PayDetailsDialog (shared by HR and the portal), LoginDetailsDialog
features/leave/       api (staff + portal), LeaveRequestRow, LeaveRequestForm
features/payroll/     api (staff + portal), PaySteps, PayRunTable, PayslipView (shared by staff and portal)
features/onboarding/  api
features/appraisals/  api (staff + portal, cycleFor)
features/reports/     api
features/portal/      MyReviewCard (new)
features/workforce/   RequirePermission — page guard: <RequirePermission permission="runPayroll">
components/ui/        BarChart, LineChart, ProgressGauge, SearchField, DetailList, Slider
lib/api.ts            API_BASE — also used for download links (CSV, PDF, ABA)
```

### Conventions (same as workforce)

- Pages wrap themselves in `<RequirePermission>`; the API enforces the same groups.
- Downloads are plain links: `<ButtonLink to={payrollApi.payslipPdfUrl(id)} reloadDocument download>` —
  the session cookie goes with them.
- Secrets never come back from the API: bank accounts show `•••• 1234`, TFNs `••• ••• 782`.
  Forms leave those fields empty and "blank = keep what's on file".
- Rating bands come from `GET /api/appraisals/policy`, not from frontend constants.
