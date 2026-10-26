import { useEffect, useState } from "react";
import { Button, Dialog, TextField } from "~/components/ui";
import type { TimeEntry } from "~/features/workforce";
import { formatDay } from "~/lib/dates";

export interface QueryDialogProps {
  entry: TimeEntry | null;
  pending: boolean;
  onClose: () => void;
  onSubmit: (note: string) => void;
}

/** Sends a timesheet back to the employee with a question. They get a notification. */
export function QueryDialog({ entry, pending, onClose, onSubmit }: QueryDialogProps) {
  const [note, setNote] = useState("");
  useEffect(() => setNote(""), [entry]);

  return (
    <Dialog
      open={Boolean(entry)}
      onClose={onClose}
      size="sm"
      title="Query timesheet"
      description={entry ? `${entry.employee.name} · ${formatDay(entry.date)}` : undefined}
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button size="md" tone="danger" loading={pending} disabled={!note.trim()} onClick={() => onSubmit(note.trim())}>
            Send query
          </Button>
        </>
      }
    >
      <TextField label="What needs checking?" placeholder="e.g. Clock-out was 1.4 km from the outlet — can you explain?" value={note} onValueChange={setNote} maxLength={300} autoFocus />
    </Dialog>
  );
}
