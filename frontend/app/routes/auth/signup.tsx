import { useState } from "react";
import { Button, Checkbox, Icon, PasswordStrength, SectionHeader, Stepper, TextField, TextLink } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { AUTH_PATHS, AuthLayout, EmailSentPanel, FormError, HERO, authApi, type RegisterInput } from "~/features/auth";
import { useForm } from "~/hooks/useForm";
import { ApiError } from "~/lib/api";
import { auPhone, createValidator, isEmail, isUrl, required, strongPassword, tfn } from "~/lib/validation";

export const meta = () => [{ title: pageTitle("Create account") }];

const STEPS = ["Your details", "Contact and tax"];

const validateDetails = createValidator<RegisterInput>({
  firstName: [required()],
  lastName: [required()],
  email: [required(), isEmail()],
  password: [required(), strongPassword()],
});

const validateContact = createValidator<RegisterInput>({
  address: [required(), (v) => (String(v).trim().length < 6 ? "Enter a full street address." : undefined)],
  phone: [required(), auPhone()],
  tfn: [required(), tfn()],
  website: [isUrl()],
  agree: [required("Please accept the terms to continue.")],
});

const DETAIL_FIELDS = ["firstName", "lastName", "email", "password"];

/** /signup — two-step registration, then "check your inbox". */
export default function Signup() {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [sent, setSent] = useState({ email: "", resendAfter: 30 });
  const form = useForm<RegisterInput>({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    address: "",
    phone: "",
    tfn: "",
    website: "",
    agree: false,
  });

  const next = form.handleSubmit(() => setStep(1), validateDetails);

  const submit = form.handleSubmit(async (values) => {
    try {
      setSent(await authApi.register(values));
      setStep(2);
    } catch (err) {
      // e.g. "email already registered" belongs to step 1 — take the user back to it.
      if (err instanceof ApiError && Object.keys(err.fields ?? {}).some((k) => DETAIL_FIELDS.includes(k))) setStep(0);
      throw err;
    }
  }, validateContact);

  return (
    <AuthLayout hero={HERO.signUp} width="md">
      {step < 2 && <Stepper steps={STEPS} current={step} />}

      {step === 0 && (
        <form noValidate onSubmit={next} className="flex flex-col gap-5">
          <SectionHeader eyebrow="Step 1 of 2" title="Create your account" description="Use the name on your bank account so payroll matches." />
          <FormError error={form.formError} />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-4">
            <TextField label="First name" placeholder="Aisha" autoComplete="given-name" {...form.field("firstName")} />
            <TextField label="Last name" placeholder="Rahman" autoComplete="family-name" {...form.field("lastName")} />
          </div>
          <TextField label="Email address" type="email" leftIcon="mail" placeholder="name@harbourandco.com.au" autoComplete="email" {...form.field("email")} />
          <div className="flex flex-col gap-2.5">
            <TextField label="Password" type="password" leftIcon="lock" placeholder="Minimum 12 characters" autoComplete="new-password" {...form.field("password")} />
            <PasswordStrength password={form.values.password} />
          </div>
          <Button type="submit" fullWidth rightIcon="arrow_forward">
            Continue
          </Button>
          <p className="text-center type-label text-body">
            Already have an account? <TextLink to={AUTH_PATHS.login}>Sign in</TextLink>
          </p>
        </form>
      )}

      {step === 1 && (
        <form noValidate onSubmit={submit} className="flex flex-col gap-5">
          <SectionHeader eyebrow="Step 2 of 2" title="Contact and tax details" description="Needed for your payslips and ATO reporting." />
          <FormError error={form.formError} />
          <TextField label="Address" leftIcon="home" placeholder="12 Harbour St, Sydney NSW 2000" autoComplete="street-address" {...form.field("address")} />
          <TextField label="Phone number" type="tel" leftIcon="call" placeholder="0412 345 678" autoComplete="tel" {...form.field("phone")} />
          <TextField
            label="Tax file number"
            leftIcon="badge"
            placeholder="123 456 782"
            inputMode="numeric"
            autoComplete="off"
            helpText={
              <span className="flex items-start gap-1.5 text-body">
                <Icon name="info" size={16} className="text-brand-500" />
                8 or 9 digits. Without a TFN, tax is withheld at the top marginal rate.
              </span>
            }
            {...form.field("tfn")}
          />
          <TextField label="Website (optional)" leftIcon="language" placeholder="https://yourbusiness.com.au" autoComplete="url" {...form.field("website")} />
          <Checkbox
            label={
              <>
                I agree to the <a href="#terms">terms of service</a> and <a href="#privacy">privacy policy</a>.
              </>
            }
            {...form.checkbox("agree")}
          />
          <div className="flex gap-3">
            <Button variant="secondary" leftIcon="arrow_back" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button type="submit" fullWidth loading={form.submitting} className="flex-1">
              Create account
            </Button>
          </div>
        </form>
      )}

      {step === 2 && (
        <EmailSentPanel
          email={sent.email}
          purpose="activate your account"
          validFor="24 hours"
          cooldownSeconds={sent.resendAfter}
          onResend={() => authApi.resendVerification(sent.email)}
          footer={
            <p className="type-label">
              <TextLink to={AUTH_PATHS.login}>Back to sign in</TextLink>
            </p>
          }
        />
      )}
    </AuthLayout>
  );
}
