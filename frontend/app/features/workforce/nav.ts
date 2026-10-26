import type { Permission } from "./permissions";

/** Staff app navigation. An item shows when the user has its permission. Add new screens here. */
export const STAFF_NAV: Array<{ to: string; label: string; icon: string; permission: Permission }> = [
  { to: "/dashboard", label: "Dashboard", icon: "dashboard", permission: "viewWorkforce" },
  { to: "/roster", label: "Roster builder", icon: "calendar_month", permission: "viewWorkforce" },
  { to: "/timesheets", label: "Timesheets", icon: "schedule", permission: "viewWorkforce" },
  { to: "/locations", label: "Locations", icon: "share_location", permission: "manageOutlets" },
];

/** Employee portal tabs. */
export const PORTAL_NAV = [
  { to: "/portal", label: "Today", icon: "fingerprint", end: true },
  { to: "/portal/roster", label: "Roster", icon: "calendar_month", end: false },
  { to: "/portal/timesheet", label: "Timesheet", icon: "schedule", end: false },
  { to: "/portal/me", label: "Me", icon: "person", end: false },
] as const;
