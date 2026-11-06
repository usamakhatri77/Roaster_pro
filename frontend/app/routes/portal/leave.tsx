import { Alert, Button, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { BALANCE_LABELS, LeaveRequestForm, LeaveRequestRow, myLeaveApi } from "~/features/leave";
import { PortalCard } from "~/features/portal";
import { Loadable } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";
import { hours } from "~/lib/format";

export const meta = () => [{ title: pageTitle("My leave") }];

/** Leave balances, a request form and the employee's requests (cancel while pending). */
export default function PortalLeave() {
  const toast = useToast();
  const data = useQuery(() => myLeaveApi.get(), []);
  const cancel = useAction(async (id: string) => {
    await myLeaveApi.cancel(id);
    toast("Request cancelled");
    await data.reload();
  });

  return (
    <Loadable query={data}>
      {(d) => {
        // Casuals only see leave types without a balance.
        const types = d.accrues ? d.types : d.types.filter((t) => !t.balance);
        return (
          <>
            {d.accrues ? (
              <div className="grid grid-cols-2 gap-3">
                {(["annual", "personal"] as const).map((k) => (
                  <PortalCard key={k} className="p-4">
                    <div className="type-caption text-muted">{BALANCE_LABELS[k]}</div>
                    <div className="type-metric text-heading">{hours(d.balances[k])}</div>
                  </PortalCard>
                ))}
                {d.balances.longService > 0 && (
                  <PortalCard className="col-span-2 p-4">
                    <div className="flex items-baseline justify-between">
                      <span className="type-caption text-muted">{BALANCE_LABELS.longService}</span>
                      <span className="font-display text-md font-bold text-heading">{hours(d.balances.longService)}</span>
                    </div>
                  </PortalCard>
                )}
              </div>
            ) : (
              <Alert tone="neutral" icon="info">
                As a casual you don't accrue paid leave — your rate includes a casual loading. You can still request unpaid or compassionate leave.
              </Alert>
            )}

            <PortalCard title="Apply for leave">
              <LeaveRequestForm
                types={types}
                onSubmitted={(m) => {
                  toast(m);
                  void data.reload();
                }}
              />
            </PortalCard>

            <PortalCard title="Your requests">
              {d.requests.length ? (
                <div className="flex flex-col gap-2">
                  {d.requests.map((r) => (
                    <LeaveRequestRow
                      key={r.id}
                      request={r}
                      showPerson={false}
                      actions={
                        <Button size="sm" variant="text" tone="danger" loading={cancel.pending} onClick={() => void cancel.run(r.id)}>
                          Cancel
                        </Button>
                      }
                    />
                  ))}
                </div>
              ) : (
                <p className="type-caption text-muted">No leave requests yet.</p>
              )}
            </PortalCard>
          </>
        );
      }}
    </Loadable>
  );
}
