import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";
import { FullPageSpinner } from "~/components/ui";
import { useAuth } from "../AuthProvider";
import { homePathFor, loginUrl, safeRedirect } from "../paths";

/**
 * Layout route: only signed-in users get through.
 * Visitors go to /login?redirectTo=…; after a sign-out they go to /login?notice=<reason>.
 */
export function RequireAuth() {
  const { status, endReason } = useAuth();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "guest") {
    const to = endReason ? loginUrl({ notice: endReason }) : loginUrl({ redirectTo: location.pathname + location.search });
    return <Navigate replace to={to} />;
  }
  return <Outlet />;
}

/** Layout route: signed-in users are sent on (to ?redirectTo or their home) instead of seeing sign-in pages. */
export function GuestOnly() {
  const { status, user } = useAuth();
  const [params] = useSearchParams();
  if (status === "loading") return <FullPageSpinner />;
  if (user) return <Navigate replace to={safeRedirect(params.get("redirectTo")) ?? homePathFor(user)} />;
  return <Outlet />;
}
