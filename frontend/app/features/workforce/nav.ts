import type { Permission } from "./permissions";

/**
 * Staff app navigation, in the design's order. An item shows when the user has its permission,
 * so each role gets its own menu (Outlet Manager: roster, timesheets, leave, team; HR: team,
 * onboarding, appraisals, leave, reports; Payroll: timesheets, pay run, payslips, reports).
 * Add new screens here.
 */
export const STAFF_NAV: Array<{ to: string; label: string; icon: string; permission: Permission }> = [
  { to: "/dashboard", label: "Dashboard", icon: "dashboard", permission: "viewWorkforce" },
  { to: "/roster", label: "Roster builder", icon: "calendar_month", permission: "rosterMenu" },
  { to: "/timesheets", label: "Timesheets", icon: "schedule", permission: "timesheetsMenu" },
  { to: "/pay-run", label: "Pay run", icon: "payments", permission: "runPayroll" },
  { to: "/payslips", label: "Payslips", icon: "receipt_long", permission: "runPayroll" },
  { to: "/leave", label: "Leave", icon: "beach_access", permission: "manageLeave" },
  { to: "/team", label: "Team", icon: "groups", permission: "viewTeam" },
  { to: "/onboarding", label: "Onboarding", icon: "how_to_reg", permission: "manageTeam" },
  { to: "/appraisals", label: "Appraisals", icon: "workspace_premium", permission: "manageAppraisals" },
  { to: "/reports", label: "Reports", icon: "insights", permission: "viewReports" },
  { to: "/locations", label: "Locations", icon: "share_location", permission: "manageOutlets" },
  { to: "/settings", label: "Settings", icon: "settings", permission: "manageCompany" },
];

/** Employee portal tabs. "Me" lives behind the avatar in the portal header. */
export const PORTAL_NAV = [
  { to: "/portal", label: "Today", icon: "fingerprint", end: true },
  { to: "/portal/roster", label: "Roster", icon: "calendar_month", end: false },
  { to: "/portal/timesheet", label: "Timesheet", icon: "schedule", end: false },
  { to: "/portal/leave", label: "Leave", icon: "beach_access", end: false },
  { to: "/portal/pay", label: "Pay", icon: "receipt_long", end: false },
] as const;

/** The portal's profile page (not a tab). */
export const PORTAL_ME = { to: "/portal/me", label: "Me", icon: "person" } as const;
