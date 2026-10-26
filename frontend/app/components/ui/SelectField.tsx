import { useId, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  label?: string;
  options: SelectOption[];
  leftIcon?: string;
  helpText?: ReactNode;
  error?: string;
  /** Called with the new value. The native `onChange` still works too. */
  onValueChange?: (value: string) => void;
  /** `pill` = compact rounded select for toolbars (e.g. the outlet picker). */
  variant?: "field" | "pill";
}

/** Native <select> styled like TextField (or as a toolbar pill). Keeps native keyboard and mobile pickers. */
export function SelectField({ label, options, leftIcon, helpText, error, onValueChange, onChange, variant = "field", disabled, className, id, ...rest }: SelectFieldProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const hint = error || helpText;
  const pill = variant === "pill";

  return (
    <div className={cn("block", className)}>
      <div
        className={cn(
          "group relative flex items-center gap-2.5 transition-[border-color,box-shadow] duration-200 ease-out focus-within:ring-4 focus-within:ring-focus",
          pill ? "h-control-md rounded-pill bg-card px-4 shadow-card" : "h-field rounded-field border px-4",
          !pill && (disabled ? "bg-gray-100" : "bg-field"),
          !pill && (error ? "border-red-500" : "border-line-field focus-within:border-brand-500"),
        )}
      >
        {label && (
          <label
            htmlFor={selectId}
            className={cn(
              pill ? "sr-only" : "absolute -top-2 left-3 bg-card px-1.5 text-[11px] leading-4",
              error ? "text-red-500" : "text-muted group-focus-within:text-brand-500",
            )}
          >
            {label}
          </label>
        )}
        {leftIcon && <Icon name={leftIcon} className="text-icon" />}
        <select
          id={selectId}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={hint ? `${selectId}-hint` : undefined}
          onChange={(e) => {
            onChange?.(e);
            onValueChange?.(e.target.value);
          }}
          className={cn(
            "h-full min-w-0 flex-1 cursor-pointer appearance-none bg-transparent pr-6 text-sm text-body outline-none disabled:cursor-not-allowed",
            pill ? "font-bold text-heading" : "font-medium",
          )}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="expand_more" size={20} className="pointer-events-none absolute right-3 text-icon" />
      </div>
      {hint && (
        <p id={`${selectId}-hint`} className={cn("mt-1.5 type-caption", error ? "text-red-500" : "text-muted")}>
          {hint}
        </p>
      )}
    </div>
  );
}
