import type { ReactNode } from "react";
import { useWorkforce, type Shift } from "~/features/workforce";
import { WEEKDAYS, weekdayOf } from "~/lib/dates";
import { hours } from "~/lib/format";

/** A shift as a list row: day tile, times, outlet, and an optional right-hand slot (badge or actions). */
export function ShiftRow({ shift, aside, footer }: { shift: Shift; aside?: ReactNode; footer?: ReactNode }) {
  const { outletName, today } = useWorkforce();
  return (
    <div className="border-b border-line py-2.5 last:border-b-0">
      <div className="flex items-center gap-3">
        <div className="w-11 shrink-0 text-center">
          <div className="type-caption text-muted">{shift.date === today ? "Today" : WEEKDAYS[weekdayOf(shift.date)]}</div>
          <div className="font-display text-md font-bold text-heading">{Number(shift.date.slice(8))}</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="type-label font-bold text-heading">
            {shift.start} – {shift.end}
            {shift.type === "on_call" && <span className="font-normal text-muted"> · On call</span>}
          </div>
          <div className="truncate type-caption text-muted">
            {outletName(shift.outlet)}
            {shift.position && ` · ${shift.position}`} · {hours(shift.paidHours)} paid
          </div>
        </div>
        {aside}
      </div>
      {footer && <div className="mt-2 pl-14">{footer}</div>}
    </div>
  );
}
