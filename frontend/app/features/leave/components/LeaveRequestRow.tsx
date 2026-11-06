import type { ReactNode } from "react";
import { Avatar, Badge } from "~/components/ui";
import { cn } from "~/lib/cn";
import { formatShortDate } from "~/lib/dates";
import { hours } from "~/lib/format";
import { LEAVE_STATUS, type LeaveRequest } from "../api";

/** "12 – 16 Oct 2026" / "16 Oct 2026". */
export const leaveDates = (r: Pick<LeaveRequest, "from" | "to">) => (r.from === r.to ? `${formatShortDate(r.from)} ${r.from.slice(0, 4)}` : `${formatShortDate(r.from)} – ${formatShortDate(r.to)} ${r.to.slice(0, 4)}`);

const INSIGHT = { danger: "text-red-500", warning: "text-amber-700", success: "text-green-600", brand: "text-brand-500", neutral: "text-muted" };

/**
 * One leave request. Staff see the person, balance-after and an insight; the portal shows just the
 * type and dates. `actions` replaces the status badge while the request is pending.
 */
export function LeaveRequestRow({ request: r, showPerson = true, actions }: { request: LeaveRequest; showPerson?: boolean; actions?: ReactNode }) {
  const status = LEAVE_STATUS[r.status];
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-md bg-sunken px-4 py-3.5">
      {showPerson && <Avatar name={r.employee.name ?? "?"} size="sm" />}
      <div className="min-w-0 flex-1">
        <div className="type-label font-bold text-heading">{showPerson ? `${r.employee.name} · ${r.typeLabel}` : r.typeLabel}</div>
        <div className="type-caption text-muted">
          {leaveDates(r)} · {hours(r.hours)}
          {r.status === "pending" && r.balanceAfter != null && ` · balance after ${hours(r.balanceAfter)}`}
        </div>
        {r.note && <div className="type-caption text-body">“{r.note}”</div>}
        {r.insight && <div className={cn("mt-0.5 type-caption", INSIGHT[r.insight.tone])}>{r.insight.text}</div>}
        {r.managerNote && <div className="mt-0.5 type-caption text-muted">Manager: “{r.managerNote}”</div>}
      </div>
      {r.status === "pending" && actions ? <div className="flex gap-1.5">{actions}</div> : <Badge tone={status.tone}>{status.label}</Badge>}
    </div>
  );
}
