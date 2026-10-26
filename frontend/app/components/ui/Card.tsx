import type { HTMLAttributes } from "react";
import { cn } from "~/lib/cn";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: "sm" | "md" | "lg";
}

const PADDING = { sm: "p-4", md: "p-5", lg: "p-6" };

/** White surface with the design system's soft shadow and 20px radius. */
export function Card({ padding = "md", className, ...rest }: CardProps) {
  return <div className={cn("rounded-card bg-card shadow-card", PADDING[padding], className)} {...rest} />;
}
