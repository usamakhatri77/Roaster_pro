import { Avatar, Badge, Button, DataTable, Icon, type Column } from "~/components/ui";
import { ENTRY_STATUS, hoursBreakdown, locationSummary, type TimeEntry } from "~/features/workforce";
import { cn } from "~/lib/cn";
import { formatDay } from "~/lib/dates";
import { hours, signedHours } from "~/lib/format";

export interface TimesheetTableProps {
  entries: TimeEntry[];
  canApprove: boolean;
  busyId: string | null;
  onApprove: (entry: TimeEntry) => void;
  onQuery: (entry: TimeEntry) => void;
}

const varianceTone = (v: number | null) => (v == null ? "text-muted" : v > 0.01 ? "text-amber-700" : v < -0.01 ? "text-red-500" : "text-green-500");

/** Rostered vs actual, per entry, with location verification and approve / query actions. */
export function TimesheetTable({ entries, canApprove, busyId, onApprove, onQuery }: TimesheetTableProps) {
  const columns: Column<TimeEntry>[] = [
    {
      key: "employee",
      header: "Employee",
      render: (e) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={e.employee.name ?? "?"} size="sm" />
          <div>
            <div className="type-label font-bold text-heading">{e.employee.name}</div>
            <div className="type-caption text-muted">{e.outlet.name}</div>
          </div>
        </div>
      ),
    },
    {
      key: "shift",
      header: "Shift",
      render: (e) => (
        <div>
          <div>
            {formatDay(e.date)} · {e.shift ? `${e.shift.start} – ${e.shift.end}` : <span className="text-amber-700">Unrostered</span>}
          </div>
          <div className="type-caption text-muted">
            In {e.clockIn.time}
            {e.clockOut ? ` · Out ${e.clockOut.time}` : " · still on the clock"}
            {e.flags.includes("late_start") && <span className="text-red-500"> · {e.startVarianceMinutes} min late</span>}
          </div>
        </div>
      ),
    },
    { key: "rostered", header: "Rostered", align: "right", render: (e) => <span className="type-label">{hours(e.rosteredHours, 2)}</span> },
    {
      key: "actual",
      header: "Actual",
      align: "right",
      render: (e) => (
        <div>
          <div className="type-label font-bold text-heading">{hours(e.paidHours, 2)}</div>
          {hoursBreakdown(e.hours) && <div className="type-caption text-muted">{hoursBreakdown(e.hours)}</div>}
        </div>
      ),
    },
    { key: "variance", header: "Variance", align: "right", render: (e) => <span className={cn("font-display text-sm font-bold", varianceTone(e.varianceHours))}>{signedHours(e.varianceHours)}</span> },
    {
      key: "location",
      header: "Location",
      render: (e) => {
        const loc = locationSummary(e);
        return (
          <span className={cn("inline-flex items-center gap-1.5 type-caption", loc.tone === "danger" ? "text-red-500" : "text-muted")}>
            <Icon name={loc.icon} size={16} filled />
            {loc.text}
          </span>
        );
      },
    },
    {
      key: "action",
      header: "Action",
      align: "right",
      render: (e) => {
        const pending = e.status === "submitted" || e.status === "queried";
        if (canApprove && pending) {
          return (
            <div className="inline-flex flex-col items-end gap-1">
              <div className="inline-flex gap-1.5">
                <Button size="sm" variant="subtle" tone="success" loading={busyId === e.id} onClick={() => onApprove(e)}>
                  Approve
                </Button>
                {e.status === "submitted" && (
                  <Button size="sm" variant="subtle" tone="danger" onClick={() => onQuery(e)}>
                    Query
                  </Button>
                )}
              </div>
              {e.status === "queried" && <span className="max-w-[220px] type-caption text-red-500">Queried: {e.managerNote}</span>}
            </div>
          );
        }
        const s = ENTRY_STATUS[e.status];
        return (
          <Badge tone={s.tone} icon={s.icon}>
            {s.label}
          </Badge>
        );
      },
    },
  ];

  return (
    <DataTable
      caption="Timesheets"
      columns={columns}
      rows={entries}
      rowKey={(e) => e.id}
      rowTone={(e) => (e.clean ? undefined : "danger")}
      minWidth={960}
      empty="No timesheets in this period."
    />
  );
}
