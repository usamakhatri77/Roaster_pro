import { Navigate, Outlet } from "react-router";
import { Button, StatusMessage } from "~/components/ui";
import { homePathFor, useAuth } from "~/features/auth";
import { AppShell, WorkforceProvider, can } from "~/features/workforce";

/** Staff-only frame. Employees go to their portal; accounts without a workplace get an explanation. */
export default function StaffLayout() {
  const { user, signOut } = useAuth();
  if (!user) return null;
  if (!can(user, "viewWorkforce")) return <Navigate replace to={homePathFor(user)} />;

  if (!user.company) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center px-4 py-16">
        <StatusMessage
          icon="domain_disabled"
          tone="warning"
          title="No workplace yet"
          description="Your account isn't linked to a workplace, so there's no roster or timesheets to show. Ask your RosterPro admin to add you to your company."
          actions={
            <Button variant="secondary" leftIcon="logout" onClick={() => void signOut()}>
              Sign out
            </Button>
          }
        />
      </main>
    );
  }

  return (
    <WorkforceProvider>
      <AppShell>
        <Outlet />
      </AppShell>
    </WorkforceProvider>
  );
}
