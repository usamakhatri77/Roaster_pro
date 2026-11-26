import { Badge, Button, Icon, useToast } from "~/components/ui";
import type { BankChangeRequestResponse } from "../api";
import { bankAccountApi } from "../api";

const typeLabel = { add: "Add account", update: "Update account", remove: "Remove account" } as const;

export function PendingRequestsList({ requests, onReviewed }: { requests: BankChangeRequestResponse[]; onReviewed: () => void }) {
  const toast = useToast();

  const review = async (id: string, approved: boolean) => {
    await bankAccountApi.reviewRequest(id, { approved });
    toast(approved ? "Bank change approved" : "Bank change rejected");
    onReviewed();
  };

  if (!requests.length) {
    return <p className="type-caption text-muted">No pending bank change requests.</p>;
  }

  return (
    <div className="flex flex-col">
      {requests.map((r) => (
        <div key={r.id} className="flex items-start gap-3 border-b border-line py-3 last:border-b-0">
          <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-warning-50 text-warning-500">
            <Icon name="swap_horiz" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="type-label font-bold text-heading">{r.employee.name}</div>
            <div className="type-caption text-muted">
              {typeLabel[r.type]} · {r.proposed ? `${r.proposed.bsb} •••• ${r.proposed.last4}` : ""}
              {r.proposed?.splitType && r.proposed.splitType !== "remainder" ? ` · ${r.proposed.splitType} ${r.proposed.splitValue}` : ""}
            </div>
            <div className="type-caption text-muted">Requested by {r.requestedBy.name}</div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => review(r.id, false)}>Reject</Button>
            <Button size="sm" onClick={() => review(r.id, true)}>Approve</Button>
          </div>
        </div>
      ))}
    </div>
  );
}
