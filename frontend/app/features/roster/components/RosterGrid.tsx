import { useState, type DragEvent } from "react";
import { Avatar, Icon } from "~/components/ui";
import { useWorkforce, type Employee, type RosterResponse, type Shift } from "~/features/workforce";
import { cn } from "~/lib/cn";
import { WEEKDAYS, dateRange, weekdayOf } from "~/lib/dates";
import { hours } from "~/lib/format";
import { ShiftChip, type ShiftSeverity } from "./ShiftChip";

export interface RosterGridProps {
  roster: RosterResponse;
  editable: boolean;
  /** Drop a dragged shift (grid chip or open shift) onto a person + day. */
  onMove: (shiftId: string, employeeId: string, date: string) => void;
  onAdd: (employee: Employee, date: string) => void;
  onOpenShift: (shift: Shift) => void;
  onOpenEmployee?: (employee: Employee) => void;
}

const NAME_COL = 200;
const DAY_COL = 120;

/**
 * People × days grid. Shifts are draggable between cells; empty cells add a shift.
 * Respects the header's outlet filter: people from other outlets are hidden unless they work
 * there this period, and their shifts elsewhere are dimmed.
 */
export function RosterGrid({ roster, editable, onMove, onAdd, onOpenShift, onOpenEmployee }: RosterGridProps) {
  const { today, outletCode, outletFilter, matchesOutlet } = useWorkforce();
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const days = dateRange(roster.period.from, roster.period.days);

  const severity = new Map<string, ShiftSeverity>();
  const message = new Map<string, string>();
  for (const issue of roster.issues) {
    for (const id of issue.shiftIds) {
      if (severity.get(id) !== "error") severity.set(id, issue.severity);
      if (!message.has(id) || issue.severity === "error") message.set(id, issue.message);
    }
  }
  const overCap = new Set(roster.issues.filter((i) => i.code === "OVER_MAX_HOURS").map((i) => i.employee));

  const assigned = roster.shifts.filter((s) => s.employee);
  const people = roster.employees.filter((e) => outletFilter === "all" || e.outlet === outletFilter || assigned.some((s) => s.employee === e.id && matchesOutlet(s.outlet)));

  const dropProps = (key: string, employeeId: string, date: string) =>
    editable
      ? {
          onDragOver: (e: DragEvent) => {
            e.preventDefault();
            setDropTarget(key);
          },
          onDragLeave: () => setDropTarget((t) => (t === key ? null : t)),
          onDrop: (e: DragEvent) => {
            e.preventDefault();
            setDropTarget(null);
            const id = e.dataTransfer.getData("text/plain");
            if (id) onMove(id, employeeId, date);
          },
        }
      : {};

  return (
    <div className="overflow-x-auto rounded-card bg-card p-5 shadow-card">
      <div className="grid gap-2" style={{ gridTemplateColumns: `${NAME_COL}px repeat(${days.length}, minmax(${DAY_COL - 8}px, 1fr))`, minWidth: NAME_COL + days.length * DAY_COL }}>
        <div className="py-1 type-eyebrow text-muted">Team member</div>
        {days.map((d) => (
          <div key={d} className="py-1 text-center">
            <div className="type-eyebrow text-muted">{WEEKDAYS[weekdayOf(d)]}</div>
            <div className={cn("font-display text-md font-bold", d === today ? "text-brand-500" : "text-heading")}>{Number(d.slice(8))}</div>
          </div>
        ))}

        {people.map((emp) => {
          const mine = assigned.filter((s) => s.employee === emp.id);
          const total = mine.reduce((sum, s) => sum + s.paidHours, 0);
          return (
            <div key={emp.id} className="contents">
              <button
                type="button"
                disabled={!onOpenEmployee}
                onClick={() => onOpenEmployee?.(emp)}
                title={onOpenEmployee ? "Rostering settings" : undefined}
                className="flex min-h-[60px] items-center gap-2.5 rounded-md bg-gray-100 px-2.5 py-2 text-left enabled:cursor-pointer enabled:hover:bg-gray-200"
              >
                <Avatar name={emp.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate type-label font-bold text-heading">{emp.name}</span>
                  <span className="block truncate type-caption text-muted">
                    {emp.position || "—"}
                    {emp.minor && " · Under 18"}
                  </span>
                </span>
                <span className={cn("type-caption font-bold", overCap.has(emp.id) ? "text-red-500" : "text-muted")}>{hours(total)}</span>
              </button>

              {days.map((date) => {
                const key = `${emp.id}|${date}`;
                const cell = mine.filter((s) => s.date === date);
                return (
                  <div
                    key={key}
                    {...dropProps(key, emp.id, date)}
                    className={cn("group flex min-h-[60px] flex-col justify-center gap-1.5 rounded-md transition-colors", dropTarget === key && "bg-brand-50 outline-2 outline-dashed outline-brand-300")}
                  >
                    {cell.map((s) => (
                      <ShiftChip
                        key={s.id}
                        shift={s}
                        outletLabel={outletCode(s.outlet)}
                        severity={severity.get(s.id)}
                        title={message.get(s.id)}
                        muted={!matchesOutlet(s.outlet)}
                        draggable={editable}
                        onOpen={() => onOpenShift(s)}
                      />
                    ))}
                    {editable &&
                      (cell.length ? (
                        <button
                          type="button"
                          aria-label={`Add another shift for ${emp.name} on ${date}`}
                          onClick={() => onAdd(emp, date)}
                          className="hidden h-6 cursor-pointer items-center justify-center rounded-md text-gray-400 group-hover:flex hover:bg-gray-100 hover:text-brand-500"
                        >
                          <Icon name="add" size={16} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Add shift for ${emp.name} on ${date}`}
                          onClick={() => onAdd(emp, date)}
                          className="flex h-full min-h-[52px] w-full cursor-pointer items-center justify-center rounded-md border border-dashed border-line-field text-gray-400 hover:border-brand-300 hover:text-brand-500"
                        >
                          <Icon name="add" size={18} />
                        </button>
                      ))}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {!people.length && <p className="py-10 text-center type-body text-muted">No team members at this outlet.</p>}

      <div className="mt-4.5 flex flex-wrap items-center gap-5 border-t border-line pt-4">
        {editable && <span className="type-caption text-muted">Drag a shift to another day or person to reassign it.</span>}
        <Legend swatch="bg-brand-500" label="Assigned" />
        <Legend swatch="bg-red-500" label="Conflict" />
        <Legend swatch="bg-brand-500 ring-2 ring-amber-500" label="Warning" />
        <Legend swatch="bg-amber-500" label="Open shift" />
        <span className="flex items-center gap-1.5 type-caption text-body">
          <span className="relative size-3 rounded-[4px] bg-brand-500">
            <span className="absolute top-0.5 right-0.5 size-1 rounded-full bg-white" />
          </span>
          Not published
        </span>
      </div>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 type-caption text-body">
      <span className={cn("size-3 rounded-[4px]", swatch)} />
      {label}
    </span>
  );
}
