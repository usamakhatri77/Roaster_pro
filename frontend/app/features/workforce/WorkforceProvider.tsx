import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "~/features/auth";
import { useQuery } from "~/hooks/useQuery";
import { todayIn } from "~/lib/dates";
import { storage } from "~/lib/storage";
import { workforceApi } from "./api";
import type { Outlet } from "./types";

const FALLBACK_TIME_ZONE = "Australia/Sydney";
const OUTLET_FILTER_KEY = "rp.outletFilter";

interface WorkforceContextValue {
  /** The workplace's time zone — every date on screen is in it. */
  timeZone: string;
  /** Today's date there, 'YYYY-MM-DD'. */
  today: string;
  outlets: Outlet[];
  reloadOutlets: () => Promise<void>;
  outletName: (id: string | null | undefined) => string;
  outletCode: (id: string | null | undefined) => string;
  /** Outlet chosen in the header picker, or "all". Remembered per device. */
  outletFilter: string;
  setOutletFilter: (id: string) => void;
  /** True when a record at `outletId` passes the header filter. */
  matchesOutlet: (outletId: string | null | undefined) => boolean;
}

const WorkforceContext = createContext<WorkforceContextValue | null>(null);

/** Shared workplace data for every workforce screen (staff app and employee portal). */
export function WorkforceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const timeZone = user?.company?.timeZone ?? FALLBACK_TIME_ZONE;
  const outletsQuery = useQuery(() => workforceApi.outlets().then((r) => r.outlets), [user?.company?.id]);
  const [outletFilter, setFilter] = useState(() => storage.get(OUTLET_FILTER_KEY, "all"));

  const setOutletFilter = useCallback((id: string) => {
    setFilter(id);
    storage.set(OUTLET_FILTER_KEY, id);
  }, []);

  const value = useMemo<WorkforceContextValue>(() => {
    const outlets = outletsQuery.data ?? [];
    const byId = new Map(outlets.map((o) => [o.id, o]));
    // Forget a remembered outlet that no longer exists.
    const filter = outletFilter !== "all" && outlets.length && !byId.has(outletFilter) ? "all" : outletFilter;
    return {
      timeZone,
      today: todayIn(timeZone),
      outlets,
      reloadOutlets: outletsQuery.reload,
      outletName: (id) => (id ? (byId.get(id)?.name ?? "") : ""),
      outletCode: (id) => (id ? (byId.get(id)?.code ?? "") : ""),
      outletFilter: filter,
      setOutletFilter,
      matchesOutlet: (id) => filter === "all" || id === filter,
    };
  }, [outletsQuery.data, outletsQuery.reload, outletFilter, setOutletFilter, timeZone]);

  return <WorkforceContext.Provider value={value}>{children}</WorkforceContext.Provider>;
}

export function useWorkforce() {
  const ctx = useContext(WorkforceContext);
  if (!ctx) throw new Error("useWorkforce must be used inside <WorkforceProvider>");
  return ctx;
}
