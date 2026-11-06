import { useState } from "react";
import { Button, IconTile, Meter, SegmentedControl, StatCard, WidgetCard, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { LeaveRequestRow, leaveApi, type LeaveStatus, type LeaveSummary } from "~/features/leave";
import { Loadable, PageHeader, RequirePermission } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";
import { formatDay } from "~/lib/dates";
import { money0, plural } from "~/lib/format";

export const meta = () => [{ title: pageTitle("Leave") }];

type Filter = "pending" | "approved" | "all";

export default function LeaveRoute() {
  return (
    <RequirePermission permission="manageLeave">
      <LeavePage />
    </RequirePermission>
  );
}

/** Leave requests to decide, leave liability at cost and upcoming public holidays. */
function LeavePage() {
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>("pending");
  const [busy, setBusy] = useState<string | null>(null);
  const summary = useQuery(() => leaveApi.summary(), []);
  const requests = useQuery(() => leaveApi.list(filter as LeaveStatus | "all").then((r) => r.requests), [filter]);

  const decide = useAction(async (id: string, approve: boolean) => {
    setBusy(id);
    try {
      const r = await leaveApi.decide(id, approve);
      toast(approve ? `Leave approved${r.openedShifts ? ` — ${plural(r.openedShifts, "shift")} moved to open shifts` : ""}` : "Leave declined");
      await Promise.all([requests.reload(), summary.reload()]);
    } finally {
      setBusy(null);
    }
  });

  return (
    <>
      <PageHeader title="Leave" description="Approving leave deducts the balance and moves the person's rostered shifts to open shifts automatically." />
      <Loadable query={summary}>
        {(s) => (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-5">
            <StatCard label="Pending requests" value={s.pending} icon="pending_actions" />
            <StatCard label="On leave this week" value={s.onLeaveThisWeek} variant="brand" />
            <StatCard label="Annual leave liability" value={money0(s.liability.annual + s.liability.loading)} icon="savings" />
            <StatCard label="Low balances" value={s.lowBalances} icon="warning" hint="Under 8h of annual leave" />
          </div>
        )}
      </Loadable>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <WidgetCard
          title="Leave requests"
          subtitle={summary.data ? `${summary.data.pending} pending · approvals block roster slots automatically` : undefined}
          action={
            <SegmentedControl
              label="Show"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "pending", label: "Pending" },
                { value: "approved", label: "Approved" },
                { value: "all", label: "All" },
              ]}
            />
          }
        >
          <Loadable query={requests}>
            {(list) =>
              list.length ? (
                <div className="flex flex-col gap-2.5">
                  {list.map((r) => (
                    <LeaveRequestRow
                      key={r.id}
                      request={r}
                      actions={
                        <>
                          <Button size="sm" loading={busy === r.id && decide.pending} disabled={Boolean(busy)} onClick={() => void decide.run(r.id, true)}>
                            Approve
                          </Button>
                          <Button size="sm" variant="secondary" tone="danger" disabled={Boolean(busy)} onClick={() => void decide.run(r.id, false)}>
                            Decline
                          </Button>
                        </>
                      }
                    />
                  ))}
                </div>
              ) : (
                <p className="type-caption text-muted">{filter === "pending" ? "No leave waiting for a decision." : "No leave requests yet."}</p>
              )
            }
          </Loadable>
        </WidgetCard>

        <Loadable query={summary}>{(s) => <LiabilityAndHolidays summary={s} />}</Loadable>
      </div>
    </>
  );
}

function LiabilityAndHolidays({ summary: s }: { summary: LeaveSummary }) {
  const rows = [
    { label: "Annual leave", value: s.liability.annual },
    { label: "Long service leave", value: s.liability.longService },
    { label: "Personal / carer's", value: s.liability.personal },
    { label: "Leave loading (17.5%)", value: s.liability.loading },
  ];
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] items-start gap-5">
      <WidgetCard title="Leave liability" subtitle="Accrued entitlement at today's rates">
        <div className="flex flex-col gap-3">
          {rows.map((r) => (
            <div key={r.label}>
              <div className="mb-1.5 flex justify-between type-label text-body">
                <span>{r.label}</span>
                <span className="font-bold text-heading">{money0(r.value)}</span>
              </div>
              <Meter label={`${r.label}: ${money0(r.value)}`} max={max} segments={[{ value: r.value, className: "bg-brand-500", label: r.label }]} />
            </div>
          ))}
        </div>
      </WidgetCard>
      <WidgetCard title="Public holidays" subtitle="Next 90 days">
        {s.holidays.length ? (
          <div className="flex flex-col gap-3">
            {s.holidays.map((h) => (
              <div key={h.date} className="flex items-center gap-3">
                <IconTile icon="event" size="md" />
                <div className="min-w-0 flex-1">
                  <div className="type-label font-bold text-heading">{h.name}</div>
                  <div className="type-caption text-muted">
                    {formatDay(h.date)} {h.date.slice(0, 4)} · {h.multiplier}× penalty applies
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="type-caption text-muted">No public holidays in the next 90 days.</p>
        )}
      </WidgetCard>
    </div>
  );
}
