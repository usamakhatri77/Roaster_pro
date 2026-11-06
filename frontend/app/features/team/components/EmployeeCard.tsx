import { Avatar, Badge } from "~/components/ui";
import { EMPLOYMENT_LABELS, useWorkforce } from "~/features/workforce";
import { cn } from "~/lib/cn";
import { money } from "~/lib/format";
import type { TeamMember } from "../api";

/** A team directory tile from the design. Selected tiles get a brand ring. */
export function EmployeeCard({ employee: e, selected, onSelect }: { employee: TeamMember; selected: boolean; onSelect: () => void }) {
  const { outlets } = useWorkforce();
  const outlet = outlets.find((o) => o.id === e.outlet);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn("flex flex-col gap-3 rounded-card bg-card p-5 text-left shadow-card transition-shadow hover:shadow-float", selected && "ring-2 ring-brand-500", !e.isActive && "opacity-60")}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={e.name} />
        <div className="min-w-0">
          <div className="truncate type-label font-bold text-heading">{e.name}</div>
          <div className="truncate type-caption text-muted">{e.position || "—"}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {e.employmentType && <Badge tone="neutral">{EMPLOYMENT_LABELS[e.employmentType]}</Badge>}
        {outlet && <Badge tone="brand">{outlet.code}</Badge>}
        {!e.isActive && <Badge tone="danger">Inactive</Badge>}
      </div>
      <div className="flex justify-between type-caption text-muted">
        <span>{e.employeeId}</span>
        <span>{e.baseRate != null ? `${money(e.baseRate)}/h` : ""}</span>
      </div>
    </button>
  );
}
