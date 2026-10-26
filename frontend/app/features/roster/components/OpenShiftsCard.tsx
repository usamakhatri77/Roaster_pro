import { useState } from "react";
import { WidgetCard } from "~/components/ui";
import { useWorkforce, type Shift } from "~/features/workforce";
import { cn } from "~/lib/cn";
import { formatDay } from "~/lib/dates";

export interface OpenShiftsCardProps {
  shifts: Shift[];
  editable: boolean;
  onOpen: (shift: Shift) => void;
  /** A grid shift dropped here becomes an open shift. */
  onUnassign: (shiftId: string) => void;
}

/** Unassigned shifts. Drag one onto the grid to fill it, or drop a grid shift here to open it up. */
export function OpenShiftsCard({ shifts, editable, onOpen, onUnassign }: OpenShiftsCardProps) {
  const { outletName, matchesOutlet } = useWorkforce();
  const [over, setOver] = useState(false);
  const visible = shifts.filter((s) => matchesOutlet(s.outlet));

  return (
    <WidgetCard title="Open shifts" subtitle={editable ? "Drag onto the grid to fill" : "Waiting for someone to pick them up"} padding="md">
      <ul
        className={cn("flex min-h-12 flex-col gap-2.5 rounded-md transition-colors", over && "bg-amber-100 outline-2 outline-dashed outline-amber-500")}
        onDragOver={(e) => {
          if (!editable) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const id = e.dataTransfer.getData("text/plain");
          if (id && !shifts.some((s) => s.id === id)) onUnassign(id);
        }}
      >
        {visible.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              draggable={editable}
              onDragStart={(e) => e.dataTransfer.setData("text/plain", s.id)}
              onClick={() => onOpen(s)}
              className={cn("w-full rounded-md border border-dashed border-amber-500 bg-amber-100 px-3.5 py-3 text-left", editable ? "cursor-grab" : "cursor-pointer")}
            >
              <span className="block font-display text-sm font-bold text-heading">
                {s.start} – {s.end}
              </span>
              <span className="block type-caption text-body">
                {formatDay(s.date)} · {outletName(s.outlet)}
              </span>
              {s.position && <span className="block type-caption text-muted">{s.position}</span>}
            </button>
          </li>
        ))}
        {!visible.length && <li className="type-caption text-muted">All shifts assigned.</li>}
      </ul>
    </WidgetCard>
  );
}
