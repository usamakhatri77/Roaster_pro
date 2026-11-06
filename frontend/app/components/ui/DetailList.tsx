import type { ReactNode } from "react";
import { cn } from "~/lib/cn";

export interface DetailItem {
  label: ReactNode;
  value: ReactNode;
  /** Optional detail column between label and value (e.g. "7.5h @ $28.40"). */
  detail?: ReactNode;
  /** Colours the value: `danger` for deductions, `success` for net pay… */
  tone?: "danger" | "success" | "muted";
  /** Bold the label too (totals). */
  strong?: boolean;
}

export interface DetailListProps {
  items: DetailItem[];
  className?: string;
}

const TONE = { danger: "text-red-500", success: "text-green-500", muted: "text-body" };

/** Label / value rows with a hairline between them — profile fields, STP summary, payslip lines. */
export function DetailList({ items, className }: DetailListProps) {
  return (
    <dl className={cn("flex flex-col", className)}>
      {items.map((it, i) => (
        <div key={i} className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
          <dt className={cn("min-w-0 flex-1", it.strong ? "type-label font-bold text-heading" : "type-caption text-muted")}>{it.label}</dt>
          {it.detail != null && <dd className="w-28 shrink-0 text-right type-caption text-muted">{it.detail}</dd>}
          <dd className={cn("shrink-0 text-right font-display text-sm font-bold", it.tone ? TONE[it.tone] : "text-heading")}>{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
