import type { ReactNode } from "react";
import { cn } from "~/lib/cn";

export interface ProgressGaugeProps {
  /** 0–100. */
  value: number;
  size?: number;
  thickness?: number;
  /** Big text under the arc. Defaults to "67%". */
  label?: ReactNode;
  /** Small text above the label. */
  caption?: ReactNode;
  className?: string;
}

/** Half-circle progress gauge from the design system (onboarding progress). */
export function ProgressGauge({ value, size = 180, thickness = 12, label, caption, className }: ProgressGaugeProps) {
  const v = Math.min(100, Math.max(0, value));
  const r = (size - thickness) / 2;
  const c = Math.PI * r;
  const d = `M${thickness / 2} ${size / 2} A${r} ${r} 0 0 1 ${size - thickness / 2} ${size / 2}`;
  return (
    <div className={cn("text-center", className)} style={{ width: size }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <svg width={size} height={size / 2 + thickness} viewBox={`0 0 ${size} ${size / 2 + thickness}`} aria-hidden="true">
        <path d={d} fill="none" stroke="var(--color-gray-200)" strokeWidth={thickness} strokeLinecap="round" />
        <path d={d} fill="none" stroke="var(--color-brand-500)" strokeWidth={thickness} strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} className="transition-[stroke-dasharray] duration-500" />
      </svg>
      {caption && <div className="type-caption text-muted">{caption}</div>}
      <div className="type-metric text-heading">{label ?? `${Math.round(v)}%`}</div>
    </div>
  );
}
