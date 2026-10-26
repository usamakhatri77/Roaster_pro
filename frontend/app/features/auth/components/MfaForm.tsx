import { useState } from "react";
import { Alert, Button, Icon, SectionHeader, TextField } from "~/components/ui";
import { useCountdown } from "~/hooks/useCountdown";
import { useForm } from "~/hooks/useForm";
import { ApiError } from "~/lib/api";
import { createValidator, matches, required } from "~/lib/validation";
import { authApi } from "../api";
import type { MfaChallenge, User } from "../types";
import { FormError } from "./FormError";

const validate = createValidator<{ code: string }>({
  code: [required("Enter the 6-digit code."), matches(/^\d{6}$/, "Enter the 6-digit code.")],
});

export interface MfaFormProps {
  challenge: MfaChallenge;
  onSuccess: (user: User) => void;
  /** Back to the credentials step. `reason` is set when the challenge expired. */
  onBack: (reason?: string) => void;
}

/** Step 2 of staff sign-in: the 6-digit code emailed to the user. */
export function MfaForm({ challenge: initial, onSuccess, onBack }: MfaFormProps) {
  const [challenge, setChallenge] = useState(initial);
  const [secondsLeft, restartCooldown] = useCountdown(initial.resendAfter);
  const [resent, setResent] = useState(false);
  const form = useForm({ code: "" }, validate);

  const expired = (err: unknown) => err instanceof ApiError && err.code === "CHALLENGE_EXPIRED";

  const submit = form.handleSubmit(async ({ code }) => {
    try {
      const { user } = await authApi.verifyMfa({ challengeId: challenge.challengeId, code });
      onSuccess(user);
    } catch (err) {
      if (expired(err)) return onBack((err as ApiError).message);
      throw err;
    }
  });

  const resend = async () => {
    try {
      const next = await authApi.resendMfa({ challengeId: challenge.challengeId });
      setChallenge(next);
      restartCooldown(next.resendAfter);
      setResent(true);
      form.reset();
    } catch (err) {
      if (expired(err)) return onBack((err as ApiError).message);
      if (err instanceof ApiError) form.setFormError(err);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-[22px]">
      <SectionHeader
        eyebrow="Step 2 of 2"
        title="Verify it's you"
        description="Enter the 6-digit code we just emailed you. MFA is mandatory for admin, HR, payroll and manager roles."
      />

      <div className="flex items-center gap-3 rounded-md bg-gray-100 p-4">
        <Icon name="fingerprint" size={22} className="text-brand-500" />
        <span className="type-label break-all text-body">{challenge.maskedEmail}</span>
      </div>

      {resent && !form.formError && <Alert tone="success">A new code is on its way.</Alert>}
      <FormError error={form.formError} />

      <TextField
        label="Authentication code"
        placeholder="000000"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        autoFocus
        {...form.field("code")}
        onValueChange={(v) => form.setValue("code", v.replace(/\D/g, "").slice(0, 6))}
      />

      <div className="flex flex-col gap-2">
        <Button type="submit" fullWidth loading={form.submitting}>
          Verify and sign in
        </Button>
        <Button variant="text" fullWidth size="md" onClick={resend} disabled={secondsLeft > 0}>
          {secondsLeft > 0 ? `Resend code in ${secondsLeft}s` : "Resend code"}
        </Button>
        <Button variant="text" fullWidth size="md" leftIcon="arrow_back" onClick={() => onBack()}>
          Back
        </Button>
      </div>
    </form>
  );
}
