import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  /** Label that sits on the top border of the field. */
  label?: string;
  /** Material Symbols name shown inside the field on the left. */
  leftIcon?: string;
  /** Anything on the right (unit, button…). Password fields get a show/hide toggle by default. */
  rightSlot?: ReactNode;
  /** Hint under the field. Replaced by `error` when there is one. */
  helpText?: ReactNode;
  error?: string;
  /** Called with the new string value. The native `onChange` still works too. */
  onValueChange?: (value: string) => void;
  /** Set false to hide the show/hide toggle on password fields. */
  revealable?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/** Text input with an outlined, floating-label look. Wires label, hint and error up for screen readers. */
export function TextField({
  label,
  leftIcon,
  rightSlot,
  helpText,
  error,
  onValueChange,
  onChange,
  revealable = true,
  type = "text",
  disabled,
  className,
  id,
  ref,
  ...rest
}: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === "password";
  const hint = error || helpText;

  return (
    <div className={cn("block", className)}>
      <div
        className={cn(
          "group relative flex h-field items-center gap-2.5 rounded-field border px-4 transition-[border-color,box-shadow] duration-200 ease-out",
          disabled ? "bg-gray-100" : "bg-field",
          error ? "border-red-500" : "border-line-field focus-within:border-brand-500",
          "focus-within:ring-4 focus-within:ring-focus",
        )}
      >
        {label && (
          <label
            htmlFor={inputId}
            className={cn(
              "absolute -top-2 left-3 px-1.5 text-[11px] leading-4",
              disabled ? "bg-gray-100" : "bg-card",
              error ? "text-red-500" : "text-muted group-focus-within:text-brand-500",
            )}
          >
            {label}
          </label>
        )}
        {leftIcon && <Icon name={leftIcon} className="text-icon" />}
        <input
          ref={ref}
          id={inputId}
          type={isPassword && revealed ? "text" : type}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={hint ? hintId : undefined}
          onChange={(e) => {
            onChange?.(e);
            onValueChange?.(e.target.value);
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-body outline-none placeholder:font-normal placeholder:text-muted disabled:cursor-not-allowed"
          {...rest}
        />
        {rightSlot ??
          (isPassword && revealable && (
            <IconButton
              size="sm"
              icon={revealed ? "visibility_off" : "visibility"}
              label={revealed ? "Hide password" : "Show password"}
              onClick={() => setRevealed((r) => !r)}
              disabled={disabled}
              className="-mr-2"
            />
          ))}
      </div>
      {hint && (
        <p id={hintId} className={cn("mt-1.5 type-caption", error ? "text-red-500" : "text-muted")}>
          {hint}
        </p>
      )}
    </div>
  );
}
