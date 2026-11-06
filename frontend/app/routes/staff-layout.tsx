import { Navigate, Outlet } from "react-router";
import { homePathFor, useAuth } from "~/features/auth";
import { AppShell, WorkforceProvider, can } from "~/features/workforce";

/** Staff-only frame. Employees go to their portal; accounts without a workplace go to /setup. */
export default function StaffLayout() {
  const { user } = useAuth();
  if (!user) return null;
  if (!can(user, "viewWorkforce")) return <Navigate replace to={homePathFor(user)} />;

  // A business manager who signed up has no workplace until they set one up.
  if (!user.company) return <Navigate replace to="/setup" />;

  return (
    <WorkforceProvider>
      <AppShell>
        <Outlet />
      </AppShell>
    </WorkforceProvider>
  );
}
