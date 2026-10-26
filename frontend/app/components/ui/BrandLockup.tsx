import { BRAND } from "~/config/brand";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";

export interface BrandLockupProps {
  /** White-on-colour variant for gradient backgrounds. */
  onDark?: boolean;
  className?: string;
}

/** Logo tile + product name. Reads from config/brand.ts. */
export function BrandLockup({ onDark = false, className }: BrandLockupProps) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <span
        className={cn(
          "inline-flex size-10 items-center justify-center rounded-md",
          onDark ? "bg-white/18 text-white" : "bg-gradient-brand text-white shadow-brand-soft",
        )}
      >
        <Icon name={BRAND.icon} size={22} filled />
      </span>
      <span className={cn("font-display text-h3 font-extrabold tracking-tight", onDark ? "text-white" : "text-heading")}>{BRAND.name}</span>
    </span>
  );
}
