import type { ReactNode } from "react";
import { Alert } from "~/components/ui";
import type { ApiError } from "~/lib/api";

/** Banner for a server error that isn't tied to one field. Renders nothing when `error` is null. */
export function FormError({ error, action }: { error: ApiError | null; action?: ReactNode }) {
  if (!error) return null;
  return (
    <Alert tone="danger" action={action}>
      {error.message}
    </Alert>
  );
}
