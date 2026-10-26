import type { ReactNode } from "react";
import { cn } from "~/lib/cn";

export interface WidgetCardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Top-right slot: a button, link or badge. */
  action?: ReactNode;
  children?: ReactNode;
  padding?: "md" | "lg";
  /** `danger` / `warning` add a coloured left edge, for alert panels. */
  accent?: "danger" | "warning";
  className?: string;
}

const PADDING = { md: "p-5", lg: "p-6" };
const ACCENT = { danger: "border-l-4 border-red-500", warning: "border-l-4 border-amber-500" };

/** Titled dashboard panel. Children are the body. */
export function WidgetCard({ title, subtitle, action, children, padding = "lg", accent, className }: WidgetCardProps) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-card bg-card shadow-card", PADDING[padding], accent && ACCENT[accent], className)}>
      {(title || action) && (
        <header className={cn("flex items-start justify-between gap-3", children != null && "mb-4")}>
          <div className="min-w-0">
            {title && <h2 className="type-card-title text-heading">{title}</h2>}
            {subtitle && <p className="mt-1 type-caption text-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
