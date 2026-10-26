import { cn } from "~/lib/cn";
import { Icon } from "./Icon";

export interface SpinnerProps {
  size?: number;
  className?: string;
  /** Announced to screen readers. */
  label?: string;
}

export function Spinner({ size = 20, className, label = "Loading" }: SpinnerProps) {
  return (
    <span role="status" className={cn("inline-flex", className)}>
      <Icon name="progress_activity" size={size} className="animate-spin" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Centred spinner that fills the viewport — for route-level loading. */
export function FullPageSpinner({ label }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-page text-brand-500">
      <Spinner size={32} label={label} />
    </div>
  );
}
