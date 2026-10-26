import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "~/lib/cn";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
  error?: string;
  onCheckedChange?: (checked: boolean) => void;
}

export function Checkbox({ label, error, onCheckedChange, onChange, className, id, ...rest }: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <div className={className}>
      <label htmlFor={inputId} className="flex cursor-pointer items-start gap-2.5 type-label text-body">
        <input
          id={inputId}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          onChange={(e) => {
            onChange?.(e);
            onCheckedChange?.(e.target.checked);
          }}
          className={cn("mt-[3px] size-4 shrink-0 cursor-pointer accent-brand-500", error && "outline outline-red-500")}
          {...rest}
        />
        <span>{label}</span>
      </label>
      {error && (
        <p id={`${inputId}-error`} className="mt-1 type-caption text-red-500">
          {error}
        </p>
      )}
    </div>
  );
}
