import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Icon } from "~/components/ui";
import { useQuery } from "~/hooks/useQuery";
import { cn } from "~/lib/cn";
import { notificationsApi } from "../api";

const POLL_MS = 60_000;

export interface NotificationBellProps {
  /** `onDark` for the gradient portal header. */
  onDark?: boolean;
}

/** Bell with an unread dot and a dropdown of recent notifications. Polls every minute. */
export function NotificationBell({ onDark = false }: NotificationBellProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const list = useQuery(() => notificationsApi.list(), []);

  useEffect(() => {
    const id = setInterval(() => void list.reload(), POLL_MS);
    return () => clearInterval(id);
  }, [list.reload]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !panel.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const unread = list.data?.unread ?? 0;
  const markAll = async () => {
    await notificationsApi.markRead().catch(() => undefined);
    await list.reload();
  };

  return (
    <div ref={panel} className="relative">
      <button
        type="button"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "relative inline-flex size-11 cursor-pointer items-center justify-center rounded-full",
          onDark ? "text-white hover:bg-white/15" : "bg-card text-icon shadow-card hover:text-heading",
        )}
      >
        <Icon name="notifications" size={22} />
        {unread > 0 && <span className="absolute top-2.5 right-3 size-2 rounded-full bg-red-500 ring-2 ring-white" />}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-card bg-card text-body shadow-float">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <span className="type-label font-bold text-heading">Notifications</span>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="cursor-pointer type-caption font-bold text-brand-500">
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-[360px] overflow-y-auto">
            {(list.data?.notifications ?? []).map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    void notificationsApi.markRead([n.id]).then(list.reload);
                    if (n.link) navigate(n.link);
                  }}
                  className="flex w-full cursor-pointer gap-3 border-b border-line px-5 py-3 text-left hover:bg-gray-50"
                >
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand-500")} />
                  <span className="min-w-0">
                    <span className="block type-label font-bold text-heading">{n.title}</span>
                    {n.body && <span className="block type-caption text-muted">{n.body}</span>}
                  </span>
                </button>
              </li>
            ))}
            {!list.data?.notifications.length && <li className="px-5 py-8 text-center type-caption text-muted">You're all caught up.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
