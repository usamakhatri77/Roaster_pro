import { useState } from "react";
import { Alert, Avatar, ButtonLink, Button, SelectField, WidgetCard, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { PAY_RUN_STATUS, PayslipView, payrollApi, periodLabel } from "~/features/payroll";
import { Loadable, PageHeader, RequirePermission } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";
import { cn } from "~/lib/cn";
import { money } from "~/lib/format";

export const meta = () => [{ title: pageTitle("Payslips") }];

export default function PayslipsRoute() {
  return (
    <RequirePermission permission="runPayroll">
      <PayslipsPage />
    </RequirePermission>
  );
}

/** Payslip archive by pay run, with a Fair Work payslip for the selected person. */
function PayslipsPage() {
  const toast = useToast();
  const runs = useQuery(() => payrollApi.runs().then((r) => r.runs.filter((x) => x.status !== "draft")), []);
  const [runFrom, setRunFrom] = useState<string | null>(null);
  const from = runFrom ?? runs.data?.[0]?.periodStart ?? null;
  const run = useQuery(() => (from ? payrollApi.overview(from).then((o) => o.run) : Promise.resolve(null)), [from]);
  const [selected, setSelected] = useState<string | null>(null);
  const itemId = selected && run.data?.items.some((i) => i.id === selected) ? selected : (run.data?.items[0]?.id ?? null);
  const slip = useQuery(() => (itemId ? payrollApi.payslip(itemId).then((r) => r.payslip) : Promise.resolve(null)), [itemId]);

  const resend = useAction(async (id: string, name: string) => {
    const r = await payrollApi.resend(id);
    toast(r.sentTo ? `Payslip re-sent to ${r.sentTo} and ${name.split(" ")[0]}'s portal` : `Payslip re-published to ${name.split(" ")[0]}'s portal (no email on file)`);
    await slip.reload();
  });

  return (
    <>
      <PageHeader title="Payslips" description="Fortnightly runs, most recent first. Payslips reach the employee portal when STP is lodged." />
      <Loadable query={runs}>
        {(list) =>
          list.length ? (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
              <WidgetCard title="Payslip archive" subtitle={run.data ? `${periodLabel(run.data.periodStart, run.data.periodEnd)} · ${PAY_RUN_STATUS[run.data.status].label}` : undefined}>
                <SelectField
                  label="Pay run"
                  value={from ?? ""}
                  onValueChange={(v) => {
                    setRunFrom(v);
                    setSelected(null);
                  }}
                  options={list.map((r) => ({ value: r.periodStart, label: `${periodLabel(r.periodStart, r.periodEnd)} · ${money(r.totals.net)}` }))}
                  className="mb-4"
                />
                <Loadable query={run}>
                  {(r) => (
                    <div className="flex flex-col gap-2">
                      {r?.items.map((i) => {
                        const on = i.id === itemId;
                        return (
                          <button
                            key={i.id}
                            type="button"
                            onClick={() => setSelected(i.id)}
                            aria-pressed={on}
                            className={cn("flex items-center gap-3 rounded-md px-3.5 py-3 text-left transition-colors", on ? "bg-brand-500 text-white" : "bg-sunken hover:bg-brand-50")}
                          >
                            <Avatar name={i.employee.name} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className={cn("truncate type-label font-bold", on ? "text-white" : "text-heading")}>{i.employee.name}</div>
                              <div className={cn("truncate type-caption", on ? "text-white/80" : "text-muted")}>{i.employee.outlet || i.employee.position}</div>
                            </div>
                            <div className="text-right">
                              <div className={cn("font-display text-sm font-bold", on ? "text-white" : "text-heading")}>{money(i.net)}</div>
                              <div className={cn("type-caption", on ? "text-white/80" : "text-muted")}>net</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </Loadable>
              </WidgetCard>

              <Loadable query={slip}>
                {(p) =>
                  p ? (
                    <WidgetCard title={`${p.employee.name} — payslip`} subtitle={`Fair Work compliant payslip · period ${periodLabel(p.run.periodStart, p.run.periodEnd)}`}>
                      <PayslipView
                        payslip={p}
                        actions={
                          <>
                            <ButtonLink size="md" leftIcon="download" to={payrollApi.payslipPdfUrl(p.id)} reloadDocument download>
                              Download PDF
                            </ButtonLink>
                            {p.run.status === "completed" && (
                              <Button size="md" variant="secondary" leftIcon="mail" loading={resend.pending} onClick={() => void resend.run(p.id, p.employee.name)}>
                                Resend to employee
                              </Button>
                            )}
                            {p.sentAt && <span className="self-center type-caption text-muted">Last sent {new Date(p.sentAt).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" })}</span>}
                          </>
                        }
                      />
                    </WidgetCard>
                  ) : (
                    <Alert tone="neutral">Choose a payslip.</Alert>
                  )
                }
              </Loadable>
            </div>
          ) : (
            <Alert tone="neutral" title="No payslips yet" action={<ButtonLink size="sm" variant="text" to="/pay-run">Go to pay run</ButtonLink>}>
              Payslips appear here once a pay run is approved.
            </Alert>
          )
        }
      </Loadable>
    </>
  );
}
