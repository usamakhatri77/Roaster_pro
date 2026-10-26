import { useState } from "react";
import { useSearchParams } from "react-router";
import { Button, SectionHeader, TextField, TextLink } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { AUTH_PATHS, AuthLayout, EmailSentPanel, FormError, HERO, authApi, loginUrl } from "~/features/auth";
import { useForm } from "~/hooks/useForm";
import { createValidator, isEmail, required } from "~/lib/validation";

export const meta = () => [{ title: pageTitle("Reset password") }];

const validate = createValidator<{ email: string }>({ email: [required("Enter your work email."), isEmail()] });

/** /forgot-password — asks for an email and sends a reset link. Never reveals whether the email exists. */
export default function ForgotPassword() {
  const [params] = useSearchParams();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({ email: params.get("email") ?? "" }, validate);

  const submit = form.handleSubmit(async ({ email }) => {
    await authApi.forgotPassword(email);
    setSentTo(email);
  });

  return (
    <AuthLayout hero={HERO.recovery}>
      {sentTo ? (
        <EmailSentPanel
          email={sentTo}
          purpose="choose a new password"
          validFor="60 minutes"
          onResend={() => authApi.forgotPassword(sentTo)}
          footer={
            <p className="type-label">
              <TextLink to={loginUrl({ email: sentTo })}>Back to sign in</TextLink>
            </p>
          }
        />
      ) : (
        <form noValidate onSubmit={submit} className="flex flex-col gap-[22px]">
          <SectionHeader
            eyebrow="Password help"
            title="Forgot your password?"
            description="Enter your work email and we'll send you a link to choose a new one."
          />
          <FormError error={form.formError} />
          <TextField label="Work email" type="email" leftIcon="mail" placeholder="name@harbourandco.com.au" autoComplete="email" autoFocus {...form.field("email")} />
          <Button type="submit" fullWidth rightIcon="arrow_forward" loading={form.submitting}>
            Send reset link
          </Button>
          <p className="text-center type-label text-body">
            Remembered it? <TextLink to={AUTH_PATHS.login}>Back to sign in</TextLink>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
