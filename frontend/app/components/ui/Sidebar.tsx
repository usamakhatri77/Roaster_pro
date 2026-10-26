import { NavLink } from "react-router";
import { BRAND } from "~/config/brand";
import { cn } from "~/lib/cn";
import { Icon } from "./Icon";

export interface SidebarItem {
  to: string;
  label: string;
  icon: string;
  /** Small count bubble, e.g. pending approvals. */
  badge?: number;
}

export interface SidebarProps {
  items: SidebarItem[];
  /** Small caps line under the brand name, e.g. the user's role. */
  subtitle?: string;
  footer?: { label: string; icon: string; onClick: () => void };
  /** Called after a link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
  className?: string;
}

/** App navigation: brand lockup, pill-style links, footer action (sign out). */
export function Sidebar({ items, subtitle, footer, onNavigate, className }: SidebarProps) {
  return (
    <aside className={cn("flex w-sidebar shrink-0 flex-col bg-card", className)}>
      <div className="flex items-center gap-3 border-b border-line px-[26px] pt-7 pb-6">
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-gradient-brand text-white shadow-brand-soft">
          <Icon name={BRAND.icon} size={24} filled />
        </span>
        <span className="leading-none">
          <span className="block font-display text-[22px] font-extrabold tracking-[0.02em] text-brand-500">{BRAND.name.toUpperCase()}</span>
          {subtitle && <span className="mt-1 block font-display text-[10px] font-bold tracking-[var(--tracking-caps)] text-navy-500">{subtitle.toUpperCase()}</span>}
        </span>
      </div>
      <nav aria-label="Main" className="flex flex-col gap-1 px-[18px] py-[22px]">
        {items.map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3.5 rounded-md px-4 py-[13px] text-md no-underline transition-colors duration-200",
                isActive ? "bg-brand-500 font-bold text-white" : "font-medium text-muted hover:bg-gray-100 hover:text-heading",
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon name={it.icon} size={22} filled={isActive} />
                <span className="flex-1">{it.label}</span>
                {Boolean(it.badge) && (
                  <span className={cn("min-w-6 rounded-pill px-1.5 text-center text-xs leading-6 font-bold", isActive ? "bg-white/20 text-white" : "bg-red-100 text-red-500")}>{it.badge}</span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      {footer && (
        <div className="mt-auto p-[18px]">
          <button type="button" onClick={footer.onClick} className="flex w-full cursor-pointer items-center gap-3 rounded-md px-4 py-2.5 text-md text-subtle hover:bg-gray-100 hover:text-heading">
            <Icon name={footer.icon} size={22} />
            {footer.label}
          </button>
        </div>
      )}
    </aside>
  );
}
