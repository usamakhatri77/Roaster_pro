import type { ReactNode } from "react";
import { IconTile } from "./IconTile";
import { SectionHeader } from "./SectionHeader";
import type { Tone } from "./tones";

export interface StatusMessageProps {
  icon: string;
  tone?: Tone;
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Extra content under the description (tips, notices). */
  children?: ReactNode;
  /** Buttons and links. */
  actions?: ReactNode;
}

/** Full-panel outcome screen: "Check your inbox", "Email confirmed", "Link expired"… */
export function StatusMessage({ icon, tone = "brand", eyebrow, title, description, children, actions }: StatusMessageProps) {
  return (
    <div className="flex flex-col gap-6">
      <IconTile icon={icon} tone={tone} />
      <SectionHeader eyebrow={eyebrow} title={title} description={description} />
      {children}
      {actions && <div className="flex flex-col gap-3">{actions}</div>}
    </div>
  );
}
