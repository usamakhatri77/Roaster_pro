import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { useAuth } from "~/features/auth";
import { can, type Permission } from "../permissions";

/** Renders `children` only for users with `permission`; everyone else goes to the dashboard. */
export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { user } = useAuth();
  return can(user, permission) ? <>{children}</> : <Navigate replace to="/dashboard" />;
}
