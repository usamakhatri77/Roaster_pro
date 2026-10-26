import { Badge } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { PortalCard } from "~/features/portal";
import { ENTRY_STATUS, Loadable, PeriodNavigator, hoursBreakdown, portalApi, usePeriod } from "~/features/workforce";
import { useQuery } from "~/hooks/useQuery";
import { WEEKDAYS, weekdayOf } from "~/lib/dates";
import { hours } from "~/lib/format";

export const meta = () => [{ title: pageTitle("My timesheet") }];

/** Clocked hours per day with approval status; queried entries show the manager's question. */
export default function PortalTimesheet() {
  const { from, to, days, setPeriod } = usePeriod(14);
  const data = useQuery(() => portalApi.timesheets(from, to), [from, to]);

  return (
    <>
      <PortalCard>
        <PeriodNavigator from={from} days={days} onChange={setPeriod} lengths={[7, 14]} />
      </PortalCard>
      <PortalCard title="Your timesheet">
        <Loadable query={data}>
          {({ entries, totals }) => (
            <>
              {entries.map((t) => {
                const s = ENTRY_STATUS[t.status];
                return (
                  <div key={t.id} className="border-b border-line py-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-11 shrink-0 text-center">
                        <div className="type-caption text-muted">{WEEKDAYS[weekdayOf(t.date)]}</div>
                        <div className="font-display text-md font-bold text-heading">{Number(t.date.slice(8))}</div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="type-label font-bold text-heading">
                          {t.clockIn.time} – {t.clockOut?.time ?? "now"}
                        </div>
                        <div className="truncate type-caption text-muted">
                          {t.status === "open" ? "In progress" : hours(t.paidHours)}
                          {t.outlet.name && ` · ${t.outlet.name}`}
                          {hoursBreakdown(t.hours) && ` · ${hoursBreakdown(t.hours)}`}
                        </div>
                      </div>
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </div>
                    {t.status === "queried" && t.managerNote && <p className="mt-1.5 pl-14 type-caption text-red-500">Manager: “{t.managerNote}”</p>}
                  </div>
                );
              })}
              {!entries.length && <p className="type-caption text-muted">No hours recorded in this period.</p>}
              <div className="flex justify-between pt-3 type-label font-bold text-heading">
                <span>Total paid hours</span>
                <span>{hours(totals.paidHours)}</span>
              </div>
            </>
          )}
        </Loadable>
      </PortalCard>
    </>
  );
}
