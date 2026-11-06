import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";

export interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  value: string;
  onValueChange: (value: string) => void;
  /** Accessible name (the field has no visible label). */
  label: string;
  /** Right-hand text, e.g. "8 of 12". */
  trailing?: ReactNode;
}

/** White pill search box from the design (team directory). */
export function SearchField({ value, onValueChange, label, trailing, className, placeholder = "Search", ...rest }: SearchFieldProps) {
  return (
    <label className={cn("flex items-center gap-3 rounded-card bg-card px-[18px] py-3.5 shadow-card focus-within:ring-2 focus-within:ring-brand-500/40", className)}>
      <Icon name="search" size={20} className="text-icon" />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent type-label text-body outline-none placeholder:text-muted"
        {...rest}
      />
      {trailing && <span className="shrink-0 type-caption whitespace-nowrap text-muted">{trailing}</span>}
    </label>
  );
}
