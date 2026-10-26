import { ButtonLink, StatusMessage } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { AuthLayout, HERO, loginUrl } from "~/features/auth";

export const meta = () => [{ title: pageTitle("Forgot PIN") }];

/** /forgot-pin — employee PINs are reset by a manager, so this page explains how. */
export default function ForgotPin() {
  return (
    <AuthLayout hero={HERO.signIn}>
      <StatusMessage
        icon="pin"
        eyebrow="Employee help"
        title="Forgot your PIN?"
        description="For security, PINs can only be reset by your manager or HR. Ask them to issue a new PIN from your team profile, then sign in again."
        actions={
          <ButtonLink to={loginUrl({ as: "employee" })} fullWidth leftIcon="arrow_back">
            Back to employee sign in
          </ButtonLink>
        }
      />
    </AuthLayout>
  );
}
