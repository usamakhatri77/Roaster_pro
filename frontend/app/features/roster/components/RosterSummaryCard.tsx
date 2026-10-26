import { WidgetCard } from "~/components/ui";
import type { RosterSummary } from "~/features/workforce";
import { cn } from "~/lib/cn";
import { hours, money0 } from "~/lib/format";

/** "Week summary" from the design: shifts, hours, wage cost, cap breaches, publish state. */
export function RosterSummaryCard({ summary, title }: { summary: RosterSummary; title: string }) {
  const rows = [
    { label: "Shifts", value: String(summary.shiftCount) },
    { label: "Rostered hours", value: hours(summary.hours) },
    { label: "Est. wage cost", value: money0(summary.wageCost) },
    { label: "Over weekly cap", value: String(summary.overCap), tone: summary.overCap ? "text-red-500" : undefined },
    { label: "Unpublished changes", value: String(summary.unpublishedChanges), tone: summary.unpublishedChanges ? "text-amber-700" : undefined },
    { label: "Break compliance", value: "Automatic", tone: "text-green-500" },
  ];
  return (
    <WidgetCard title={title} padding="md">
      <dl className="flex flex-col gap-3">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3">
            <dt className="type-label text-muted">{r.label}</dt>
            <dd className={cn("font-display text-md font-bold", r.tone ?? "text-heading")}>{r.value}</dd>
          </div>
        ))}
      </dl>
    </WidgetCard>
  );
}
