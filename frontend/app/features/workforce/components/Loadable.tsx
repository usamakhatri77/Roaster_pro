import type { ReactNode } from "react";
import { Alert, Button, Spinner } from "~/components/ui";
import type { QueryState } from "~/hooks/useQuery";

export interface LoadableProps<T> {
  query: QueryState<T>;
  children: (data: T) => ReactNode;
  /** Shown while the first load runs. */
  fallback?: ReactNode;
}

/** Renders a spinner, an error with Retry, or the loaded data — so screens don't repeat the three states. */
export function Loadable<T>({ query, children, fallback }: LoadableProps<T>) {
  if (query.error && !query.data) {
    return (
      <Alert tone="danger" title="Couldn't load this" action={<Button size="sm" variant="secondary" onClick={() => void query.reload()}>Try again</Button>}>
        {query.error.message}
      </Alert>
    );
  }
  if (query.loading && !query.data) return <>{fallback ?? <div className="grid place-items-center py-16 text-brand-500"><Spinner size={28} /></div>}</>;
  return <>{query.data !== undefined && children(query.data)}</>;
}
