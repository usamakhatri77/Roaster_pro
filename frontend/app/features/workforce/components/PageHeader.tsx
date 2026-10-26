import type { ReactNode } from "react";
import { Avatar, SelectField } from "~/components/ui";
import { useAuth } from "~/features/auth";
import { ROLE_LABELS } from "../permissions";
import { useWorkforce } from "../WorkforceProvider";
import { NotificationBell } from "./NotificationBell";

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  /** Show the "All outlets" picker (for screens that filter by outlet). */
  outletPicker?: boolean;
}

/** Crumb, page title and the header controls from the design (outlet picker, bell, avatar). */
export function PageHeader({ title, description, outletPicker = false }: PageHeaderProps) {
  const { user } = useAuth();
  const { outlets, outletFilter, setOutletFilter } = useWorkforce();
  if (!user) return null;

  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <p className="type-caption font-bold text-heading">
          {ROLE_LABELS[user.role]}
          {user.company && ` · ${user.company.name}`}
        </p>
        <h1 className="mt-0.5 font-display text-[30px] leading-tight font-bold tracking-tight text-heading">{title}</h1>
        {description && <p className="mt-1.5 max-w-[640px] type-body text-muted">{description}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {outletPicker && (
          <SelectField
            variant="pill"
            label="Outlet"
            leftIcon="storefront"
            value={outletFilter}
            onValueChange={setOutletFilter}
            options={[{ value: "all", label: "All outlets" }, ...outlets.map((o) => ({ value: o.id, label: o.name }))]}
            className="min-w-[200px]"
          />
        )}
        <NotificationBell />
        <Avatar name={user.fullName} ring />
      </div>
    </header>
  );
}
