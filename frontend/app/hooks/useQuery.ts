import { useCallback, useEffect, useRef, useState, type DependencyList } from "react";
import { ApiError } from "~/lib/api";

export interface QueryState<T> {
  data: T | undefined;
  error: ApiError | null;
  /** True during the first load and whenever `deps` change. Reloads keep showing the old data. */
  loading: boolean;
  /** Fetches again, keeping the current data on screen. Resolves when done. */
  reload: () => Promise<void>;
}

const toApiError = (e: unknown) => (e instanceof ApiError ? e : new ApiError(0, "ERROR", e instanceof Error ? e.message : "Something went wrong."));

/**
 * Loads data for a screen and re-loads when `deps` change. Stale responses (from old deps) are
 * ignored, so fast week-switching never shows the wrong week.
 *
 *   const roster = useQuery(() => rosterApi.get(from, days), [from, days]);
 *   if (roster.loading) return <Spinner />;
 *   await rosterApi.publish(...); await roster.reload();
 */
export function useQuery<T>(load: () => Promise<T>, deps: DependencyList): QueryState<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  loadRef.current = load;
  const requestId = useRef(0);

  const run = useCallback(async (showLoading: boolean) => {
    const id = ++requestId.current;
    if (showLoading) setLoading(true);
    try {
      const result = await loadRef.current();
      if (id === requestId.current) {
        setData(result);
        setError(null);
      }
    } catch (e) {
      if (id === requestId.current) setError(toApiError(e));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void run(true), deps);

  const reload = useCallback(() => run(false), [run]);
  return { data, error, loading, reload };
}
