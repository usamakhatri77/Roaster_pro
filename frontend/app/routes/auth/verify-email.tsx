import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { ButtonLink, Spinner, StatusMessage } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { AuthLayout, HERO, authApi, loginUrl } from "~/features/auth";
import { ApiError } from "~/lib/api";

export const meta = () => [{ title: pageTitle("Confirm email") }];

type State = { status: "verifying" } | { status: "done" } | { status: "failed"; message: string };

/** /verify-email?token=… — the link from the confirmation email. */
export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [state, setState] = useState<State>(
    token ? { status: "verifying" } : { status: "failed", message: "This confirmation link is incomplete. Open it straight from the email." },
  );
  const started = useRef(false); // tokens are single-use: don't send twice in StrictMode

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    authApi
      .verifyEmail(token)
      .then(() => setState({ status: "done" }))
      .catch((err) => setState({ status: "failed", message: err instanceof ApiError ? err.message : "We couldn't confirm your email." }));
  }, [token]);

  return (
    <AuthLayout hero={HERO.signUp}>
      {state.status === "verifying" && (
        <div className="flex items-center gap-3 type-label text-body">
          <Spinner className="text-brand-500" /> Confirming your email…
        </div>
      )}

      {state.status === "done" && (
        <StatusMessage
          icon="verified"
          tone="success"
          eyebrow="All set"
          title="Email confirmed"
          description="Your account is active. Sign in to get started."
          actions={
            <ButtonLink to={loginUrl({ notice: "verified" })} fullWidth rightIcon="arrow_forward">
              Continue to sign in
            </ButtonLink>
          }
        />
      )}

      {state.status === "failed" && (
        <StatusMessage
          icon="link_off"
          tone="danger"
          eyebrow="Link problem"
          title="We couldn't confirm your email"
          description={
            <>
              {state.message} Try signing in — if your account still needs confirming, you'll be offered a new link.
            </>
          }
          actions={
            <ButtonLink to={loginUrl()} fullWidth>
              Go to sign in
            </ButtonLink>
          }
        />
      )}
    </AuthLayout>
  );
}
