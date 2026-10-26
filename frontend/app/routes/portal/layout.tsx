import { Navigate, Outlet } from "react-router";
import { homePathFor, useAuth } from "~/features/auth";
import { PortalLayout } from "~/features/portal";
import { WorkforceProvider, can } from "~/features/workforce";

/** Employee-only frame. Staff are sent to their dashboard. */
export default function PortalRoute() {
  const { user } = useAuth();
  if (!user) return null;
  if (!can(user, "selfService")) return <Navigate replace to={homePathFor(user)} />;
  return (
    <WorkforceProvider>
      <PortalLayout>
        <Outlet />
      </PortalLayout>
    </WorkforceProvider>
  );
}
