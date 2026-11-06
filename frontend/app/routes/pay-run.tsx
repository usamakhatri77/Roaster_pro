import { useState } from "react";
import { useSearchParams } from "react-router";
import { Alert, Badge, Button, ButtonLink, DetailList, Icon, SelectField, StatCard, WidgetCard, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { PAY_RUN_STATUS, PayRunTable, PaySteps, longDate, payrollApi, periodLabel, type PayRun, type PayStep, type PayrollOverview } from "~/features/payroll";
import { Loadable, PageHeader, RequirePermission } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";
import { addDays } from "~/lib/dates";
import { hours, money, plural } from "~/lib/format";

export const meta = () => [{ title: pageTitle("Pay run") }];

export default function PayRunRoute() {
  return (
    <RequirePermission permission="runPayroll">
      <PayRunPage />
    </RequirePermission>
  );
}

/** Which step a run is on: 0 verify hours, 1 preview, 2 disburse + report. */
const stepOf = (run: PayRun | null) => (!run ? 0 : run.status === "draft" ? 1 : 2);

function steps(run: PayRun | null, view: number): PayStep[] {
  const st = (i: number): PayStep["status"] => (stepOf(run) > i || (i === 3 && run?.stp) ? "done" : view === i || (view === 2 && i === 3) ? "current" : "waiting");
  return [
    { label: "Verify hours", state: stepOf(run) > 0 ? "Complete" : "In progress", status: st(0) },
    { label: "Preview pay", state: stepOf(run) > 1 ? "Approved" : run ? "In progress" : "Waiting", status: st(1) },
    { label: "ABA disbursement", state: run?.aba ? "Generated" : run?.status === "approved" ? "Ready" : "Waiting", status: run?.aba ? "done" : st(2) },
    { label: "STP to ATO", state: run?.stp ? "Lodged" : run?.aba ? "Ready" : "Waiting", status: run?.stp ? "done" : run?.aba ? "current" : "waiting" },
  ];
}

/**
 * The four-step pay run from the design: verify hours → preview gross to net → ABA bank file →
 * STP report. The period is in the URL (?from=) so a run can be shared or revisited.
 */
function PayRunPage() {
  const [params, setParams] = useSearchParams();
  const from = params.get("from") ?? undefined;
  const overview = useQuery(() => payrollApi.overview(from), [from]);
  const [backToHours, setBackToHours] = useState(false);
  const toast = useToast();

  const setPeriod = (next: string) => {
    setBackToHours(false);
    setParams({ from: next }, { replace: true });
  };
  const done = async (message: string) => {
    toast(message);
    setBackToHours(false);
    await overview.reload();
  };

  const calculate = useAction(async (periodFrom: string) => {
    const { run } = await payrollApi.calculate(periodFrom);
    await done(`Gross to net calculated for ${plural(run.items.length, "employee")}`);
  });
  const discard = useAction(async (id: string) => {
    await payrollApi.discard(id);
    await done("Draft pay run discarded");
  });
  const approve = useAction(async (id: string) => {
    await payrollApi.approve(id);
    await done("Pay run approved and locked");
  });
  const aba = useAction(async (id: string) => {
    await payrollApi.generateAba(id);
    await done("ABA file generated and validated");
  });
  const stp = useAction(async (id: string) => {
    const { run } = await payrollApi.lodgeStp(id);
    await done(`STP event accepted · payslips sent to ${plural(run.items.length, "employee")}`);
  });

  return (
    <>
      <PageHeader title="Pay run" description="Verify hours, calculate gross to net, disburse via ABA and report to the ATO through Single Touch Payroll." />
      <Loadable query={overview}>
        {(o) => {
          const run = o.run;
          const view = backToHours && run?.status === "draft" ? 0 : stepOf(run);
          return (
            <div className="flex flex-col gap-5">
              <PaySteps steps={steps(run, view)} />
              <PeriodPicker overview={o} onChange={setPeriod} />

              {view === 0 && (
                <WidgetCard title="Step 1 — Verify hours" subtitle={`Pay period ${periodLabel(o.period.from, o.period.to)} · ${plural(o.hours.employees, "employee")} across ${plural(o.hours.outlets, "outlet")}`}>
                  <div className="mb-[18px] grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
                    {[
                      ["Approved hours", hours(o.hours.paidHours)],
                      ["Overtime", hours(o.hours.overtimeHours)],
                      ["Penalty hours", hours(o.hours.penaltyHours)],
                      ["Paid leave", hours(o.hours.leaveHours)],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-md bg-sunken px-[18px] py-4">
                        <div className="type-caption text-muted">{label}</div>
                        <div className="type-metric text-heading">{value}</div>
                      </div>
                    ))}
                  </div>
                  <Alert
                    tone={o.hours.unapproved ? "warning" : "success"}
                    className="mb-[18px]"
                    action={
                      o.hours.unapproved ? (
                        <ButtonLink size="sm" variant="text" to={`/timesheets?from=${o.period.from}&days=14`}>
                          Open timesheets
                        </ButtonLink>
                      ) : undefined
                    }
                  >
                    {o.hours.unapproved
                      ? `${plural(o.hours.unapproved, "timesheet")} still unapproved${o.hours.unapprovedPeople.length ? ` (${o.hours.unapprovedPeople.join(", ")})` : ""} — approve them before calculating pay.`
                      : o.hours.entries
                        ? "All timesheets approved. Hours are ready to pay."
                        : "No approved hours in this period yet."}
                  </Alert>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button leftIcon="calculate" loading={calculate.pending} disabled={Boolean(o.hours.unapproved) || (!o.hours.entries && !o.hours.leaveHours)} onClick={() => void calculate.run(o.period.from)}>
                      {run ? "Recalculate gross to net" : "Calculate gross to net"}
                    </Button>
                    {run && (
                      <Button variant="secondary" onClick={() => setBackToHours(false)}>
                        Back to preview
                      </Button>
                    )}
                    {o.period.to >= o.today && <span className="type-caption text-muted">This period ends {longDate(o.period.to)} — hours can still change until then.</span>}
                  </div>
                </WidgetCard>
              )}

              {view === 1 && run && (
                <WidgetCard title="Step 2 — Pay run preview" subtitle="Award rates, PAYG per ATO Schedule 1, super at 12% of ordinary time earnings" action={<Badge tone={PAY_RUN_STATUS[run.status].tone}>{PAY_RUN_STATUS[run.status].label}</Badge>}>
                  <div className="mb-[18px]">
                    <PayRunTable run={run} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button leftIcon="check_circle" loading={approve.pending} onClick={() => void approve.run(run.id)}>
                      Approve pay run
                    </Button>
                    <Button variant="secondary" onClick={() => setBackToHours(true)}>
                      Back to hours
                    </Button>
                    <Button variant="text" tone="danger" loading={discard.pending} onClick={() => void discard.run(run.id)}>
                      Discard draft
                    </Button>
                    <span className="type-caption text-muted">Approval locks the period, processes timesheets, accrues leave and enables ABA and STP.</span>
                  </div>
                </WidgetCard>
              )}

              {view === 2 && run && (
                <>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-5">
                    <StatCard label="Gross" value={money(run.totals.gross)} icon="payments" />
                    <StatCard label="PAYG withheld" value={money(run.totals.payg)} icon="account_balance" />
                    <StatCard label="Super" value={money(run.totals.super)} icon="savings" />
                    <StatCard label="Net to employees" value={money(run.totals.net)} variant="brand" />
                  </div>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,360px),1fr))] items-start gap-5">
                    <WidgetCard title="Step 3 — Disburse via ABA" subtitle="Bank-compliant file for electronic salary payments">
                      <div className="flex flex-col gap-3.5">
                        <Alert tone="success" icon="verified">
                          Pay run approved{run.approvedBy ? ` by ${run.approvedBy}` : ""}
                          {run.approvedAt ? ` · ${new Date(run.approvedAt).toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}` : ""}
                        </Alert>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-md bg-sunken px-4 py-3.5">
                            <div className="type-caption text-muted">Total net</div>
                            <div className="type-metric text-heading">{money(run.totals.net)}</div>
                          </div>
                          <div className="rounded-md bg-sunken px-4 py-3.5">
                            <div className="type-caption text-muted">Credit records</div>
                            <div className="type-metric text-heading">{run.items.length}</div>
                          </div>
                        </div>
                        {run.aba ? (
                          <>
                            <pre className="overflow-x-auto rounded-md bg-brand-50 px-4 py-3.5 font-mono text-[11px] leading-relaxed text-body">{run.aba.preview}</pre>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <ButtonLink size="md" leftIcon="download" to={payrollApi.abaUrl(run.id)} reloadDocument download>
                                Download ABA file
                              </ButtonLink>
                              <Badge tone="success" icon="check_circle">
                                Format validated
                              </Badge>
                              <span className="type-caption text-muted">{run.aba.fileName}</span>
                            </div>
                          </>
                        ) : (
                          <Button leftIcon="account_balance" loading={aba.pending} onClick={() => void aba.run(run.id)}>
                            Generate ABA file
                          </Button>
                        )}
                        <p className="type-caption text-muted">Upload it to your bank's bulk payments. Missing bank details show here as an error — fix them in Team → Pay details or Settings.</p>
                      </div>
                    </WidgetCard>

                    <WidgetCard title="Step 4 — Report to the ATO" subtitle="Single Touch Payroll Phase 2 pay event">
                      <div className="flex flex-col gap-3.5">
                        <DetailList
                          items={[
                            { label: "Submission type", value: "Submit · STP Phase 2" },
                            { label: "Gross payments", value: money(run.totals.gross) },
                            { label: "PAYG withheld", value: money(run.totals.payg) },
                            { label: "Superannuation liability", value: money(run.totals.super) },
                            { label: "Payees", value: run.items.length },
                            { label: "Pay date", value: longDate(run.payDate) },
                          ]}
                        />
                        {run.stp ? (
                          <>
                            <div className="flex flex-col gap-1.5 rounded-md bg-green-100 p-4">
                              <div className="flex items-center gap-2 type-label font-bold text-heading">
                                <Icon name="task_alt" size={18} filled className="text-green-500" />
                                {run.stp.mode === "simulate" ? "Pay event recorded (simulated)" : "Accepted by the ATO"}
                              </div>
                              <span className="type-caption text-body">
                                Receipt {run.stp.receipt} · payslips sent to {plural(run.items.length, "employee")}.
                                {run.stp.mode === "simulate" && " Nothing was sent to the ATO — connect a sending service provider to lodge for real."}
                              </span>
                            </div>
                            <Button variant="secondary" leftIcon="restart_alt" onClick={() => setPeriod(addDays(run.periodStart, 14))}>
                              Start the next pay run
                            </Button>
                          </>
                        ) : (
                          <Button leftIcon="cloud_upload" disabled={!run.aba} loading={stp.pending} onClick={() => void stp.run(run.id)}>
                            Submit STP event
                          </Button>
                        )}
                      </div>
                    </WidgetCard>
                  </div>
                  <WidgetCard title="Pay run detail" subtitle={`${periodLabel(run.periodStart, run.periodEnd)} · paid ${longDate(run.payDate)}`}>
                    <PayRunTable run={run} />
                  </WidgetCard>
                </>
              )}
            </div>
          );
        }}
      </Loadable>
    </>
  );
}

/** Choose which fortnight to run; shows each period's status. */
function PeriodPicker({ overview: o, onChange }: { overview: PayrollOverview; onChange: (from: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SelectField
        variant="pill"
        label="Pay period"
        leftIcon="date_range"
        value={o.period.from}
        onValueChange={onChange}
        className="min-w-[300px]"
        options={o.periods.map((p) => ({
          value: p.from,
          label: `${periodLabel(p.from, p.to)}${p.current ? " · current" : ""}${p.status ? ` · ${PAY_RUN_STATUS[p.status].label}` : ""}`,
        }))}
      />
      <span className="type-caption text-muted">Paid {longDate(o.period.payDate)}</span>
    </div>
  );
}
