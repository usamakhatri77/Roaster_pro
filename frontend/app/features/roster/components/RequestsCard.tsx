import { Button, Icon, WidgetCard } from "~/components/ui";
import { REQUEST_TYPE, useWorkforce, type ShiftRequest } from "~/features/workforce";
import { formatDay } from "~/lib/dates";

export interface RequestsCardProps {
  requests: ShiftRequest[];
  editable: boolean;
  busyId: string | null;
  onDecide: (request: ShiftRequest, approve: boolean) => void;
}

const describe = (r: ShiftRequest) =>
  r.type === "swap" ? `${r.requester.name} → ${r.target?.name}` : r.type === "claim" ? `${r.requester.name} wants to pick this up` : `${r.requester.name} wants to give this away`;

/** Pending swap / give-away / pick-up requests from the employee portal. */
export function RequestsCard({ requests, editable, busyId, onDecide }: RequestsCardProps) {
  const { outletName } = useWorkforce();
  return (
    <WidgetCard title="Shift requests" subtitle={requests.length ? `${requests.length} awaiting approval` : "No requests waiting"} padding="md">
      <ul className="flex flex-col gap-3">
        {requests.map((r) => (
          <li key={r.id} className="rounded-md bg-gray-100 px-3.5 py-3">
            <div className="flex items-center gap-2 type-caption font-bold text-brand-500">
              <Icon name={REQUEST_TYPE[r.type].icon} size={16} />
              {REQUEST_TYPE[r.type].label}
            </div>
            <div className="mt-0.5 type-label font-bold text-heading">{describe(r)}</div>
            {r.shift && (
              <div className="type-caption text-body">
                {formatDay(r.shift.date)} · {r.shift.start}–{r.shift.end} · {outletName(r.shift.outlet)}
              </div>
            )}
            {r.note && <div className="mt-1 type-caption text-muted italic">“{r.note}”</div>}
            {editable && (
              <div className="mt-2.5 flex gap-2">
                <Button size="sm" tone="success" variant="subtle" leftIcon="check" loading={busyId === r.id} onClick={() => onDecide(r, true)}>
                  Approve
                </Button>
                <Button size="sm" tone="danger" variant="subtle" disabled={busyId === r.id} onClick={() => onDecide(r, false)}>
                  Decline
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </WidgetCard>
  );
}
