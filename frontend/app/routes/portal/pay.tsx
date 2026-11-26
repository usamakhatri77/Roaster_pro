import { useState } from "react";
import { Badge, ButtonLink, Button, Icon, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { PayslipView, myPayApi, periodLabel } from "~/features/payroll";
import { PortalCard } from "~/features/portal";
import { PayDetailsDialog, maskedAccount } from "~/features/team";
import { useAuth } from "~/features/auth";
import { Loadable } from "~/features/workforce";
import { useQuery } from "~/hooks/useQuery";
import { hours, money } from "~/lib/format";

export const meta = () => [{ title: pageTitle("My pay") }];

/** Payslips (tap one to open it, download the PDF) and the employee's own bank, super and tax details. */
export default function PortalPay() {
  const { user } = useAuth();
  const toast = useToast();
  const list = useQuery(() => myPayApi.payslips().then((r) => r.payslips), []);
  const details = useQuery(() => myPayApi.payDetails().then((r) => r.payDetails), []);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const slip = useQuery(() => (open ? myPayApi.payslip(open).then((r) => r.payslip) : Promise.resolve(null)), [open]);

  return (
    <>
      {open ? (
        <PortalCard
          title="Payslip"
          action={
            <Button size="sm" variant="text" leftIcon="arrow_back" onClick={() => setOpen(null)}>
              All payslips
            </Button>
          }
        >
          <Loadable query={slip}>
            {(p) =>
              p && (
                <PayslipView
                  payslip={p}
                  actions={
                    <ButtonLink size="md" fullWidth leftIcon="download" to={myPayApi.pdfUrl(p.id)} reloadDocument download>
                      Download PDF
                    </ButtonLink>
                  }
                />
              )
            }
          </Loadable>
        </PortalCard>
      ) : (
        <PortalCard title="Payslips">
          <Loadable query={list}>
            {(rows) =>
              rows.length ? (
                <div className="flex flex-col">
                  {rows.map((r) => (
                    <button key={r.id} type="button" onClick={() => setOpen(r.id)} className="flex items-center gap-3 border-b border-line py-3 text-left last:border-b-0">
                      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-500">
                        <Icon name="receipt_long" size={20} filled />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="type-label font-bold text-heading">{periodLabel(r.periodStart, r.periodEnd)}</div>
                        <div className="type-caption text-muted">{hours(r.hours)} · gross {money(r.gross)}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-display text-sm font-bold text-heading">{money(r.net)}</div>
                        <div className="type-caption text-muted">net</div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="type-caption text-muted">Your payslips appear here after each pay run.</p>
              )
            }
          </Loadable>
        </PortalCard>
      )}

      <PortalCard
        title="Bank, super & tax"
        action={
          <Button size="sm" variant="text" leftIcon="edit" onClick={() => setEditing(true)}>
            Update
          </Button>
        }
      >
        <Loadable query={details}>
          {(d) => (
            <>
              <dl className="flex flex-col">
                {[
                  ["Paid into", maskedAccount(d.bankAccount)],
                  ["Super fund", d.superFund?.name ?? "Employer's default fund"],
                  ["Tax file number", d.tfnLast3 ? `••• ••• ${d.tfnLast3}` : <Badge tone="danger">Not provided — top tax rate applies</Badge>],
                  ["Tax-free threshold", d.taxFreeThreshold ? "Claimed" : "Not claimed"],
                  ["HECS/HELP", d.hasHecsHelp ? "Yes — extra withholding" : "No"],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
                    <dt className="type-caption text-muted">{label}</dt>
                    <dd className="text-right type-label font-bold text-heading">{value}</dd>
                  </div>
                ))}
              </dl>
              <PayDetailsDialog
                open={editing}
                name={user?.fullName ?? ""}
                current={d}
                onClose={() => setEditing(false)}
                onSubmit={async (input) => {
                  await myPayApi.updatePayDetails(input);
                  setEditing(false);
                  toast("Pay details saved — they apply from your next pay run");
                  await details.reload();
                }}
              />
            </>
          )}
        </Loadable>
      </PortalCard>
    </>
  );
}
