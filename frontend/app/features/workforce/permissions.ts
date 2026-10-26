import type { Role, User } from "~/features/auth";

/**
 * Who may do what. Mirrors the API's src/config/access.policy.js — keep both in sync.
 * The API is the authority; the UI uses this only to hide actions people can't take.
 */
export const ACCESS = {
  viewWorkforce: ["admin", "manager", "hr", "payroll"],
  editRoster: ["admin", "manager"],
  approveTimesheets: ["admin", "manager"],
  processTimesheets: ["admin", "payroll"],
  manageOutlets: ["admin", "manager"],
  editEmployees: ["admin", "manager", "hr"],
  selfService: ["employee"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof ACCESS;

export const can = (user: User | null | undefined, permission: Permission) => Boolean(user && (ACCESS[permission] as readonly Role[]).includes(user.role));

export const ROLE_LABELS: Record<Role, string> = { admin: "Admin", hr: "HR Admin", payroll: "Payroll Officer", manager: "Outlet Manager", employee: "Employee" };
