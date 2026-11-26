import { useEffect } from "react";
import { Alert, Button, Checkbox, Dialog, TextField } from "~/components/ui";
import { FormError } from "~/features/auth";
import { useForm } from "~/hooks/useForm";
import { accountNumber, bsb, createValidator, optional, tfn } from "~/lib/validation";
import { maskedAccount, type PayDetails, type PayDetailsInput } from "../api";

export interface PayDetailsDialogProps {
  open: boolean;
  /** Whose details, for the title. */
  name: string;
  current: PayDetails | null;
  onClose: () => void;
  onSubmit: (input: PayDetailsInput) => Promise<void>;
}

interface Values {
  accountName: string;
  bsb: string;
  accountNumber: string;
  superName: string;
  usi: string;
  memberNumber: string;
  tfn: string;
  taxFreeThreshold: boolean;
  hasHecsHelp: boolean;
}

const toValues = (p: PayDetails | null, name: string): Values => ({
  accountName: p?.bankAccount?.accountName ?? name,
  bsb: p?.bankAccount?.bsb ?? "",
  accountNumber: "",
  superName: p?.superFund?.name ?? "",
  usi: p?.superFund?.usi ?? "",
  memberNumber: p?.superFund?.memberNumber ?? "",
  tfn: "",
  taxFreeThreshold: p?.taxFreeThreshold ?? true,
  hasHecsHelp: p?.hasHecsHelp ?? false,
});

const validate = createValidator<Values>({
  bsb: [optional(bsb())],
  accountNumber: [optional(accountNumber())],
  tfn: [optional(tfn())],
});

/** The API reports nested keys ("bankAccount.bsb"); show them on the matching field. */
const serverKey = (errors: Partial<Record<string, string>>, key: string) => errors[key];

/**
 * Bank account, super fund and tax declaration. Secrets are never sent back to the browser, so
 * the account number and TFN fields start empty — leave them blank to keep what's on file.
 * Used by HR on the team screen and by employees in the portal.
 */
export function PayDetailsDialog({ open, name, current, onClose, onSubmit }: PayDetailsDialogProps) {
  const form = useForm<Values>(toValues(current, name), validate);

  useEffect(() => {
    if (open) form.reset(toValues(current, name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = form.handleSubmit(async (v) => {
    // BSB and account number travel together: changing the account means re-entering its number.
    const bankChanged = v.accountNumber.trim() !== "" || Boolean(current?.bankAccount && (v.bsb !== current.bankAccount.bsb || v.accountName !== current.bankAccount.accountName));
    if (bankChanged && !v.accountNumber.trim()) {
      form.setErrors({ accountNumber: "Re-enter the account number to change bank details." });
      return;
    }
    if (bankChanged && !v.bsb.trim()) {
      form.setErrors({ bsb: "Enter the BSB." });
      return;
    }
    const input: PayDetailsInput = { taxFreeThreshold: v.taxFreeThreshold, hasHecsHelp: v.hasHecsHelp };
    if (bankChanged) input.bankAccount = { accountName: v.accountName.trim() || name, bsb: v.bsb.trim(), accountNumber: v.accountNumber.trim() };
    if (v.superName.trim()) input.superFund = { name: v.superName.trim(), usi: v.usi.trim(), memberNumber: v.memberNumber.trim() };
    if (v.tfn.trim()) input.tfn = v.tfn.replace(/\s/g, "");
    await onSubmit(input);
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Pay details — ${name}`}
      description="Stored encrypted. Only the last digits are ever shown again."
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button size="md" type="submit" form="pay-details-form" loading={form.submitting}>
            Save
          </Button>
        </>
      }
    >
      <form id="pay-details-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <FormError error={form.formError} />
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-3 type-label font-bold text-heading">Bank account</legend>
          {current?.bankAccount && <Alert tone="neutral" icon="account_balance">On file: {maskedAccount(current.bankAccount)}</Alert>}
          <TextField label="Account name" {...form.field("accountName")} error={form.errors.accountName ?? serverKey(form.errors, "bankAccount.accountName")} />
          <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
            <TextField label="BSB" inputMode="numeric" placeholder="062-000" {...form.field("bsb")} error={form.errors.bsb ?? serverKey(form.errors, "bankAccount.bsb")} />
            <TextField
              label="Account number"
              inputMode="numeric"
              placeholder={current?.bankAccount ? `•••• ${current.bankAccount.last4} — leave blank to keep` : "12345678"}
              {...form.field("accountNumber")}
              error={form.errors.accountNumber ?? serverKey(form.errors, "bankAccount.accountNumber")}
            />
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-3 type-label font-bold text-heading">Superannuation</legend>
          <TextField label="Fund name" placeholder="AustralianSuper" helpText="Leave empty to use the employer's default fund" {...form.field("superName")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="USI" placeholder="STA0100AU" {...form.field("usi")} />
            <TextField label="Member number" {...form.field("memberNumber")} />
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-3 type-label font-bold text-heading">Tax</legend>
          <TextField
            label="Tax file number"
            inputMode="numeric"
            placeholder={current?.tfnLast3 ? `••• ••• ${current.tfnLast3} — leave blank to keep` : "123 456 782"}
            helpText={current?.tfnLast3 ? undefined : "Without a TFN, tax is withheld at the top rate."}
            {...form.field("tfn")}
          />
          <Checkbox label="Claim the tax-free threshold (only from one employer)" {...form.checkbox("taxFreeThreshold")} />
          <Checkbox label="HECS/HELP or student loan debt (additional withholding applies)" {...form.checkbox("hasHecsHelp")} />
        </fieldset>
      </form>
    </Dialog>
  );
}
