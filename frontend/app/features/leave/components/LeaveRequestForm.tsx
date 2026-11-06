import { Button, SelectField, TextField } from "~/components/ui";
import { FormError } from "~/features/auth";
import { useWorkforce } from "~/features/workforce";
import { useForm } from "~/hooks/useForm";
import { createValidator, required } from "~/lib/validation";
import { myLeaveApi, type LeaveType, type MyLeave } from "../api";

interface Values {
  type: string;
  from: string;
  to: string;
  note: string;
}

const validate = createValidator<Values>({
  from: [required("Choose the first day.")],
  to: [required("Choose the last day."), (v, all) => (v && all.from && v < all.from ? "The last day is before the first." : undefined)],
});

/**
 * The portal's "Apply for leave" form. Hours are worked out by the API from the roster (or a
 * standard day), and the balance is checked before the request goes to the manager.
 */
export function LeaveRequestForm({ types, onSubmitted }: { types: MyLeave["types"]; onSubmitted: (message: string) => void }) {
  const { today } = useWorkforce();
  const form = useForm<Values>({ type: types[0]?.value ?? "annual", from: "", to: "", note: "" }, validate);

  const submit = form.handleSubmit(async (v) => {
    const { request } = await myLeaveApi.request({ type: v.type as LeaveType, from: v.from, to: v.to, ...(v.note.trim() && { note: v.note.trim() }) });
    form.reset({ type: v.type });
    onSubmitted(`Request sent — ${request.hours}h of ${request.typeLabel.toLowerCase()}. Your manager will review it.`);
  });

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3.5">
      <FormError error={form.formError} />
      <SelectField label="Leave type" leftIcon="category" {...form.field("type")} options={types.map((t) => ({ value: t.value, label: t.label }))} />
      <div className="grid grid-cols-2 gap-2.5">
        <TextField label="From" type="date" min={today} {...form.field("from")} />
        <TextField label="To" type="date" min={form.values.from || today} {...form.field("to")} />
      </div>
      <TextField label="Note (optional)" placeholder="Anything your manager should know" {...form.field("note")} />
      <Button size="md" type="submit" fullWidth loading={form.submitting}>
        Submit request
      </Button>
    </form>
  );
}
