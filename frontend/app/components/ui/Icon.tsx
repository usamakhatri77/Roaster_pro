import type { HTMLAttributes } from "react";
import { cn } from "~/lib/cn";

export interface IconProps extends HTMLAttributes<HTMLSpanElement> {
  /** Material Symbols Rounded name, e.g. "mail", "lock", "arrow_forward". */
  name: string;
  /** Pixel size. Defaults to 20. */
  size?: number;
  /** Filled glyph instead of outlined. */
  filled?: boolean;
}

/** Decorative icon. Hidden from screen readers — pair it with visible text or an aria-label. */
export function Icon({ name, size = 20, filled = false, className, style, ...rest }: IconProps) {
  return (
    <span
      aria-hidden="true"
      data-fill={filled ? "1" : undefined}
      className={cn("ms-icon shrink-0", className)}
      style={{ fontSize: size, ...style }}
      {...rest}
    >
      {name}
    </span>
  );
}
