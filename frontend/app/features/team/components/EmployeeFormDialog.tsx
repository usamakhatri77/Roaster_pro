import { useEffect } from "react";
import { Button, Dialog, SelectField, TextField } from "~/components/ui";
import { FormError } from "~/features/auth";
import { EMPLOYMENT_LABELS, useWorkforce, type EmploymentType } from "~/features/workforce";
import { useForm } from "~/hooks/useForm";
import { auPhone, createValidator, isEmail, nonNegativeNumber, optional, required } from "~/lib/validation";
import type { PersonalInput, TeamMember } from "../api";

export interface EmployeeFormDialogProps {
  open: boolean;
  /** Edit this person; omit to add someone new. */
  employee?: TeamMember | null;
  title: string;
  description?: string;
  submitLabel: string;
  onClose: () => void;
  /** Gets the cleaned-up input; throw an ApiError to show field errors. */
  onSubmit: (input: Partial<PersonalInput>) => Promise<void>;
}

type Values = Record<
  "firstName" | "lastName" | "email" | "phone" | "address" | "dateOfBirth" | "startDate" | "outlet" | "position" | "employmentType" | "baseRate" | "workRights" | "ecName" | "ecPhone" | "ecRelationship",
  string
>;

const toValues = (e: TeamMember | null | undefined, today: string, outlet: string): Values => ({
  firstName: e?.firstName ?? "",
  lastName: e?.lastName ?? "",
  email: e?.email ?? "",
  phone: e?.phone ?? "",
  address: e?.address ?? "",
  dateOfBirth: e?.dateOfBirth ?? "",
  startDate: e?.startDate ?? today,
  outlet: e?.outlet ?? outlet,
  position: e?.position ?? "",
  employmentType: e?.employmentType ?? "casual",
  baseRate: e?.baseRate != null ? String(e.baseRate) : "",
  workRights: e?.workRights.status ?? "pending",
  ecName: e?.emergencyContact.name ?? "",
  ecPhone: e?.emergencyContact.phone ?? "",
  ecRelationship: e?.emergencyContact.relationship ?? "",
});

const validate = createValidator<Values>({
  firstName: [required()],
  lastName: [required()],
  email: [optional(isEmail())],
  phone: [optional(auPhone())],
  ecPhone: [optional(auPhone())],
  outlet: [required("Choose an outlet.")],
  position: [required("Enter a position, e.g. Barista.")],
  baseRate: [nonNegativeNumber("Enter the hourly rate.")],
  startDate: [required()],
});

/** Server errors come back as nested keys ("emergencyContact.phone"); map them onto this form's fields. */
const FIELD_ALIASES: Record<string, keyof Values> = { "emergencyContact.phone": "ecPhone", "emergencyContact.name": "ecName", "workRights.status": "workRights" };

/** Add an employee, or edit their personal and employment details (HR). */
export function EmployeeFormDialog({ open, employee, title, description, submitLabel, onClose, onSubmit }: EmployeeFormDialogProps) {
  const { outlets, today } = useWorkforce();
  const form = useForm<Values>(toValues(employee, today, outlets[0]?.id ?? ""), validate);

  useEffect(() => {
    if (open) form.reset(toValues(employee, today, outlets[0]?.id ?? ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, employee]);

  const submit = form.handleSubmit(async (v) => {
    try {
      await onSubmit({
        firstName: v.firstName.trim(),
        lastName: v.lastName.trim(),
        email: v.email.trim(),
        phone: v.phone.trim(),
        address: v.address.trim(),
        dateOfBirth: v.dateOfBirth,
        startDate: v.startDate,
        outlet: v.outlet,
        position: v.position.trim(),
        employmentType: v.employmentType as EmploymentType,
        baseRate: Number(v.baseRate),
        workRights: { status: v.workRights as "pending" | "verified" },
        emergencyContact: { name: v.ecName.trim(), phone: v.ecPhone.trim(), relationship: v.ecRelationship.trim() },
      });
    } catch (err) {
      const fields = (err as { fields?: Record<string, string> }).fields;
      if (fields) for (const [k, alias] of Object.entries(FIELD_ALIASES)) if (fields[k]) fields[alias] = fields[k];
      throw err;
    }
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="lg"
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button size="md" type="submit" form="employee-details-form" loading={form.submitting}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id="employee-details-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <FormError error={form.formError} />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="First name" autoComplete="off" {...form.field("firstName")} />
          <TextField label="Last name" autoComplete="off" {...form.field("lastName")} />
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <SelectField label="Outlet" {...form.field("outlet")} options={outlets.map((o) => ({ value: o.id, label: o.name }))} />
          <TextField label="Position" placeholder="Barista" {...form.field("position")} />
          <SelectField label="Employment" {...form.field("employmentType")} options={Object.entries(EMPLOYMENT_LABELS).map(([value, label]) => ({ value, label }))} />
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <TextField label="Base rate ($/h)" inputMode="decimal" {...form.field("baseRate")} />
          <TextField label="Start date" type="date" {...form.field("startDate")} />
          <TextField label="Date of birth" type="date" helpText="Under-18 award rules use it" {...form.field("dateOfBirth")} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Email (optional)" type="email" helpText="For payslip emails" {...form.field("email")} />
          <TextField label="Mobile (optional)" type="tel" {...form.field("phone")} />
        </div>
        <TextField label="Address (optional)" {...form.field("address")} />
        <SelectField
          label="Work rights"
          {...form.field("workRights")}
          options={[
            { value: "pending", label: "Not yet checked" },
            { value: "verified", label: "Verified (VEVO / passport sighted)" },
          ]}
        />
        <fieldset className="grid gap-5 sm:grid-cols-3">
          <legend className="mb-3 type-label font-bold text-heading">Emergency contact</legend>
          <TextField label="Name" {...form.field("ecName")} />
          <TextField label="Phone" type="tel" {...form.field("ecPhone")} />
          <TextField label="Relationship" {...form.field("ecRelationship")} />
        </fieldset>
      </form>
    </Dialog>
  );
}
