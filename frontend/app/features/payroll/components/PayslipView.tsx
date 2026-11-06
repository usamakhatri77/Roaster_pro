import type { ReactNode } from "react";
import { DetailList, type DetailItem } from "~/components/ui";
import { formatShortDate } from "~/lib/dates";
import { hours, money } from "~/lib/format";
import type { Payslip } from "../api";

export const periodLabel = (from: string, to: string) => `${formatShortDate(from)} – ${formatShortDate(to)} ${to.slice(0, 4)}`;
export const longDate = (d: string) => `${formatShortDate(d)} ${d.slice(0, 4)}`;

/**
 * The Fair Work payslip from the design: net payment banner, earnings and deductions, year to
 * date. `actions` is the button row (download / resend), which differs between staff and portal.
 */
export function PayslipView({ payslip: p, actions }: { payslip: Payslip; actions?: ReactNode }) {
  const lines: DetailItem[] = [
    ...p.lines.map((l) => ({
      label: l.label,
      detail: l.hours != null && l.rate != null ? `${hours(l.hours, 2)} @ ${money(l.rate * l.multiplier)}` : undefined,
      value: money(l.amount),
    })),
    { label: "Gross pay", value: money(p.gross), strong: true },
    { label: "PAYG withholding", detail: "ATO tables", value: `-${money(p.payg)}`, tone: "danger" as const },
    { label: "Net pay", value: money(p.net), strong: true, tone: "success" as const },
    { label: `Superannuation (12% of ${money(p.ote)})`, detail: p.superFund ?? "Default fund", value: money(p.super), tone: "muted" as const },
  ];

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-gradient-sheen px-[18px] py-4 text-white">
        <div>
          <div className="type-caption text-white/85">Net payment</div>
          <div className="font-display text-[34px] leading-tight font-bold tracking-tight">{money(p.net)}</div>
        </div>
        <div className="text-right type-caption leading-relaxed text-white/85">
          <div>{p.employee.employeeId}</div>
          <div>{p.bank ? `${p.bank.bsb} •••• ${p.bank.last4}` : "No bank account on file"}</div>
          <div>Paid {longDate(p.run.payDate)}</div>
        </div>
      </div>
      <div>
        <div className="mb-1 type-eyebrow text-muted">EARNINGS &amp; DEDUCTIONS</div>
        <DetailList items={lines} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[
          ["YTD gross", p.ytd.gross],
          ["YTD PAYG", p.ytd.payg],
          ["YTD super", p.ytd.super],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md bg-sunken px-4 py-3.5">
            <div className="type-caption text-muted">{label}</div>
            <div className="font-display text-md font-bold text-heading">{money(Number(value))}</div>
          </div>
        ))}
      </div>
      {p.balances && (
        <p className="type-caption text-muted">
          Leave balances after this pay: annual {hours(p.balances.annual)} · personal {hours(p.balances.personal)} · long service {hours(p.balances.longService)}
        </p>
      )}
      {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
    </div>
  );
}
