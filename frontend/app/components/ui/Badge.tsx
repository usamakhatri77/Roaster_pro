import type { ReactNode } from "react";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";
import type { Tone } from "./tones";

export interface BadgeProps {
  tone?: Tone;
  /** Material Symbols name shown before the label. */
  icon?: string;
  /** `solid` = white text on the tone colour. */
  variant?: "soft" | "solid";
  children: ReactNode;
  className?: string;
}

const SOFT: Record<Tone, string> = {
  brand: "bg-brand-50 text-brand-500",
  success: "bg-green-100 text-green-600",
  danger: "bg-red-100 text-red-500",
  warning: "bg-amber-100 text-amber-700",
  neutral: "bg-gray-100 text-subtle",
};
const SOLID: Record<Tone, string> = {
  brand: "bg-brand-500 text-white",
  success: "bg-green-500 text-white",
  danger: "bg-red-500 text-white",
  warning: "bg-amber-500 text-navy-800",
  neutral: "bg-gray-600 text-white",
};

/** Small status pill: "Approved", "Draft", "On site"… */
export function Badge({ tone = "brand", icon, variant = "soft", children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-pill px-2.5 py-1 text-xs leading-4 font-bold whitespace-nowrap",
        variant === "solid" ? SOLID[tone] : SOFT[tone],
        className,
      )}
    >
      {icon && <Icon name={icon} size={16} filled className="-my-0.5" />}
      {children}
    </span>
  );
}
