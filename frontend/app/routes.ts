import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  index("routes/index.tsx"),

  // Login pages — logged-in users are redirected away.
  layout("routes/guest-layout.tsx", [
    route("login", "routes/auth/login.tsx"),
    route("signup", "routes/auth/signup.tsx"),
    route("forgot-password", "routes/auth/forgot-password.tsx"),
    route("forgot-pin", "routes/auth/forgot-pin.tsx"),
  ]),

  // Email links — work whether or not someone is logged in.
  route("verify-email", "routes/auth/verify-email.tsx"),
  route("reset-password", "routes/auth/reset-password.tsx"),

  // The app — requires a session.
  layout("routes/protected-layout.tsx", [
    // First run for a business manager who signed up: create the workplace.
    route("setup", "routes/setup.tsx"),
    // Staff (managers, HR, payroll): sidebar app.
    layout("routes/staff-layout.tsx", [
      route("dashboard", "routes/dashboard.tsx"),
      route("roster", "routes/roster.tsx"),
      route("timesheets", "routes/timesheets.tsx"),
      route("pay-run", "routes/pay-run.tsx"),
      route("payslips", "routes/payslips.tsx"),
      route("leave", "routes/leave.tsx"),
      route("team", "routes/team.tsx"),
      route("onboarding", "routes/onboarding.tsx"),
      route("appraisals", "routes/appraisals.tsx"),
      route("reports", "routes/reports.tsx"),
      route("locations", "routes/locations.tsx"),
      route("settings", "routes/settings.tsx"),
    ]),
    // Employees: mobile-first self-service portal.
    route("portal", "routes/portal/layout.tsx", [
      index("routes/portal/today.tsx"),
      route("roster", "routes/portal/roster.tsx"),
      route("timesheet", "routes/portal/timesheet.tsx"),
      route("leave", "routes/portal/leave.tsx"),
      route("pay", "routes/portal/pay.tsx"),
      route("me", "routes/portal/me.tsx"),
    ]),
  ]),

  // Living component documentation.
  route("ui", "routes/ui.tsx"),

  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
