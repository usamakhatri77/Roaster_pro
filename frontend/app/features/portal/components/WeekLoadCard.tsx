import { Alert, Meter } from "~/components/ui";
import type { WeekLoad } from "~/features/workforce";
import { hours } from "~/lib/format";
import { PortalCard } from "./PortalLayout";

/** Hours worked this week, what's still rostered, and an overtime heads-up. */
export function WeekLoadCard({ week }: { week: WeekLoad }) {
  const over = week.projectedHours > week.capHours;
  return (
    <PortalCard title="This week" action={<span className="type-caption text-muted">{hours(week.projectedHours)} of {week.capHours}h</span>}>
      <Meter
        max={Math.max(week.capHours, week.projectedHours)}
        marker={week.capHours}
        label={`${week.workedHours} hours worked, ${week.remainingHours} still rostered, cap ${week.capHours}`}
        segments={[
          { value: week.workedHours, className: over ? "bg-red-500" : "bg-brand-500", label: "Worked" },
          { value: week.remainingHours, className: "bg-brand-200", label: "Still rostered" },
        ]}
      />
      <div className="mt-2 flex justify-between type-caption text-muted">
        <span>Worked {hours(week.workedHours)}</span>
        <span>Still rostered {hours(week.remainingHours)}</span>
      </div>
      {week.alert && (
        <Alert tone={over ? "danger" : "warning"} icon="more_time" className="mt-3">
          {week.alert}
        </Alert>
      )}
    </PortalCard>
  );
}
