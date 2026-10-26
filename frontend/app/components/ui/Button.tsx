import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "subtle" | "text";
export type ButtonTone = "brand" | "success" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonStyleProps {
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: ButtonSize;
  /** `pill` (default) or `rounded` corners. */
  shape?: "pill" | "rounded";
  fullWidth?: boolean;
}

const SIZES: Record<ButtonSize, { box: string; pad: string; icon: number }> = {
  sm: { box: "h-control-sm text-xs", pad: "px-[18px]", icon: 16 },
  md: { box: "h-control-md text-sm", pad: "px-6", icon: 18 },
  lg: { box: "h-control-lg text-md", pad: "px-8", icon: 20 },
};

// Full class strings (not concatenated) so Tailwind can see them.
// `not-disabled:hover:` keeps disabled buttons from reacting to hover.
const SKINS: Record<ButtonTone, Record<ButtonVariant, string>> = {
  brand: {
    primary: "border-transparent bg-brand-500 text-white not-disabled:hover:bg-brand-600 not-disabled:hover:shadow-brand",
    secondary: "border-brand-500 text-brand-500 not-disabled:hover:bg-brand-50",
    subtle: "border-transparent bg-brand-50 text-brand-500 not-disabled:hover:bg-brand-100",
    text: "border-transparent text-brand-500 not-disabled:hover:text-brand-600",
  },
  success: {
    primary: "border-transparent bg-green-500 text-white not-disabled:hover:bg-green-600 not-disabled:hover:shadow-success",
    secondary: "border-green-500 text-green-500 not-disabled:hover:bg-green-100",
    subtle: "border-transparent bg-green-100 text-green-600 not-disabled:hover:bg-green-100",
    text: "border-transparent text-green-500 not-disabled:hover:text-green-600",
  },
  danger: {
    primary: "border-transparent bg-red-500 text-white not-disabled:hover:bg-red-600 not-disabled:hover:shadow-danger",
    secondary: "border-red-500 text-red-500 not-disabled:hover:bg-red-100",
    subtle: "border-transparent bg-red-100 text-red-500 not-disabled:hover:bg-red-100",
    text: "border-transparent text-red-500 not-disabled:hover:text-red-600",
  },
};

const DISABLED: Record<ButtonVariant, string> = {
  primary: "disabled:bg-brand-200 disabled:shadow-none",
  secondary: "disabled:border-gray-300 disabled:text-gray-400 disabled:bg-transparent",
  subtle: "disabled:bg-gray-100 disabled:text-gray-400",
  text: "disabled:text-gray-400",
};

/** Class string for anything that should look like a button (buttons, links). */
export function buttonStyles({ variant = "primary", tone = "brand", size = "lg", shape = "pill", fullWidth }: ButtonStyleProps = {}) {
  return cn(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap border font-medium tracking-[0.01em]",
    "cursor-pointer transition-[background-color,box-shadow,color,transform] duration-200 ease-out active:scale-[.98]",
    "disabled:cursor-not-allowed disabled:active:scale-100",
    SIZES[size].box,
    variant === "text" ? "px-2" : SIZES[size].pad,
    shape === "pill" ? "rounded-pill" : "rounded-md",
    fullWidth && "w-full",
    SKINS[tone][variant],
    DISABLED[variant],
  );
}

interface ContentProps {
  size?: ButtonSize;
  leftIcon?: string;
  rightIcon?: string;
  loading?: boolean;
  children?: ReactNode;
}

function ButtonContent({ size = "lg", leftIcon, rightIcon, loading, children }: ContentProps) {
  const icon = SIZES[size].icon;
  if (loading) {
    return (
      <>
        <Icon name="progress_activity" size={icon} className="animate-spin" />
        <span className="sr-only">Working…</span>
      </>
    );
  }
  return (
    <>
      {leftIcon && <Icon name={leftIcon} size={icon} />}
      {children}
      {rightIcon && <Icon name={rightIcon} size={icon} />}
    </>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyleProps, Omit<ContentProps, "size"> {}

/**
 * The one button. Variants: primary · secondary · subtle · text. Tones: brand · success · danger.
 * `loading` swaps the label for a spinner and disables the button.
 */
export function Button({ variant, tone, size, shape, fullWidth, leftIcon, rightIcon, loading, disabled, className, children, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonStyles({ variant, tone, size, shape, fullWidth }), className)}
      {...rest}
    >
      <ButtonContent size={size} leftIcon={leftIcon} rightIcon={rightIcon} loading={loading}>
        {children}
      </ButtonContent>
    </button>
  );
}

export interface ButtonLinkProps extends LinkProps, ButtonStyleProps, Omit<ContentProps, "size" | "loading"> {}

/** A router link that looks like a <Button />. */
export function ButtonLink({ variant, tone, size, shape, fullWidth, leftIcon, rightIcon, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={cn(buttonStyles({ variant, tone, size, shape, fullWidth }), "no-underline", className)} {...rest}>
      <ButtonContent size={size} leftIcon={leftIcon} rightIcon={rightIcon}>
        {children}
      </ButtonContent>
    </Link>
  );
}
