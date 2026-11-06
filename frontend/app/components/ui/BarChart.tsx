import { cn } from "~/lib/cn";

export interface BarChartProps {
  data: number[];
  /** One label per bar, shown underneath. */
  labels?: string[];
  /** Plot height in px (labels sit below it). */
  height?: number;
  /** Index of the bar drawn in the brand colour; the rest are grey. */
  highlight?: number;
  /** A dashed target line, in the same units as `data`. */
  target?: number;
  targetLabel?: string;
  /** `duo` stacks `secondary` (cyan) under the main value (brand) — e.g. ordinary vs penalty. */
  variant?: "solid" | "duo";
  /** For `duo`: the lower part of each bar. */
  secondary?: number[];
  /** Formats values for the hover title and the screen-reader summary. */
  format?: (v: number) => string;
  /** Accessible summary of what the chart shows. */
  label: string;
  className?: string;
}

/** Vertical bars from the design system — weekly cost, coverage by outlet, score history. */
export function BarChart({ data, labels = [], height = 200, highlight, target, targetLabel, variant = "solid", secondary, format = String, label, className }: BarChartProps) {
  const totals = data.map((v, i) => v + (variant === "duo" ? (secondary?.[i] ?? 0) : 0));
  const max = Math.max(...totals, target ?? 0) || 1;
  return (
    <figure className={cn("m-0", className)}>
      <div role="img" aria-label={`${label}: ${data.map((v, i) => `${labels[i] ?? i + 1} ${format(totals[i])}`).join(", ")}`} className="relative flex items-end gap-2.5" style={{ height }}>
        {target != null && (
          <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ bottom: (target / max) * height }}>
            <div className="flex-1 border-t-2 border-dashed border-brand-400" />
            {targetLabel && <span className="ml-2 type-caption font-bold text-brand-500">{targetLabel}</span>}
          </div>
        )}
        {data.map((v, i) => {
          const on = highlight === i;
          const h = Math.max(totals[i] ? 6 : 2, (totals[i] / max) * height);
          const lower = variant === "duo" ? ((secondary?.[i] ?? 0) / (totals[i] || 1)) * 100 : 0;
          return (
            <div key={i} className="flex h-full min-w-0 flex-1 items-end" title={`${labels[i] ?? ""} ${format(totals[i])}`.trim()}>
              <div
                className={cn("w-full rounded-sm transition-[height] duration-300", variant === "duo" ? "" : on ? "bg-brand-500" : "bg-gray-200")}
                style={{
                  height: h,
                  ...(variant === "duo" && { background: `linear-gradient(0deg, var(--color-cyan-500) 0 ${lower}%, var(--color-brand-500) ${lower}% 100%)` }),
                }}
              />
            </div>
          );
        })}
      </div>
      {labels.length > 0 && (
        <div className="mt-2 flex gap-2.5">
          {labels.map((l, i) => (
            <span key={`${l}-${i}`} className={cn("min-w-0 flex-1 truncate text-center type-caption", highlight === i ? "font-bold text-heading" : "text-muted")}>
              {l}
            </span>
          ))}
        </div>
      )}
    </figure>
  );
}
