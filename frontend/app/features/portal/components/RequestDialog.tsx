import { useEffect, useState } from "react";
import { Alert, Button, Dialog, SelectField, TextField } from "~/components/ui";
import { portalApi, REQUEST_TYPE, useWorkforce, type Colleague, type RequestType, type Shift } from "~/features/workforce";
import { ApiError } from "~/lib/api";
import { formatDay } from "~/lib/dates";

export interface RequestDialogProps {
  request: { type: RequestType; shift: Shift } | null;
  colleagues: Colleague[];
  onClose: () => void;
  onSent: (message: string) => void;
}

const COPY: Record<RequestType, { title: string; description: string; cta: string }> = {
  swap: { title: "Swap this shift", description: "Pick a colleague to take it. Your manager approves the swap; you both get notified.", cta: "Send swap request" },
  release: { title: "Give this shift away", description: "It becomes an open shift anyone can pick up, once your manager approves.", cta: "Ask to give away" },
  claim: { title: "Pick up this shift", description: "Your manager checks it fits your hours before confirming.", cta: "Ask to pick up" },
};

/** Swap / give-away / pick-up request for one published shift. */
export function RequestDialog({ request, colleagues, onClose, onSent }: RequestDialogProps) {
  const { outletName } = useWorkforce();
  const [target, setTarget] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setTarget("");
    setNote("");
    setError(null);
  }, [request]);

  if (!request) return <Dialog open={false} onClose={onClose} title="" />;
  const copy = COPY[request.type];
  const { shift } = request;

  const send = async () => {
    if (request.type === "swap" && !target) return setError("Choose a colleague.");
    setSending(true);
    setError(null);
    try {
      await portalApi.createRequest({ type: request.type, shift: shift.id, ...(target && { target }), ...(note.trim() && { note: note.trim() }) });
      onSent(`${REQUEST_TYPE[request.type].label} request sent to your manager`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't send the request.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open
      size="sm"
      onClose={onClose}
      title={copy.title}
      description={`${formatDay(shift.date)} · ${shift.start}–${shift.end} · ${outletName(shift.outlet)}`}
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button size="md" loading={sending} onClick={send}>
            {copy.cta}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="type-body text-muted">{copy.description}</p>
        {error && <Alert tone="danger">{error}</Alert>}
        {request.type === "swap" && (
          <SelectField
            label="Swap with"
            value={target}
            onValueChange={setTarget}
            options={[{ value: "", label: "Choose a colleague" }, ...colleagues.map((c) => ({ value: c.id, label: `${c.name}${c.position ? ` · ${c.position}` : ""}` }))]}
          />
        )}
        <TextField label="Note for your manager (optional)" value={note} onValueChange={setNote} maxLength={300} />
      </div>
    </Dialog>
  );
}
