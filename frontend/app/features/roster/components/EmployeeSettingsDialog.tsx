import { useEffect } from "react";
import { Button, Dialog, SelectField, TextField } from "~/components/ui";
import { FormError } from "~/features/auth";
import { EMPLOYMENT_LABELS, useWorkforce, workforceApi, type Employee, type EmploymentType } from "~/features/workforce";
import { useForm } from "~/hooks/useForm";

export interface EmployeeSettingsDialogProps {
  employee: Employee | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface Values {
  outlet: string;
  position: string;
  skills: string;
  employmentType: string;
  baseRate: string;
  minWeeklyHours: string;
  maxWeeklyHours: string;
}

const toValues = (e: Employee | null): Values => ({
  outlet: e?.outlet ?? "",
  position: e?.position ?? "",
  skills: e?.skills.join(", ") ?? "",
  employmentType: e?.employmentType ?? "casual",
  baseRate: e?.baseRate != null ? String(e.baseRate) : "",
  minWeeklyHours: e?.minWeeklyHours != null ? String(e.minWeeklyHours) : "",
  maxWeeklyHours: e?.maxWeeklyHours != null ? String(e.maxWeeklyHours) : "",
});

const numberOrNull = (s: string) => (s.trim() === "" ? null : Number(s));
const badNumber = (s: string) => (s.trim() !== "" && !(Number(s) >= 0) ? "Enter a number." : undefined);

/** Rostering settings the engine uses: home outlet, skills, weekly hour limits, rate. */
export function EmployeeSettingsDialog({ employee, onClose, onSaved }: EmployeeSettingsDialogProps) {
  const { outlets } = useWorkforce();
  const form = useForm<Values>(toValues(employee), (v) => ({ baseRate: badNumber(v.baseRate), minWeeklyHours: badNumber(v.minWeeklyHours), maxWeeklyHours: badNumber(v.maxWeeklyHours) }));

  useEffect(() => {
    if (employee) form.reset(toValues(employee));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee]);

  const submit = form.handleSubmit(async (v) => {
    if (!employee) return;
    await workforceApi.updateEmployee(employee.id, {
      ...(v.outlet && { outlet: v.outlet }),
      ...(v.position.trim() && { position: v.position.trim() }),
      skills: v.skills.split(",").map((s) => s.trim()).filter(Boolean),
      employmentType: v.employmentType as EmploymentType,
      ...(v.baseRate.trim() && { baseRate: Number(v.baseRate) }),
      minWeeklyHours: numberOrNull(v.minWeeklyHours),
      maxWeeklyHours: numberOrNull(v.maxWeeklyHours),
    });
    onSaved(`Saved ${employee.firstName}'s rostering settings`);
  });

  return (
    <Dialog
      open={Boolean(employee)}
      onClose={onClose}
      title={employee ? `${employee.name}` : ""}
      description="Rostering settings — used by conflict checks and auto-scheduling."
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button size="md" type="submit" form="employee-form" loading={form.submitting}>
            Save
          </Button>
        </>
      }
    >
      <form id="employee-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
        <FormError error={form.formError} />
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField label="Home outlet" {...form.field("outlet")} options={outlets.map((o) => ({ value: o.id, label: o.name }))} />
          <SelectField label="Employment" {...form.field("employmentType")} options={Object.entries(EMPLOYMENT_LABELS).map(([value, label]) => ({ value, label }))} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Position" {...form.field("position")} />
          <TextField label="Base rate ($/h)" inputMode="decimal" {...form.field("baseRate")} />
        </div>
        <TextField label="Can also work as" placeholder="Comma-separated, e.g. Barista, Front of House" {...form.field("skills")} />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Min hours / week" inputMode="decimal" placeholder="None" helpText="Below this is a warning" {...form.field("minWeeklyHours")} />
          <TextField label="Max hours / week" inputMode="decimal" placeholder="Policy default (38)" helpText="Above this blocks publishing" {...form.field("maxWeeklyHours")} />
        </div>
      </form>
    </Dialog>
  );
}
