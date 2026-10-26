import type { ReactNode } from "react";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";
import { TONE_STYLES, type Tone } from "./tones";

export interface AlertProps {
  tone?: Tone;
  /** Override the tone's default icon. Pass `null` for none. */
  icon?: string | null;
  title?: ReactNode;
  children?: ReactNode;
  /** Optional button/link shown under the message. */
  action?: ReactNode;
  className?: string;
}

/** Inline message box: errors, confirmations, tips, demo hints. `danger` is announced immediately. */
export function Alert({ tone = "brand", icon, title, children, action, className }: AlertProps) {
  const t = TONE_STYLES[tone];
  const glyph = icon === undefined ? t.icon : icon;
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-2.5 rounded-md px-4 py-3.5", t.soft, className)}>
      {glyph && <Icon name={glyph} size={18} filled className={cn("mt-px", t.ink)} />}
      <div className="flex min-w-0 flex-1 flex-col gap-1 type-caption leading-relaxed text-body">
        {title && <p className="type-label font-bold text-heading">{title}</p>}
        {children && <div>{children}</div>}
        {action && <div className="mt-1">{action}</div>}
      </div>
    </div>
  );
}
