import { useState } from "react";
import { Badge, Button, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { PortalCard, RequestDialog, ShiftRow } from "~/features/portal";
import { Loadable, PeriodNavigator, REQUEST_STATUS, REQUEST_TYPE, portalApi, usePeriod, useWorkforce, type RequestType, type Shift } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";
import { formatDay } from "~/lib/dates";

export const meta = () => [{ title: pageTitle("My roster") }];

/** Published shifts by week, swap / give-away requests, and the open-shift marketplace. */
export default function PortalRoster() {
  const toast = useToast();
  const { today } = useWorkforce();
  const { from, to, days, setPeriod } = usePeriod(7, [7]);
  const [request, setRequest] = useState<{ type: RequestType; shift: Shift } | null>(null);

  const mine = useQuery(() => portalApi.roster(from, to).then((r) => r.shifts), [from, to]);
  const extras = useQuery(
    () => Promise.all([portalApi.openShifts(), portalApi.requests(), portalApi.colleagues()]).then(([o, r, c]) => ({ open: o.shifts, requests: r.requests, colleagues: c.colleagues })),
    [],
  );
  const cancel = useAction(async (id: string) => {
    await portalApi.cancelRequest(id);
    toast("Request cancelled");
    await extras.reload();
  });

  const pendingFor = (shiftId: string) => extras.data?.requests.find((r) => r.status === "pending" && r.shift?.id === shiftId);

  return (
    <>
      <PortalCard>
        <PeriodNavigator from={from} days={days} onChange={setPeriod} />
      </PortalCard>

      <PortalCard title="My shifts">
        <Loadable query={mine}>
          {(shifts) =>
            shifts.length ? (
              shifts.map((s) => {
                const pending = pendingFor(s.id);
                const future = s.date >= today;
                return (
                  <ShiftRow
                    key={s.id}
                    shift={s}
                    aside={pending ? <Badge tone="warning">{REQUEST_TYPE[pending.type].label} pending</Badge> : undefined}
                    footer={
                      future && !pending ? (
                        <div className="flex gap-2">
                          <Button size="sm" variant="subtle" leftIcon="swap_horiz" onClick={() => setRequest({ type: "swap", shift: s })}>
                            Swap
                          </Button>
                          <Button size="sm" variant="text" onClick={() => setRequest({ type: "release", shift: s })}>
                            Give away
                          </Button>
                        </div>
                      ) : undefined
                    }
                  />
                );
              })
            ) : (
              <p className="type-caption text-muted">No published shifts this week.</p>
            )
          }
        </Loadable>
      </PortalCard>

      <Loadable query={extras}>
        {({ open, requests }) => (
          <>
            <PortalCard title="Open shifts" action={<span className="type-caption text-muted">Pick up extra hours</span>}>
              {open.length ? (
                open.map((s) => {
                  const pending = pendingFor(s.id);
                  return (
                    <ShiftRow
                      key={s.id}
                      shift={s}
                      aside={
                        pending ? (
                          <Badge tone="warning">Requested</Badge>
                        ) : (
                          <Button size="sm" variant="subtle" onClick={() => setRequest({ type: "claim", shift: s })}>
                            Pick up
                          </Button>
                        )
                      }
                      footer={s.matchesSkills === false ? <span className="type-caption text-amber-700">Outside your usual position</span> : undefined}
                    />
                  );
                })
              ) : (
                <p className="type-caption text-muted">No open shifts right now.</p>
              )}
            </PortalCard>

            {requests.length > 0 && (
              <PortalCard title="My requests">
                <ul>
                  {requests.slice(0, 10).map((r) => (
                    <li key={r.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                      <div className="min-w-0 flex-1">
                        <div className="type-label font-bold text-heading">
                          {REQUEST_TYPE[r.type].label}
                          {r.target && ` with ${r.target.name}`}
                        </div>
                        <div className="type-caption text-muted">
                          {r.shift ? `${formatDay(r.shift.date)} · ${r.shift.start}–${r.shift.end}` : "Shift removed"}
                          {r.decisionNote && ` · “${r.decisionNote}”`}
                        </div>
                      </div>
                      {r.status === "pending" ? (
                        <Button size="sm" variant="text" tone="danger" disabled={cancel.pending} onClick={() => void cancel.run(r.id)}>
                          Cancel
                        </Button>
                      ) : (
                        <Badge tone={REQUEST_STATUS[r.status].tone}>{REQUEST_STATUS[r.status].label}</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              </PortalCard>
            )}
          </>
        )}
      </Loadable>

      <RequestDialog
        request={request}
        colleagues={extras.data?.colleagues ?? []}
        onClose={() => setRequest(null)}
        onSent={(m) => {
          setRequest(null);
          toast(m);
          void extras.reload();
        }}
      />
    </>
  );
}
