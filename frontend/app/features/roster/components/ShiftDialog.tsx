import { useEffect, useId } from "react";
import { Button, Dialog, SelectField, TextField } from "~/components/ui";
import { FormError } from "~/features/auth";
import { useWorkforce, workforceApi, type Employee, type Shift, type ShiftInput } from "~/features/workforce";
import { useForm } from "~/hooks/useForm";
import { ApiError } from "~/lib/api";
import { formatDay } from "~/lib/dates";

export interface ShiftDraft {
  /** Existing shift being edited; omit to create. */
  shift?: Shift;
  employee?: string | null;
  date: string;
}

export interface ShiftDialogProps {
  draft: ShiftDraft | null;
  employees: Employee[];
  editable: boolean;
  onClose: () => void;
  /** Called after a save or delete, with a message for the toast. */
  onSaved: (message: string) => void;
}

interface Values {
  employee: string;
  outlet: string;
  date: string;
  start: string;
  end: string;
  position: string;
  type: "standard" | "on_call";
  notes: string;
}

const OPEN = "";

/** Create or edit one shift. Break and paid hours are calculated by the API from the policy. */
export function ShiftDialog({ draft, employees, editable, onClose, onSaved }: ShiftDialogProps) {
  const { outlets, outletFilter } = useWorkforce();
  const positionsId = useId();

  const initial = (): Values => {
    const s = draft?.shift;
    const emp = employees.find((e) => e.id === (s?.employee ?? draft?.employee));
    return {
      employee: s ? (s.employee ?? OPEN) : (draft?.employee ?? OPEN),
      outlet: s?.outlet ?? emp?.outlet ?? (outletFilter !== "all" ? outletFilter : (outlets[0]?.id ?? "")),
      date: s?.date ?? draft?.date ?? "",
      start: s?.start ?? "09:00",
      end: s?.end ?? "17:00",
      position: s?.position ?? emp?.position ?? "",
      type: s?.type ?? "standard",
      notes: s?.notes ?? "",
    };
  };

  const form = useForm<Values>(initial(), (v) => ({
    outlet: v.outlet ? undefined : "Choose an outlet.",
    date: v.date ? undefined : "Choose a date.",
    start: v.start ? undefined : "Required.",
    end: !v.end ? "Required." : v.end === v.start ? "End must differ from start." : undefined,
  }));

  // Reset whenever a different shift / cell is opened.
  useEffect(() => {
    if (draft) form.reset(initial());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const positions = [...new Set(employees.flatMap((e) => [e.position, ...e.skills]).filter(Boolean))].sort();
  const isEdit = Boolean(draft?.shift);

  const submit = form.handleSubmit(async (v) => {
    const body: ShiftInput = { ...v, employee: v.employee || null };
    if (draft?.shift) await workforceApi.updateShift(draft.shift.id, body);
    else await workforceApi.createShift(body);
    onSaved(isEdit ? "Shift updated" : "Shift added to the draft roster");
  });

  const remove = async () => {
    if (!draft?.shift) return;
    try {
      await workforceApi.deleteShift(draft.shift.id);
      onSaved("Shift removed from the draft roster");
    } catch (e) {
      if (e instanceof ApiError) form.setFormError(e);
    }
  };

  return (
    <Dialog
      open={Boolean(draft)}
      onClose={onClose}
      title={isEdit ? "Edit shift" : "Add shift"}
      description={draft?.date ? `${formatDay(form.values.date || draft.date)} · changes stay in draft until you publish.` : undefined}
      footer={
        editable ? (
          <>
            {isEdit && (
              <Button variant="text" tone="danger" leftIcon="delete" onClick={remove} className="mr-auto">
                Remove shift
              </Button>
            )}
            <Button variant="secondary" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button size="md" type="submit" form="shift-form" loading={form.submitting}>
              {isEdit ? "Save changes" : "Add shift"}
            </Button>
          </>
        ) : (
          <Button variant="secondary" size="md" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      <form id="shift-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
        <FormError error={form.formError} />
        <fieldset disabled={!editable} className="flex flex-col gap-5">
          <SelectField
            label="Team member"
            {...form.field("employee")}
            options={[{ value: OPEN, label: "Open shift — anyone can pick it up" }, ...employees.map((e) => ({ value: e.id, label: `${e.name}${e.position ? ` · ${e.position}` : ""}` }))]}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField label="Outlet" {...form.field("outlet")} options={outlets.map((o) => ({ value: o.id, label: o.name }))} />
            <TextField label="Date" type="date" {...form.field("date")} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Start" type="time" {...form.field("start")} />
            <TextField label="End" type="time" helpText="Earlier than start = finishes next day" {...form.field("end")} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Position" list={positionsId} placeholder="e.g. Barista" {...form.field("position")} />
            <datalist id={positionsId}>
              {positions.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
            <SelectField
              label="Type"
              {...form.field("type")}
              options={[
                { value: "standard", label: "Standard" },
                { value: "on_call", label: "On call" },
              ]}
            />
          </div>
          <TextField label="Notes" placeholder="Optional — visible to managers" {...form.field("notes")} />
        </fieldset>
      </form>
    </Dialog>
  );
}
