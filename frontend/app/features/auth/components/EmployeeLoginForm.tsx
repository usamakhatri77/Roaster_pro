import { Button, Checkbox, Icon, SectionHeader, TextField, TextLink } from "~/components/ui";
import { useForm } from "~/hooks/useForm";
import { storage } from "~/lib/storage";
import { createValidator, matches, required } from "~/lib/validation";
import { authApi } from "../api";
import { AUTH_PATHS } from "../paths";
import type { MfaChallenge, User } from "../types";
import { useCompanyLookup } from "../useCompanyLookup";
import { DemoHint } from "./DemoHint";
import { FormError } from "./FormError";

const REMEMBER_KEY = "rp.employee-device";

type Values = { company: string; employeeId: string; pin: string; rememberDevice: boolean };

const validate = createValidator<Values>({
  company: [required("Enter your company identifier.")],
  employeeId: [required("Enter your employee ID.")],
  pin: [required("Enter your PIN."), matches(/^\d{6}$/, "PIN is 6 digits.")],
});

/** Employee login: company identifier + employee ID + 6-digit PIN. */
export function EmployeeLoginForm({ onSuccess, onMfaRequired }: { onSuccess: (user: User) => void; onMfaRequired: (challenge: MfaChallenge) => void }) {
  const saved = storage.get(REMEMBER_KEY, { company: "", employeeId: "" });
  const form = useForm<Values>({ ...saved, pin: "", rememberDevice: true }, validate);
  const company = useCompanyLookup(form.values.company);

  const submit = form.handleSubmit(async ({ company, employeeId, pin, rememberDevice }) => {
    const result = await authApi.employeeLogin({ company, employeeId, pin });
    if (rememberDevice) storage.set(REMEMBER_KEY, { company, employeeId });
    else storage.remove(REMEMBER_KEY);
    if ("mfaRequired" in result) onMfaRequired(result);
    else onSuccess(result.user);
  });

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-[22px]">
      <SectionHeader
        eyebrow="Employee login"
        title="Log in to your workplace"
        description="Enter your company identifier, then your employee ID and PIN."
      />

      <FormError error={form.formError} />

      <div className="flex flex-col gap-2.5">
        <TextField label="Company identifier" leftIcon="apartment" placeholder="e.g. harbourco" autoCapitalize="none" {...form.field("company")} />
        {company && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md bg-brand-50 px-3.5 py-2.5">
            <Icon name="verified" size={18} filled className="text-brand-500" />
            <span className="type-label font-bold text-heading">{company.name}</span>
            {company.meta && <span className="type-caption text-body">{company.meta}</span>}
          </div>
        )}
      </div>

      <TextField label="Employee ID" leftIcon="badge" placeholder="EMP-0000" autoComplete="username" autoCapitalize="characters" {...form.field("employeeId")} />
      <TextField
        label="PIN"
        type="password"
        leftIcon="pin"
        placeholder="6 digits"
        inputMode="numeric"
        autoComplete="current-password"
        maxLength={6}
        {...form.field("pin")}
        onValueChange={(v) => form.setValue("pin", v.replace(/\D/g, "").slice(0, 6))}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox label="Remember company on this device" {...form.checkbox("rememberDevice")} />
        <TextLink to={AUTH_PATHS.forgotPin}>Forgot PIN?</TextLink>
      </div>

      <Button type="submit" fullWidth rightIcon="arrow_forward" loading={form.submitting}>
        Login
      </Button>

      <p className="flex items-start gap-2.5 type-caption leading-relaxed text-body">
        <Icon name="lock" size={18} className="text-brand-500" />
        Employee access is limited to clocking in and out, your own timesheet, and leave requests.
      </p>

      <DemoHint>
        Demo: company <strong>harbourco</strong> · employee ID <strong>EMP-1042</strong> · PIN <strong>246810</strong>.
      </DemoHint>
    </form>
  );
}
