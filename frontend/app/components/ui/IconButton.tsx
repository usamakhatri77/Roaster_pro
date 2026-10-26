import type { ButtonHTMLAttributes } from "react";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string;
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  size?: "sm" | "md" | "lg";
  variant?: "ghost" | "subtle" | "primary";
}

const SIZES = { sm: { box: "size-8", icon: 18 }, md: { box: "size-10", icon: 20 }, lg: { box: "size-12", icon: 22 } };
const VARIANTS = {
  ghost: "text-icon hover:bg-gray-100",
  subtle: "bg-brand-50 text-brand-500 hover:bg-brand-100",
  primary: "bg-brand-500 text-white hover:bg-brand-600 hover:shadow-brand",
};

export function IconButton({ icon, label, size = "md", variant = "ghost", className, type = "button", ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60",
        SIZES[size].box,
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={SIZES[size].icon} />
    </button>
  );
}
