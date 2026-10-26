import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { addDays, mondayOf } from "~/lib/dates";
import { useWorkforce } from "./WorkforceProvider";

const isIsoDate = (s: string | null): s is string => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));

/**
 * The period a screen shows, kept in the URL (`?from=2026-09-14&days=14`) so views can be shared
 * and survive a refresh. Always starts on a Monday; defaults to the current week.
 */
export function usePeriod(defaultDays = 7, allowed: number[] = [7, 14]) {
  const { today } = useWorkforce();
  const [params, setParams] = useSearchParams();
  const from = mondayOf(isIsoDate(params.get("from")) ? params.get("from")! : today);
  const requested = Number(params.get("days"));
  const days = allowed.includes(requested) ? requested : defaultDays;

  const setPeriod = useCallback(
    (nextFrom: string, nextDays: number) =>
      setParams(
        (p) => {
          p.set("from", mondayOf(nextFrom));
          p.set("days", String(nextDays));
          return p;
        },
        { replace: true },
      ),
    [setParams],
  );

  return { from, days, to: addDays(from, days - 1), setPeriod };
}
