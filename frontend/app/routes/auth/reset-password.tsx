import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Button, ButtonLink, PasswordStrength, SectionHeader, StatusMessage, TextField } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { AUTH_PATHS, AuthLayout, FormError, HERO, authApi, loginUrl, useAuth } from "~/features/auth";
import { useForm } from "~/hooks/useForm";
import { ApiError } from "~/lib/api";
import { createValidator, required, sameAs, strongPassword } from "~/lib/validation";

export const meta = () => [{ title: pageTitle("Choose a new password") }];

type Values = { password: string; confirm: string };

const validate = createValidator<Values>({
  password: [required(), strongPassword()],
  confirm: [required("Re-enter your new password."), sameAs<Values>("password", "Passwords don't match.")],
});

/** /reset-password?token=… — the link from the reset email. Signs out every session on success. */
export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [linkError, setLinkError] = useState(token ? "" : "This reset link is incomplete. Open it straight from the email.");
  const form = useForm<Values>({ password: "", confirm: "" }, validate);

  const submit = form.handleSubmit(async ({ password }) => {
    try {
      await authApi.resetPassword({ token: token!, password });
    } catch (err) {
      if (err instanceof ApiError && err.code === "TOKEN_INVALID") return setLinkError(err.message);
      throw err;
    }
    await signOut();
    navigate(loginUrl({ notice: "reset" }), { replace: true });
  });

  return (
    <AuthLayout hero={HERO.recovery}>
      {linkError ? (
        <StatusMessage
          icon="link_off"
          tone="danger"
          eyebrow="Link problem"
          title="This link can't be used"
          description={`${linkError} Reset links work once and expire after an hour.`}
          actions={
            <ButtonLink to={AUTH_PATHS.forgotPassword} fullWidth>
              Request a new link
            </ButtonLink>
          }
        />
      ) : (
        <form noValidate onSubmit={submit} className="flex flex-col gap-[22px]">
          <SectionHeader eyebrow="Password help" title="Choose a new password" description="You'll be signed out everywhere else once it's saved." />
          <FormError error={form.formError} />
          <div className="flex flex-col gap-2.5">
            <TextField label="New password" type="password" leftIcon="lock" placeholder="Minimum 12 characters" autoComplete="new-password" autoFocus {...form.field("password")} />
            <PasswordStrength password={form.values.password} />
          </div>
          <TextField label="Confirm new password" type="password" leftIcon="lock" autoComplete="new-password" {...form.field("confirm")} />
          <Button type="submit" fullWidth loading={form.submitting}>
            Save new password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
