import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "~/lib/cn";
import { IconButton } from "./IconButton";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons row at the bottom (right-aligned). */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}

const WIDTHS = { sm: "max-w-[420px]", md: "max-w-[560px]", lg: "max-w-[760px]" };

/**
 * Modal built on the native <dialog>: focus trapping, Escape and the backdrop come from the
 * browser. Clicking the backdrop or pressing Escape calls `onClose`.
 */
export function Dialog({ open, onClose, title, description, children, footer, size = "md" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn(
        "m-auto w-[calc(100%-32px)] rounded-card bg-card p-0 text-body shadow-float backdrop:bg-navy-900/40 backdrop:backdrop-blur-[2px]",
        WIDTHS[size],
      )}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-48px)] flex-col">
          <header className="flex items-start justify-between gap-3 px-6 pt-6">
            <div className="min-w-0">
              <h2 className="type-card-title text-heading">{title}</h2>
              {description && <p className="mt-1 type-body text-muted">{description}</p>}
            </div>
            <IconButton icon="close" label="Close" size="sm" onClick={onClose} className="-mr-2 -mt-1" />
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-3 border-t border-line px-6 py-4">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
