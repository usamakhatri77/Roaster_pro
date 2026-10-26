import { Icon } from "~/components/ui";
import type { Employee, RosterIssue } from "~/features/workforce";
import { plural } from "~/lib/format";

export interface IssuesPanelProps {
  issues: RosterIssue[];
  employees: Employee[];
  editable: boolean;
  onRemoveShift: (shiftId: string) => void;
  onEditShift: (shiftId: string) => void;
}

/** Codes where removing one shift is the obvious fix (the later of the two, for overlaps). */
const REMOVABLE = new Set(["OVERLAP", "MINOR_HOURS", "SHIFT_TOO_LONG"]);

/** Blocking conflicts (red, from the design) and non-blocking warnings (amber, collapsed). */
export function IssuesPanel({ issues, employees, editable, onRemoveShift, onEditShift }: IssuesPanelProps) {
  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning");
  const nameOf = (id: string) => employees.find((e) => e.id === id)?.name ?? "Someone";
  if (!issues.length) return null;

  const row = (issue: RosterIssue, tone: "red" | "amber") => {
    const target = issue.shiftIds.at(-1);
    return (
      <li key={issue.code + issue.employee + issue.shiftIds.join()} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3.5 py-2.5 ${tone === "red" ? "bg-red-100" : "bg-amber-100"}`}>
        <span className="min-w-[160px] type-label font-bold text-heading">{nameOf(issue.employee)}</span>
        <span className="flex-1 type-caption text-body">{issue.message}</span>
        {editable && target && (
          <button
            type="button"
            onClick={() => (REMOVABLE.has(issue.code) ? onRemoveShift(target) : onEditShift(target))}
            className="cursor-pointer type-label font-bold text-brand-500 hover:text-brand-600"
          >
            {REMOVABLE.has(issue.code) ? "Remove shift" : "Edit shift"}
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {errors.length > 0 && (
        <section className="rounded-card border-l-4 border-red-500 bg-card px-5 py-4 shadow-card">
          <div className="mb-2.5 flex flex-wrap items-center gap-2.5">
            <Icon name="error" size={20} filled className="text-red-500" />
            <h2 className="font-display text-md font-bold text-heading">{plural(errors.length, "compliance conflict")}</h2>
            <span className="type-caption text-muted">Publishing is blocked until these are resolved.</span>
          </div>
          <ul className="flex flex-col gap-2">{errors.map((i) => row(i, "red"))}</ul>
        </section>
      )}
      {warnings.length > 0 && (
        <details className="group rounded-card border-l-4 border-amber-500 bg-card px-5 py-4 shadow-card">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2.5">
            <Icon name="warning" size={20} filled className="text-amber-500" />
            <span className="font-display text-md font-bold text-heading">{plural(warnings.length, "warning")}</span>
            <span className="type-caption text-muted">Worth a look — these don't block publishing.</span>
            <Icon name="expand_more" size={20} className="ml-auto text-icon transition-transform group-open:rotate-180" />
          </summary>
          <ul className="mt-2.5 flex flex-col gap-2">{warnings.map((i) => row(i, "amber"))}</ul>
        </details>
      )}
    </div>
  );
}
