import type { Role, User } from "~/features/auth";

/**
 * Who may do what. Mirrors the API's src/config/access.policy.js — keep both in sync.
 * The API is the authority; the UI uses this only to hide actions people can't take.
 */
export const ACCESS = {
  // Workforce (Modules 01–04)
  viewWorkforce: ["admin", "manager", "hr", "payroll"],
  editRoster: ["admin", "manager"],
  approveTimesheets: ["admin", "manager"],
  processTimesheets: ["admin", "payroll"],
  manageOutlets: ["admin", "manager"],
  editEmployees: ["admin", "manager", "hr"],
  selfService: ["employee"],
  // Team & HR
  viewTeam: ["admin", "manager", "hr", "payroll"],
  manageTeam: ["admin", "hr"],
  managePayDetails: ["admin", "hr", "payroll"],
  manageLeave: ["admin", "manager", "hr"],
  manageAppraisals: ["admin", "hr"],
  // Payroll & reporting
  runPayroll: ["admin", "payroll"],
  viewReports: ["admin", "hr", "payroll"],
  // Workplace
  manageCompany: ["admin"],

  // UI-only: which staff see the roster and timesheet screens in the menu (the API lets every
  // staff role read them, e.g. HR looking at a roster from a profile).
  rosterMenu: ["admin", "manager"],
  timesheetsMenu: ["admin", "manager", "payroll"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof ACCESS;

export const can = (user: User | null | undefined, permission: Permission) => Boolean(user && (ACCESS[permission] as readonly Role[]).includes(user.role));

export const ROLE_LABELS: Record<Role, string> = { admin: "Admin", hr: "HR Admin", payroll: "Payroll Officer", manager: "Outlet Manager", employee: "Employee" };

/** Roles an admin can give staff accounts. */
export const STAFF_ROLES = ["admin", "manager", "hr", "payroll"] as const satisfies readonly Role[];
