import { cn } from "~/lib/cn";
import { Icon } from "./Icon";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group, e.g. "Sign in as". */
  label: string;
  className?: string;
}

/** Pill switch between a few modes (e.g. Staff / Employee). Arrow keys move between options. */
export function SegmentedControl<T extends string>({ options, value, onChange, label, className }: SegmentedControlProps<T>) {
  const move = (delta: number) => {
    const i = options.findIndex((o) => o.value === value);
    onChange(options[(i + delta + options.length) % options.length].value);
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("grid auto-cols-fr grid-flow-col gap-1 rounded-pill bg-gray-100 p-1", className)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") move(1);
        if (e.key === "ArrowLeft") move(-1);
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex cursor-pointer items-center justify-center gap-2 rounded-pill px-3 py-2.5 type-label font-bold transition-[background-color,box-shadow,color] duration-200",
              active ? "bg-white text-heading shadow-card" : "text-body hover:text-heading",
            )}
          >
            {o.icon && <Icon name={o.icon} size={18} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
