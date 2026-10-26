import { cn } from "~/lib/cn";
import { PASSWORD_RULES } from "~/lib/validation";
import { Icon } from "./Icon";

export interface PasswordRule {
  label: string;
  test: (password: string) => boolean;
}

export interface PasswordStrengthProps {
  password: string;
  /** Defaults to the app-wide password policy. */
  rules?: PasswordRule[];
  className?: string;
}

const BAR_COLORS = ["bg-red-500", "bg-red-500", "bg-amber-500", "bg-green-500", "bg-green-500"];

/** Four-bar strength meter plus a live checklist of the password rules. */
export function PasswordStrength({ password, rules = PASSWORD_RULES, className }: PasswordStrengthProps) {
  const checks = rules.map((r) => ({ label: r.label, ok: r.test(password) }));
  // One point per rule, one bonus for 16+ characters.
  const score = password ? checks.filter((c) => c.ok).length + (password.length >= 16 ? 1 : 0) : 0;
  const bars = Math.max(4, rules.length + 1);

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      <div className="flex gap-1.5" aria-hidden>
        {Array.from({ length: bars }, (_, i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-sm transition-colors", i < score ? BAR_COLORS[Math.min(score, 4)] : "bg-gray-200")} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5" aria-label="Password rules">
        {checks.map((c) => (
          <li key={c.label} className={cn("flex items-center gap-1.5 type-caption", c.ok ? "text-green-600" : "text-body")}>
            <Icon name={c.ok ? "check_circle" : "radio_button_unchecked"} size={16} />
            {c.label}
            <span className="sr-only">{c.ok ? "(met)" : "(not met)"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
