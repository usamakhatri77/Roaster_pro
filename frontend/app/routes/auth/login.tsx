import { useState } from "react";
import { useSearchParams } from "react-router";
import { Alert, SegmentedControl } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import {
  AuthLayout,
  EmployeeLoginForm,
  HERO,
  LOGIN_NOTICES,
  MfaForm,
  StaffLoginForm,
  useAuth,
  type LoginNotice,
  type MfaChallenge,
} from "~/features/auth";

export const meta = () => [{ title: pageTitle("Login") }];

type Mode = "staff" | "employee";

const MODES = [
  { value: "staff" as const, label: "Business manager", icon: "work" },
  { value: "employee" as const, label: "Employee", icon: "badge" },
];

/**
 * /login — staff (email → password → MFA) or employee (company → ID → PIN).
 * `?as=employee` opens the employee tab, `?notice=…` shows a banner, `?email=` prefills.
 * After login the guest layout redirects to `?redirectTo` or the user's home.
 */
export default function Login() {
  const { signIn } = useAuth();
  const [params, setParams] = useSearchParams();
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  const [expiredReason, setExpiredReason] = useState<string>();

  const mode: Mode = params.get("as") === "employee" ? "employee" : "staff";
  const notice = LOGIN_NOTICES[params.get("notice") as LoginNotice];

  const setMode = (next: Mode) => {
    setChallenge(null);
    setParams(
      (p) => {
        if (next === "employee") p.set("as", "employee");
        else p.delete("as");
        p.delete("notice");
        return p;
      },
      { replace: true },
    );
  };

  const backToCredentials = (reason?: string) => {
    setChallenge(null);
    setExpiredReason(reason);
  };

  return (
    <AuthLayout hero={HERO.signIn}>
      {challenge ? (
        <MfaForm challenge={challenge} onSuccess={signIn} onBack={backToCredentials} />
      ) : (
        <>
          <SegmentedControl label="Login as" options={MODES} value={mode} onChange={setMode} />
          {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
          {expiredReason && <Alert tone="warning">{expiredReason}</Alert>}
          {mode === "staff" ? (
            <StaffLoginForm defaultEmail={params.get("email") ?? ""} onSuccess={signIn} onMfaRequired={setChallenge} />
          ) : (
            <EmployeeLoginForm onSuccess={signIn} onMfaRequired={setChallenge} />
          )}
        </>
      )}
    </AuthLayout>
  );
}
