import { cn } from "~/lib/cn";

export interface AvatarProps {
  name: string;
  /** Photo URL. Without one the initials are shown. */
  src?: string;
  size?: "sm" | "md" | "lg";
  /** White ring + soft shadow, for avatars on busy backgrounds. */
  ring?: boolean;
  className?: string;
}

const SIZES = { sm: "size-8 text-[11px]", md: "size-10 text-sm", lg: "size-14 text-xl" };

/** "Aisha Rahman" → "AR" */
export const initialsOf = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** Round person marker: photo or initials on brand-50. */
export function Avatar({ name, src, size = "md", ring = false, className }: AvatarProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-50 font-display font-bold text-brand-500",
        SIZES[size],
        ring && "shadow-[0_0_0_4px_var(--color-white),var(--shadow-sm)]",
        className,
      )}
    >
      {src ? <img src={src} alt={name} className="size-full object-cover" /> : <span aria-hidden="true">{initialsOf(name)}</span>}
      {!src && <span className="sr-only">{name}</span>}
    </span>
  );
}
