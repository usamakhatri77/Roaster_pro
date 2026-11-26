import { Button, Dialog, TextField, SelectField } from "~/components/ui";
import { FormError } from "~/features/auth";
import { useForm } from "~/hooks/useForm";
import { bsb, accountNumber, createValidator, optional } from "~/lib/validation";
import type { BankChangeRequestInput } from "../api";

interface Props {
  open: boolean;
  type: "add" | "update";
  onClose: () => void;
  onSubmit: (input: BankChangeRequestInput) => Promise<void>;
  existingAccountIndex?: number;
}

interface Values {
  accountName: string;
  bsb: string;
  accountNumber: string;
  splitType: string;
  splitValue: string;
}

const validate = createValidator<Values>({
  bsb: [optional(bsb())],
  accountNumber: [optional(accountNumber())],
});

export function BankChangeRequestForm({ open, type, onClose, onSubmit, existingAccountIndex }: Props) {
  const form = useForm<Values>({ accountName: "", bsb: "", accountNumber: "", splitType: "remainder", splitValue: "100" }, validate);

  const submit = form.handleSubmit(async (v) => {
    if (!v.accountNumber.trim()) {
      form.setErrors({ accountNumber: "Enter the account number." });
      return;
    }
    if (!v.bsb.trim()) {
      form.setErrors({ bsb: "Enter the BSB." });
      return;
    }
    await onSubmit({
      type,
      proposed: {
        accountName: v.accountName.trim(),
        bsb: v.bsb.trim(),
        accountNumber: v.accountNumber.trim(),
        splitType: v.splitType,
        splitValue: Number(v.splitValue) || 100,
      },
      existingAccountIndex,
    });
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={type === "add" ? "Add bank account" : "Update bank account"}
      description="A change request will be sent for approval."
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>Cancel</Button>
          <Button size="md" type="submit" form="bank-change-form" loading={form.submitting}>Submit request</Button>
        </>
      }
    >
      <form id="bank-change-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
        <FormError error={form.formError} />
        <TextField label="Account name" {...form.field("accountName")} />
        <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
          <TextField label="BSB" inputMode="numeric" placeholder="062-000" {...form.field("bsb")} />
          <TextField label="Account number" inputMode="numeric" placeholder="12345678" {...form.field("accountNumber")} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Split type" {...form.field("splitType")} options={[
            { value: "remainder", label: "Remainder" },
            { value: "percentage", label: "Percentage" },
            { value: "fixed", label: "Fixed amount" },
          ]} />
          <TextField label="Split value" inputMode="numeric" helpText="% or $ amount" {...form.field("splitValue")} />
        </div>
      </form>
    </Dialog>
  );
}
