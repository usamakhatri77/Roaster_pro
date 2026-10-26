import type { ReactNode } from "react";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";
import { Sparkline } from "./Sparkline";

export interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  icon?: string;
  /** `brand` = gradient card with white text, for the one figure that matters most. */
  variant?: "plain" | "brand";
  /** Optional trend values drawn as a sparkline. */
  spark?: number[];
  /** Small line under the value, e.g. "3 need review". */
  hint?: ReactNode;
  className?: string;
}

/** KPI tile: icon, label, big value. */
export function StatCard({ label, value, icon, variant = "plain", spark, hint, className }: StatCardProps) {
  const onBrand = variant === "brand";
  return (
    <div className={cn("flex items-center gap-3.5 rounded-card px-5 py-[18px]", onBrand ? "bg-gradient-brand shadow-brand-soft" : "bg-card shadow-card", className)}>
      {icon && !onBrand && (
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-500">
          <Icon name={icon} size={22} filled />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className={cn("type-caption", onBrand ? "text-white/85" : "text-muted")}>{label}</div>
        <div className={cn("font-display text-h3 font-bold leading-tight", onBrand ? "text-white" : "text-heading")}>{value}</div>
        {hint && <div className={cn("type-caption", onBrand ? "text-white/80" : "text-muted")}>{hint}</div>}
      </div>
      {spark && <Sparkline data={spark} color={onBrand ? "rgb(255 255 255 / 0.9)" : undefined} />}
    </div>
  );
}
