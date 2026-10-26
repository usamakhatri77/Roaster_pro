import { Fragment } from "react";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";

export interface StepperProps {
  steps: string[];
  /** Zero-based index of the current step. */
  current: number;
  className?: string;
}

/** Horizontal progress for multi-step forms. On small screens only the current label shows. */
export function Stepper({ steps, current, className }: StepperProps) {
  return (
    <ol className={cn("flex items-center gap-3", className)} aria-label="Progress">
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <Fragment key={label}>
            {i > 0 && <li aria-hidden className={cn("h-0.5 min-w-4 flex-1 rounded-sm", i <= current ? "bg-brand-500" : "bg-gray-200")} />}
            <li className="flex items-center gap-2.5" aria-current={active ? "step" : undefined}>
              <span
                className={cn(
                  "inline-flex size-8 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold",
                  done || active ? "bg-brand-500 text-white" : "bg-gray-100 text-body",
                )}
              >
                {done ? <Icon name="check" size={18} /> : i + 1}
              </span>
              <span className={cn("type-label font-bold", active ? "text-heading" : "hidden text-body sm:inline")}>
                {label}
                {done && <span className="sr-only"> (completed)</span>}
              </span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
