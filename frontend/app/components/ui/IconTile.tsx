import { cn } from "~/lib/cn";
import { Icon } from "./Icon";
import { TONE_STYLES, type Tone } from "./tones";

export interface IconTileProps {
  icon: string;
  tone?: Tone;
  size?: "md" | "lg";
  className?: string;
}

const SIZES = { md: { box: "size-10 rounded-md", icon: 22 }, lg: { box: "size-16 rounded-xl", icon: 32 } };

/** Rounded square holding an icon — the visual anchor of status screens. */
export function IconTile({ icon, tone = "brand", size = "lg", className }: IconTileProps) {
  const t = TONE_STYLES[tone];
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center", SIZES[size].box, t.soft, className)}>
      <Icon name={icon} size={SIZES[size].icon} filled className={t.ink} />
    </span>
  );
}
