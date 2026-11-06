import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { Button, SectionHeader, SelectField, Stepper, TextField } from "~/components/ui";
import { BRAND, pageTitle } from "~/config/brand";
import { AuthLayout, FormError, homePathFor, useAuth } from "~/features/auth";
import { AU_STATES, AU_TIME_ZONES, companyApi, slugify } from "~/features/company/api";
import { useDebouncedValue } from "~/hooks/useDebouncedValue";
import { useForm } from "~/hooks/useForm";
import { createValidator, required, slug } from "~/lib/validation";

export const meta = () => [{ title: pageTitle("Set up your workplace") }];

interface Values {
  name: string;
  slug: string;
  timeZone: string;
  abn: string;
  outletName: string;
  outletAddress: string;
  outletState: string;
}

const STEPS = ["Your business", "First outlet"];
const validateBusiness = createValidator<Values>({ name: [required("Enter your business name.")], slug: [required(), slug()] });
const validateOutlet = createValidator<Values>({ outletName: [required("Name your first outlet.")] });

const HERO = {
  title: "Set up your workplace.",
  description: `Two quick steps and ${BRAND.name} is ready: your business, then your first outlet. Add more outlets, staff and employees once you're in.`,
  features: [
    { icon: "badge", label: "Employees log in with your company identifier" },
    { icon: "share_location", label: "Set each outlet's geofence on the Locations screen" },
  ],
};

/**
 * /setup — first run for a business manager who signed up. Creates the workplace and its first
 * outlet and makes them its admin. Staff who already belong to a workplace never see it.
 */
export default function Setup() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<0 | 1>(0);
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugFree, setSlugFree] = useState<boolean | null>(null);
  const form = useForm<Values>({ name: "", slug: "", timeZone: "Australia/Sydney", abn: "", outletName: "", outletAddress: "", outletState: "NSW" });
  const { values, setValue } = form;

  // Suggest an identifier from the name until the user edits it themselves.
  useEffect(() => {
    if (!slugTouched) setValue("slug", slugify(values.name));
  }, [values.name, slugTouched, setValue]);

  const debouncedSlug = useDebouncedValue(values.slug, 400);
  useEffect(() => {
    setSlugFree(null);
    if (slug()(debouncedSlug, values)) return;
    let live = true;
    companyApi.slugAvailable(debouncedSlug).then((r) => live && setSlugFree(r.available), () => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSlug]);

  if (!user) return null;
  if (user.company || user.role === "employee") return <Navigate replace to={homePathFor(user)} />;

  const next = form.handleSubmit(() => {
    if (slugFree === false) {
      form.setErrors({ slug: "That identifier is taken. Try another." });
      return;
    }
    setStep(1);
  }, validateBusiness);

  const submit = form.handleSubmit(async (v) => {
    try {
      const { user: updated } = await companyApi.setup({
        name: v.name.trim(),
        slug: v.slug,
        timeZone: v.timeZone,
        ...(v.abn.trim() && { abn: v.abn.trim() }),
        outlet: { name: v.outletName.trim(), address: v.outletAddress.trim(), state: v.outletState },
      });
      signIn(updated);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setStep(0); // slug / name errors belong to step 1
      throw err;
    }
  }, validateOutlet);

  const slugHelp = slugFree === true ? "Available — employees type this to log in." : "Employees type this on the login screen.";

  return (
    <AuthLayout hero={HERO} width="md">
      <Stepper steps={STEPS} current={step} />
      {step === 0 && (
        <form noValidate onSubmit={next} className="flex flex-col gap-5">
          <SectionHeader eyebrow="Step 1 of 2" title="Your business" description={`Hi ${user.firstName} — this creates your workplace on ${BRAND.name}. You'll be its admin.`} />
          <FormError error={form.formError} />
          <TextField label="Business name" leftIcon="storefront" placeholder="Harbour & Co." autoComplete="organization" {...form.field("name")} />
          <TextField
            label="Company identifier"
            leftIcon="badge"
            placeholder="harbourco"
            {...form.field("slug")}
            onValueChange={(v) => {
              setSlugTouched(true);
              setValue("slug", v.toLowerCase().replace(/[^a-z0-9-]/g, ""));
            }}
            error={form.errors.slug ?? (slugFree === false ? "That identifier is taken. Try another." : undefined)}
            helpText={slugHelp}
          />
          <SelectField label="Time zone" leftIcon="schedule" {...form.field("timeZone")} options={AU_TIME_ZONES.map((z) => ({ value: z.value, label: z.label }))} />
          <TextField label="ABN (optional)" leftIcon="receipt_long" inputMode="numeric" placeholder="51 824 753 556" helpText="Printed on payslips and sent with STP reports." {...form.field("abn")} />
          <Button type="submit" fullWidth rightIcon="arrow_forward">
            Continue
          </Button>
        </form>
      )}
      {step === 1 && (
        <form noValidate onSubmit={submit} className="flex flex-col gap-5">
          <SectionHeader eyebrow="Step 2 of 2" title="Your first outlet" description="A site your team works at. You can add the rest later." />
          <FormError error={form.formError} />
          <TextField label="Outlet name" leftIcon="store" placeholder="Sydney CBD" {...form.field("outletName")} />
          <TextField label="Address (optional)" leftIcon="home" placeholder="1 Martin Place, Sydney NSW 2000" autoComplete="street-address" {...form.field("outletAddress")} />
          <SelectField label="State" leftIcon="map" {...form.field("outletState")} options={AU_STATES.map((s) => ({ value: s, label: s }))} />
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button type="submit" fullWidth loading={form.submitting} leftIcon="rocket_launch">
              Create workplace
            </Button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
