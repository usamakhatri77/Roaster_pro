import type { ReactNode } from "react";
import { Alert } from "~/components/ui";

/** Demo credentials box from the design. Rendered in development builds only. */
export function DemoHint({ children }: { children: ReactNode }) {
  if (!import.meta.env.DEV) return null;
  return (
    <Alert tone="brand" icon="science">
      {children}
    </Alert>
  );
}
