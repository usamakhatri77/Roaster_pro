# Frontend documentation

| Doc | Read it when… |
| --- | --- |
| [theme.md](theme.md) | you need a colour, font size, radius or shadow — or want to re-skin |
| [components/basics.md](components/basics.md) | Icon, IconButton, TextLink, BrandLockup, Card, Spinner |
| [components/button.md](components/button.md) | Button and ButtonLink |
| [components/text-field.md](components/text-field.md) | text inputs |
| [components/controls.md](components/controls.md) | Checkbox, SegmentedControl, Stepper |
| [components/password-strength.md](components/password-strength.md) | the password meter |
| [components/feedback.md](components/feedback.md) | Alert, StatusMessage, IconTile |
| [components/data-display.md](components/data-display.md) | Avatar, Badge, StatCard, WidgetCard, Meter, Sparkline, DataTable, SearchField, DetailList, Slider |
| [components/charts.md](components/charts.md) | BarChart, LineChart, ProgressGauge |
| [components/overlays.md](components/overlays.md) | SelectField, Dialog, Toast |
| [components/navigation.md](components/navigation.md) | Sidebar |
| [workforce.md](workforce.md) | roster builder, timesheets, geofencing, employee portal — screens, flows, code map |
| [payroll-hr.md](payroll-hr.md) | workplace setup, team, leave, pay run, payslips, onboarding, appraisals, reports, settings |
| [forms.md](forms.md) | `useForm` + validation rules — how every form is built |
| [auth-flow.md](auth-flow.md) | sessions, guards, MFA, sign-up, recovery |
| [extending.md](extending.md) | step-by-step recipes |

**See it live:** run the app and open **`/ui`**. The page renders every component
with the real code, so it never drifts from these docs.

## Principles

1. **One source per decision.** Tokens live in `theme.css`, copy in `features/auth/content.ts`,
   URLs in `features/auth/paths.ts`, rules in `lib/validation.ts`, brand in `config/brand.ts`,
   permissions in `features/workforce/permissions.ts`, status labels in `features/workforce/labels.ts`,
   navigation in `features/workforce/nav.ts`. Workforce business rules live only in the API.
2. **Semantic over raw.** Use `text-heading`, `bg-card`, `border-line` in components — not
   `text-navy-500` — so a theme change is a one-file edit.
3. **Small components, composed.** Pages are thin: they arrange UI-kit pieces and feature
   components. No page contains its own button or input styles.
4. **`className` is for layout.** Pass margins, width, grid placement. Don't use it to
   re-colour a component — add a prop (variant/tone) instead. Tailwind can't guarantee which
   of two conflicting utilities wins.
