import { cn } from "~/lib/cn";

export interface MeterSegment {
  value: number;
  /** Tailwind background class, e.g. "bg-brand-500". */
  className: string;
  label: string;
}

export interface MeterProps {
  /** Stacked segments, drawn left to right. */
  segments: MeterSegment[];
  /** Full-scale value. Defaults to the sum of the segments. */
  max?: number;
  /** Optional marker line (e.g. a target or cap), in the same units as `max`. */
  marker?: number;
  /** Accessible summary, e.g. "31 of 38 hours". */
  label: string;
  className?: string;
}

/** Horizontal bar with stacked segments and an optional target marker. */
export function Meter({ segments, max, marker, label, className }: MeterProps) {
  const total = max ?? segments.reduce((s, x) => s + x.value, 0);
  const pct = (v: number) => `${Math.min(100, Math.max(0, total ? (v / total) * 100 : 0))}%`;
  return (
    <div role="img" aria-label={label} className={cn("relative h-2.5 w-full overflow-hidden rounded-pill bg-gray-100", className)}>
      <div className="flex h-full">
        {segments.map((s) => (
          <span key={s.label} title={`${s.label}: ${s.value}`} className={cn("h-full first:rounded-l-pill last:rounded-r-pill", s.className)} style={{ width: pct(s.value) }} />
        ))}
      </div>
      {marker != null && <span className="absolute top-0 h-full w-0.5 bg-navy-700" style={{ left: pct(marker) }} />}
    </div>
  );
}
