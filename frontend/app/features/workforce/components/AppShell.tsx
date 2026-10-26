import { useState, type ReactNode } from "react";
import { BrandLockup, IconButton, Sidebar } from "~/components/ui";
import { useAuth } from "~/features/auth";
import { cn } from "~/lib/cn";
import { STAFF_NAV } from "../nav";
import { ROLE_LABELS, can } from "../permissions";

/**
 * Staff app frame: the design's sidebar on large screens, a top bar + slide-in drawer below
 * `lg`. Pages render their own <PageHeader /> inside.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const [drawer, setDrawer] = useState(false);
  if (!user) return null;

  const items = STAFF_NAV.filter((i) => can(user, i.permission));
  const sidebar = (extra?: string) => (
    <Sidebar
      items={items}
      subtitle={ROLE_LABELS[user.role]}
      footer={{ label: "Log out", icon: "logout", onClick: () => void signOut() }}
      onNavigate={() => setDrawer(false)}
      className={extra}
    />
  );

  return (
    <div className="flex min-h-dvh bg-page">
      {sidebar("sticky top-0 hidden h-dvh lg:flex")}

      {/* Mobile drawer */}
      <div className={cn("fixed inset-0 z-40 lg:hidden", drawer ? "visible" : "invisible")} aria-hidden={!drawer}>
        <div className={cn("absolute inset-0 bg-navy-900/40 transition-opacity", drawer ? "opacity-100" : "opacity-0")} onClick={() => setDrawer(false)} />
        <div className={cn("absolute inset-y-0 left-0 flex max-w-[86vw] transition-transform duration-200", drawer ? "translate-x-0" : "-translate-x-full")}>{sidebar("h-full shadow-float")}</div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 bg-card px-4 py-3 shadow-xs lg:hidden">
          <BrandLockup />
          <IconButton icon="menu" label="Open menu" onClick={() => setDrawer(true)} />
        </div>
        <main className="flex w-full max-w-[1440px] flex-col gap-5 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
