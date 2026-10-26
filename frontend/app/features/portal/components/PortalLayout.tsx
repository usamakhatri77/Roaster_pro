import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router";
import { Avatar, Icon } from "~/components/ui";
import { useAuth } from "~/features/auth";
import { NotificationBell, PORTAL_NAV } from "~/features/workforce";
import { cn } from "~/lib/cn";

/**
 * Mobile-first frame from the design's phone mock-up: gradient header, scrolling content and a
 * bottom tab bar. On wide screens it stays a centred column so it still reads like the app.
 */
export function PortalLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (!user) return null;
  const current = [...PORTAL_NAV].reverse().find((t) => (t.end ? pathname === t.to : pathname.startsWith(t.to))) ?? PORTAL_NAV[0];

  return (
    <div className="min-h-dvh bg-page sm:py-6">
      <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col bg-gray-100 sm:min-h-[calc(100dvh-48px)] sm:overflow-hidden sm:rounded-[30px] sm:shadow-float">
        <header className="bg-gradient-sheen px-5 pt-6 pb-6 text-white">
          <div className="flex items-center gap-3">
            <Avatar name={user.fullName} />
            <div className="min-w-0 flex-1">
              <div className="type-caption text-white/85">
                Hi {user.firstName}
                {user.company && ` · ${user.company.name}`}
              </div>
              <h1 className="font-display text-lg font-bold tracking-normal text-white">{current.label === "Today" ? "Your day" : current.label === "Me" ? "Your details" : `Your ${current.label.toLowerCase()}`}</h1>
            </div>
            <NotificationBell onDark />
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-3.5 px-4 pt-4.5 pb-28 sm:pb-6">{children}</main>

        <nav aria-label="Portal" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card sm:sticky">
          <div className="mx-auto grid max-w-[480px] grid-cols-4 px-1.5 pt-2.5 pb-[max(14px,env(safe-area-inset-bottom))]">
            {PORTAL_NAV.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) => cn("flex flex-col items-center gap-1 py-1.5 no-underline", isActive ? "text-brand-500" : "text-muted hover:text-heading")}
              >
                {({ isActive }) => (
                  <>
                    <Icon name={t.icon} size={24} filled={isActive} />
                    <span className="type-caption font-bold">{t.label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}

/** White rounded card used for every portal section. */
export function PortalCard({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl bg-card p-4.5 shadow-card", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-baseline justify-between gap-2">
          {title && <h2 className="font-display text-md font-bold text-heading">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
