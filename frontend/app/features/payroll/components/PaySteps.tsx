import { cn } from "~/lib/cn";

export interface PayStep {
  label: string;
  state: string;
  status: "done" | "current" | "waiting";
}

/** The four-step strip at the top of the pay run screen. */
export function PaySteps({ steps }: { steps: PayStep[] }) {
  return (
    <ol className="flex flex-wrap gap-3 rounded-card bg-card px-5 py-[18px] shadow-card">
      {steps.map((s, i) => (
        <li key={s.label} aria-current={s.status === "current" ? "step" : undefined} className={cn("flex min-w-[180px] flex-1 items-center gap-3 rounded-md px-3.5 py-3", s.status === "current" ? "bg-brand-50" : "bg-sunken")}>
          <span
            className={cn(
              "inline-flex size-[30px] shrink-0 items-center justify-center rounded-full font-display text-xs font-bold",
              s.status === "done" ? "bg-green-500 text-white" : s.status === "current" ? "bg-brand-500 text-white" : "bg-gray-300 text-muted",
            )}
          >
            {i + 1}
          </span>
          <div className="min-w-0">
            <div className={cn("type-label font-bold whitespace-nowrap", s.status === "current" ? "text-brand-500" : "text-heading")}>{s.label}</div>
            <div className="type-caption text-muted">{s.state}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}
