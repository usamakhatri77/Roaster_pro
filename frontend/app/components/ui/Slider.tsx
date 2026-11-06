import { useId, type ReactNode } from "react";
import { cn } from "~/lib/cn";

export interface SliderProps {
  label: ReactNode;
  /** Small line under the label, e.g. "Weighting 35% · self-rated 4/5". */
  hint?: ReactNode;
  value: number | null;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Right-hand readout. Defaults to "value/max". */
  display?: ReactNode;
  disabled?: boolean;
  error?: string;
  className?: string;
}

/** Labelled range input with a big readout — appraisal KPI scores. Empty (null) shows "—". */
export function Slider({ label, hint, value, onValueChange, min = 1, max = 5, step = 1, display, disabled, error, className }: SliderProps) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <label htmlFor={id} className="type-label font-bold text-heading">
            {label}
          </label>
          {hint && <div className="type-caption text-muted">{hint}</div>}
        </div>
        <div className="type-metric text-brand-500">{display ?? (value == null ? "—" : `${value}/${max}`)}</div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value ?? min}
        disabled={disabled}
        onChange={(e) => onValueChange(Number(e.target.value))}
        aria-invalid={Boolean(error) || undefined}
        className={cn("w-full accent-brand-500 disabled:opacity-60", value == null && "opacity-50")}
      />
      {error && <p className="type-caption text-red-500">{error}</p>}
    </div>
  );
}
