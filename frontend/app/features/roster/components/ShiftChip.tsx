import { cn } from "~/lib/cn";
import type { Shift } from "~/features/workforce";

export type ShiftSeverity = "error" | "warning" | undefined;

export interface ShiftChipProps {
  shift: Shift;
  outletLabel: string;
  severity?: ShiftSeverity;
  /** Tooltip — the issue message, or a hint. */
  title?: string;
  /** Dims the chip (e.g. a shift at another outlet than the one filtered). */
  muted?: boolean;
  draggable?: boolean;
  onOpen?: () => void;
}

/** One shift in the roster grid. Red = blocking conflict, amber ring = warning, dot = not published yet. */
export function ShiftChip({ shift, outletLabel, severity, title, muted, draggable, onOpen }: ShiftChipProps) {
  const unpublished = shift.status !== "published";
  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", shift.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={onOpen}
      title={title ?? (unpublished ? "Not published yet" : draggable ? "Drag to reassign · click to edit" : undefined)}
      className={cn(
        "relative w-full rounded-md px-2.5 py-2 text-left text-white transition-transform",
        draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        severity === "error" ? "bg-red-500 shadow-[0_8px_18px_rgb(238_93_80/0.28)]" : "bg-brand-500 shadow-[0_8px_18px_rgb(67_24_255/0.22)]",
        severity === "warning" && "ring-2 ring-amber-500 ring-offset-1",
        muted && "opacity-45",
      )}
    >
      <span className="block font-display text-xs font-bold tracking-[0.01em]">
        {shift.start} – {shift.end}
      </span>
      <span className="block truncate text-[11px] opacity-85">
        {outletLabel}
        {shift.type === "on_call" && " · On call"}
      </span>
      {unpublished && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-white" aria-label="Not published" />}
    </button>
  );
}
