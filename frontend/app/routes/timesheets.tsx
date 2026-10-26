import { useState } from "react";
import { Button, ButtonLink, SegmentedControl, StatCard, WidgetCard, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { useAuth } from "~/features/auth";
import { GeofenceAlertsCard, OvertimeAlertsCard, QueryDialog, TimesheetTable } from "~/features/timesheets";
import { Loadable, PageHeader, PeriodNavigator, can, usePeriod, useWorkforce, workforceApi, type TimeEntry } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";
import { formatRange } from "~/lib/dates";
import { hours, plural, signedHours } from "~/lib/format";

export const meta = () => [{ title: pageTitle("Timesheets") }];

type Filter = "all" | "pending" | "approved" | "processed";
const FILTERS: Record<Filter, (e: TimeEntry) => boolean> = {
  all: () => true,
  pending: (e) => e.status === "submitted" || e.status === "queried" || e.status === "open",
  approved: (e) => e.status === "approved",
  processed: (e) => e.status === "processed",
};

export default function TimesheetsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const { timeZone, matchesOutlet } = useWorkforce();
  const { from, to, days, setPeriod } = usePeriod(14);
  const [filter, setFilter] = useState<Filter>("all");
  const [querying, setQuerying] = useState<TimeEntry | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const canApprove = can(user, "approveTimesheets");
  const canProcess = can(user, "processTimesheets");

  const data = useQuery(
    () =>
      Promise.all([workforceApi.timesheets({ from, to }), workforceApi.timesheetSummary(from, to), workforceApi.geofenceAlerts(from, to)]).then(([t, summary, g]) => ({
        entries: t.entries,
        summary,
        alerts: g.alerts,
      })),
    [from, to],
  );

  const approveOne = useAction(async (e: TimeEntry) => {
    setBusyId(e.id);
    try {
      await workforceApi.approve({ ids: [e.id] });
      await data.reload();
    } finally {
      setBusyId(null);
    }
  });
  const approveClean = useAction(async () => {
    const r = await workforceApi.approve({ from, to, cleanOnly: true });
    toast(r.approved ? `${plural(r.approved, "clean timesheet")} approved` : "No clean timesheets to approve");
    await data.reload();
  });
  const sendQuery = useAction(async (note: string) => {
    if (!querying) return;
    await workforceApi.query(querying.id, note);
    toast(`Query sent to ${querying.employee.name}`);
    setQuerying(null);
    await data.reload();
  });
  const processApproved = useAction(async (ids: string[]) => {
    const r = await workforceApi.process(ids);
    toast(`${plural(r.processed, "timesheet")} locked for the pay run`);
    await data.reload();
  });

  return (
    <>
      <PageHeader title="Timesheets" description="Actual hours captured at clock-in, checked against the published roster and each outlet's geofence." outletPicker />
      <Loadable query={data}>
        {({ entries, summary, alerts }) => {
          const inOutlet = entries.filter((e) => matchesOutlet(e.outlet.id));
          const visible = inOutlet.filter(FILTERS[filter]);
          const pendingCount = inOutlet.filter((e) => e.status === "submitted" || e.status === "queried").length;
          const flagged = inOutlet.filter((e) => !e.clean && e.status === "submitted").length;
          const approvedIds = inOutlet.filter((e) => e.status === "approved").map((e) => e.id);
          return (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-5">
                <StatCard label="Pending approvals" value={summary.pending} icon="pending_actions" />
                <StatCard label="Overtime flagged" value={hours(summary.overtimeHours, 2)} variant="brand" hint={`${hours(summary.paidHours)} paid in total`} />
                <StatCard label="Geofence alerts" value={summary.geofenceAlerts} icon="gpp_maybe" />
                <StatCard label="Actual vs rostered" value={signedHours(summary.varianceHours)} icon="compare_arrows" />
              </div>

              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
                <WidgetCard title="Timesheets" subtitle={`Rostered vs actual for ${formatRange(from, to)}`}>
                  <div className="mb-4 flex flex-col gap-4">
                    <PeriodNavigator from={from} days={days} onChange={setPeriod} lengths={[7, 14]} />
                    <div className="flex flex-wrap items-center gap-2.5">
                      {canApprove && (
                        <Button size="sm" leftIcon="done_all" loading={approveClean.pending} disabled={!pendingCount} onClick={() => void approveClean.run()}>
                          Approve all clean
                        </Button>
                      )}
                      {canProcess && (
                        <Button size="sm" leftIcon="lock" variant="secondary" loading={processApproved.pending} disabled={!approvedIds.length} onClick={() => void processApproved.run(approvedIds)}>
                          Process {approvedIds.length || ""} approved
                        </Button>
                      )}
                      <ButtonLink size="sm" variant="secondary" leftIcon="table_view" to={workforceApi.exportUrl(from, to)} reloadDocument download>
                        Export for Excel
                      </ButtonLink>
                      <span className="type-caption text-muted">
                        {pendingCount ? `${pendingCount} awaiting review${flagged ? ` · ${flagged} flagged must be actioned individually` : ""}` : "All timesheets actioned."}
                      </span>
                    </div>
                    <SegmentedControl
                      label="Show"
                      value={filter}
                      onChange={setFilter}
                      options={[
                        { value: "all", label: "All" },
                        { value: "pending", label: "Pending" },
                        { value: "approved", label: "Approved" },
                        { value: "processed", label: "Processed" },
                      ]}
                      className="max-w-[440px]"
                    />
                  </div>
                  <TimesheetTable entries={visible} canApprove={canApprove} busyId={busyId} onApprove={(e) => void approveOne.run(e)} onQuery={setQuerying} />
                </WidgetCard>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] items-start gap-5">
                  <OvertimeAlertsCard alerts={summary.overtimeAlerts} />
                  <GeofenceAlertsCard alerts={alerts.filter((a) => matchesOutlet(a.outlet?.id))} timeZone={timeZone} />
                </div>
              </div>
              <QueryDialog entry={querying} pending={sendQuery.pending} onClose={() => setQuerying(null)} onSubmit={(n) => void sendQuery.run(n)} />
            </div>
          );
        }}
      </Loadable>
    </>
  );
}
