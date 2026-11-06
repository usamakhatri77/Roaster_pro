import type { ReactNode } from "react";
import { Avatar, Badge, DetailList, WidgetCard, type DetailItem } from "~/components/ui";
import { EMPLOYMENT_LABELS, useWorkforce } from "~/features/workforce";
import { formatShortDate } from "~/lib/dates";
import { hours, money } from "~/lib/format";
import { maskedAccount, type TeamMember } from "../api";

const longDate = (d: string | null) => (d ? `${formatShortDate(d)} ${d.slice(0, 4)}` : "—");

/** The design's "Employee profile" card. `actions` is the button row (it depends on permissions). */
export function ProfilePanel({ employee: e, actions }: { employee: TeamMember; actions?: ReactNode }) {
  const { outletName } = useWorkforce();
  const pay = e.payDetails;
  const items: DetailItem[] = [
    { label: "Employee number", value: e.employeeId ?? "—" },
    { label: "Employment type", value: e.employmentType ? EMPLOYMENT_LABELS[e.employmentType] : "—" },
    { label: "Base rate", value: e.baseRate != null ? `${money(e.baseRate)}/h` : "—" },
    { label: "Started", value: longDate(e.startDate) },
    { label: "Work rights", value: e.workRights.status === "verified" ? <Badge tone="success" icon="verified">Verified</Badge> : <Badge tone="warning">Not checked</Badge> },
    { label: "Mobile", value: e.phone || "—" },
    { label: "Email", value: e.email || "—" },
    { label: "Emergency contact", value: e.emergencyContact.name ? `${e.emergencyContact.name}${e.emergencyContact.phone ? ` · ${e.emergencyContact.phone}` : ""}` : "—" },
    { label: "Annual / personal leave", value: `${hours(e.leaveBalances.annual)} / ${hours(e.leaveBalances.personal)}` },
  ];
  if (pay) {
    items.push(
      { label: "Bank account", value: maskedAccount(pay.bankAccount) },
      { label: "Super fund", value: pay.superFund?.name ?? "Default fund" },
      { label: "TFN", value: pay.tfnLast3 ? `••• ••• ${pay.tfnLast3} (encrypted)` : <Badge tone="danger">Not provided</Badge> },
    );
  }
  if (e.lastLoginAt === null) items.push({ label: "Portal", value: <Badge tone="neutral">Not logged in yet</Badge> });

  return (
    <WidgetCard title="Employee profile" className="lg:sticky lg:top-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <Avatar name={e.name} size="lg" ring />
          <div>
            <div className="type-card-title text-heading">{e.name}</div>
            <div className="type-caption text-muted">
              {e.position || "—"} · {outletName(e.outlet) || "No outlet"}
            </div>
          </div>
          {!e.isActive && <Badge tone="danger">Inactive</Badge>}
        </div>
        <DetailList items={items} />
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </WidgetCard>
  );
}
