import { Button, TextField, useToast } from "~/components/ui";
import { FormError } from "~/features/auth";
import { portalApi, type Profile } from "~/features/workforce";
import { useForm } from "~/hooks/useForm";
import { PortalCard } from "./PortalLayout";

interface Values {
  phone: string;
  address: string;
  ecName: string;
  ecPhone: string;
  ecRelationship: string;
}

/** Personal details and emergency contact. Phone numbers are validated by the API (AU format). */
export function ProfileForm({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const toast = useToast();
  const form = useForm<Values>({
    phone: profile.phone,
    address: profile.address,
    ecName: profile.emergencyContact.name,
    ecPhone: profile.emergencyContact.phone,
    ecRelationship: profile.emergencyContact.relationship,
  });

  const submit = form.handleSubmit(async (v) => {
    try {
      const { profile: next } = await portalApi.updateProfile({
        phone: v.phone,
        address: v.address,
        emergencyContact: { name: v.ecName, phone: v.ecPhone, relationship: v.ecRelationship },
      });
      onSaved(next);
      toast("Details saved");
    } catch (e) {
      // Map the API's nested field name onto this form's flat one.
      const fields = (e as { fields?: Record<string, string> }).fields;
      if (fields?.["emergencyContact.phone"]) fields.ecPhone = fields["emergencyContact.phone"];
      throw e;
    }
  });

  return (
    <PortalCard title="Personal details">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError error={form.formError} />
        <TextField label="Mobile" type="tel" leftIcon="call" {...form.field("phone")} />
        <TextField label="Home address" leftIcon="home" {...form.field("address")} />
        <h3 className="type-label font-bold text-heading">Emergency contact</h3>
        <TextField label="Name" {...form.field("ecName")} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Phone" type="tel" {...form.field("ecPhone")} />
          <TextField label="Relationship" {...form.field("ecRelationship")} />
        </div>
        <Button type="submit" fullWidth size="md" loading={form.submitting}>
          Save details
        </Button>
      </form>
    </PortalCard>
  );
}
