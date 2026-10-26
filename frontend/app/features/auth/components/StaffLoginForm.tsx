import { useState } from "react";
import { Alert, Button, Checkbox, SectionHeader, TextField, TextLink } from "~/components/ui";
import { useForm } from "~/hooks/useForm";
import { createValidator, isEmail, required } from "~/lib/validation";
import { authApi } from "../api";
import { AUTH_PATHS } from "../paths";
import type { MfaChallenge, User } from "../types";
import { DemoHint } from "./DemoHint";
import { FormError } from "./FormError";

const validate = createValidator<{ email: string; password: string; remember: boolean }>({
  email: [required("Enter your work email."), isEmail("That does not look like a valid email address.")],
  password: [required("Enter your password.")],
});

export interface StaffLoginFormProps {
  defaultEmail?: string;
  onSuccess: (user: User) => void;
  onMfaRequired: (challenge: MfaChallenge) => void;
}

/** Step 1 of staff sign-in: work email + password. Hands over to MFA when the API asks for it. */
export function StaffLoginForm({ defaultEmail = "", onSuccess, onMfaRequired }: StaffLoginFormProps) {
  const form = useForm({ email: defaultEmail, password: "", remember: true }, validate);
  const [resent, setResent] = useState(false);

  const submit = form.handleSubmit(async (values) => {
    const result = await authApi.login(values);
    if ("mfaRequired" in result) onMfaRequired(result);
    else onSuccess(result.user);
  });

  const resendConfirmation = async () => {
    await authApi.resendVerification(form.values.email).catch(() => undefined);
    setResent(true);
  };

  const unverified = form.formError?.code === "EMAIL_NOT_VERIFIED";

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-[22px]">
      <SectionHeader eyebrow="Sign in" title="Welcome back" description="Use your work email to continue." />

      {resent ? (
        <Alert tone="success">If that account is waiting for confirmation, we've sent a new link.</Alert>
      ) : (
        <FormError
          error={form.formError}
          action={
            unverified && (
              <Button variant="text" size="sm" className="-ml-2" onClick={resendConfirmation}>
                Resend confirmation email
              </Button>
            )
          }
        />
      )}

      <TextField label="Work email" type="email" leftIcon="mail" placeholder="name@harbourandco.com.au" autoComplete="username" {...form.field("email")} />
      <TextField label="Password" type="password" leftIcon="lock" placeholder="Minimum 12 characters" autoComplete="current-password" {...form.field("password")} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox label="Keep me signed in" {...form.checkbox("remember")} />
        <TextLink to={`${AUTH_PATHS.forgotPassword}${form.values.email ? `?email=${encodeURIComponent(form.values.email)}` : ""}`}>
          Forgot password?
        </TextLink>
      </div>

      <Button type="submit" fullWidth rightIcon="arrow_forward" loading={form.submitting}>
        Continue
      </Button>

      <p className="text-center type-label text-body">
        New to RosterPro?{" "}
        <TextLink to={AUTH_PATHS.signup}>Create an account</TextLink>
      </p>

      <DemoHint>
        Demo credentials: <strong>manager@harbourandco.com.au</strong> / <strong>RosterPro2026!</strong> — the MFA code is emailed (see the API log or
        Mailpit).
      </DemoHint>
    </form>
  );
}
