import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";
import type { Tone } from "./tones";

interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
}

type ShowToast = (message: string, tone?: Tone) => void;

const ToastContext = createContext<ShowToast | null>(null);

const ICONS: Record<Tone, string> = { brand: "info", success: "check_circle", danger: "error", warning: "warning", neutral: "info" };
const DURATION_MS = 3200;

/** Mount once near the root. Toasts stack bottom-right and disappear on their own. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const show = useCallback<ShowToast>((message, tone = "success") => {
    const id = nextId.current++;
    setItems((list) => [...list.slice(-2), { id, message, tone }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), DURATION_MS);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 left-4 z-60 flex flex-col items-end gap-2 sm:left-auto">
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === "danger" ? "alert" : "status"}
            className="pointer-events-auto flex max-w-[420px] items-center gap-2.5 rounded-pill bg-navy-800 px-5 py-3.5 type-label text-white shadow-float"
          >
            <Icon name={ICONS[t.tone]} size={18} filled className={cn(t.tone === "danger" ? "text-coral-400" : t.tone === "warning" ? "text-amber-500" : "text-white")} />
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** `const toast = useToast(); toast("Roster published");  toast("Couldn't save", "danger");` */
export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used inside <ToastProvider>");
  return useMemo(() => show, [show]);
}
