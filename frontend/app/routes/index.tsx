import { Navigate } from "react-router";
import { FullPageSpinner } from "~/components/ui";
import { AUTH_PATHS, homePathFor, useAuth } from "~/features/auth";

export default function Index() {
  const { status, user } = useAuth();
  if (status === "loading") return <FullPageSpinner />;
  return <Navigate replace to={user ? homePathFor(user) : AUTH_PATHS.login} />;
}
