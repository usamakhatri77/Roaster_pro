import { DataTable } from "~/components/ui";
import { money } from "~/lib/format";
import type { PayRun } from "../api";

const num = (n: number) => (n ? n.toFixed(1) : "—");

/** Step 2: every employee's gross to net, with a totals row. */
export function PayRunTable({ run }: { run: PayRun }) {
  const t = run.totals;
  return (
    <DataTable
      minWidth={900}
      caption="Pay run preview"
      rows={[...run.items.map((i) => ({ ...i, total: false })), { ...run.items[0], id: "__totals", total: true }]}
      rowKey={(r) => r.id}
      columns={[
        {
          key: "employee",
          header: "Employee",
          render: (r) =>
            r.total ? (
              <span className="type-label font-bold text-heading">Totals · {t.employees}</span>
            ) : (
              <div>
                <div className="type-label font-bold text-heading">{r.employee.name}</div>
                <div className="type-caption text-muted">
                  {r.employee.employeeId} · {r.employee.outlet || "—"} · {money(r.rate)}/h
                </div>
              </div>
            ),
        },
        { key: "ord", header: "Ord", align: "right", render: (r) => num(r.total ? t.ordinaryHours : r.ordinaryHours) },
        { key: "ot", header: "O/T", align: "right", render: (r) => num(r.total ? t.overtimeHours : r.overtimeHours) },
        { key: "pen", header: "Penalty", align: "right", render: (r) => num(r.total ? t.penaltyHours : r.penaltyHours) },
        { key: "leave", header: "Leave", align: "right", render: (r) => num(r.total ? t.leaveHours : r.leaveHours) },
        { key: "gross", header: "Gross", align: "right", render: (r) => <span className="font-display text-sm font-bold text-heading">{money(r.total ? t.gross : r.gross)}</span> },
        { key: "payg", header: "PAYG", align: "right", render: (r) => <span className="text-red-500">-{money(r.total ? t.payg : r.payg)}</span> },
        { key: "super", header: "Super", align: "right", render: (r) => money(r.total ? t.super : r.super) },
        { key: "net", header: "Net", align: "right", render: (r) => <span className="font-display text-sm font-bold text-green-500">{money(r.total ? t.net : r.net)}</span> },
      ]}
    />
  );
}
