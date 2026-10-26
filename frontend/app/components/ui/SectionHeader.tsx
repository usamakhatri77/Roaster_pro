import type { ReactNode } from "react";
import { cn } from "~/lib/cn";

export interface SectionHeaderProps {
  /** Small caps line above the title, e.g. "Step 1 of 2". */
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Heading level for the title. Defaults to h2. */
  as?: "h1" | "h2" | "h3";
  className?: string;
}

/** Eyebrow + title + description — the header of every form panel. */
export function SectionHeader({ eyebrow, title, description, as: Heading = "h2", className }: SectionHeaderProps) {
  return (
    <header className={className}>
      {eyebrow && <p className="type-eyebrow text-brand-500">{eyebrow}</p>}
      <Heading className={cn("type-title text-heading", Boolean(eyebrow) && "mt-1.5")}>{title}</Heading>
      {description && <div className="mt-1.5 type-body leading-relaxed text-body">{description}</div>}
    </header>
  );
}
