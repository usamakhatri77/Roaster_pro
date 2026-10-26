import { Icon, Meter, WidgetCard } from "~/components/ui";
import type { GeoAlert, TimesheetSummary } from "~/features/workforce";
import { formatDay, timeIn } from "~/lib/dates";
import { distance, hours } from "~/lib/format";

const GEO_KIND: Record<GeoAlert["kind"], string> = {
  clock_in_blocked: "Clock-in blocked",
  clock_in_outside: "Clocked in outside",
  clock_out_outside: "Clocked out outside",
};

/** Employees whose worked + remaining rostered hours approach or pass their weekly cap. */
export function OvertimeAlertsCard({ alerts }: { alerts: TimesheetSummary["overtimeAlerts"] }) {
  return (
    <WidgetCard title="Overtime watch" subtitle="Projected hours this week (worked + still rostered)" padding="md" accent={alerts.length ? "warning" : undefined}>
      <ul className="flex flex-col gap-4">
        {alerts.map((a) => (
          <li key={a.employee.id}>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <span className="type-label font-bold text-heading">{a.employee.name}</span>
              <span className="type-caption text-muted">
                {hours(a.projectedHours)} / {a.capHours}h
              </span>
            </div>
            <Meter
              max={Math.max(a.capHours, a.projectedHours)}
              marker={a.capHours}
              label={a.alert ?? ""}
              segments={[
                { value: a.workedHours, className: a.projectedHours > a.capHours ? "bg-red-500" : "bg-brand-500", label: "Worked" },
                { value: a.remainingHours, className: "bg-brand-200", label: "Still rostered" },
              ]}
            />
          </li>
        ))}
        {!alerts.length && <li className="type-caption text-muted">Nobody is close to overtime this week.</li>}
      </ul>
    </WidgetCard>
  );
}

/** Recent clock events outside an outlet's geofence. */
export function GeofenceAlertsCard({ alerts, timeZone }: { alerts: GeoAlert[]; timeZone: string }) {
  return (
    <WidgetCard title="Geofence alerts" subtitle="Clock events away from the outlet" padding="md" accent={alerts.length ? "danger" : undefined}>
      <ul className="flex flex-col gap-3">
        {alerts.slice(0, 8).map((a) => (
          <li key={a.id} className="flex gap-2.5">
            <Icon name="gpp_maybe" size={20} filled className="mt-0.5 text-red-500" />
            <div className="min-w-0">
              <div className="type-label font-bold text-heading">{a.employee?.name}</div>
              <div className="type-caption text-body">
                {GEO_KIND[a.kind]} · {a.outlet?.name}
                {a.distanceM != null && ` · ${distance(a.distanceM)} away`}
              </div>
              <div className="type-caption text-muted">
                {formatDay(a.date)} {timeIn(a.at, timeZone)}
              </div>
            </div>
          </li>
        ))}
        {!alerts.length && <li className="type-caption text-muted">No alerts in this period.</li>}
      </ul>
    </WidgetCard>
  );
}
