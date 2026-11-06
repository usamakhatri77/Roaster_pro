import { useEffect, useState } from "react";
import { Avatar, Badge, Button, ButtonLink, Dialog, SelectField, TextField, WidgetCard, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { FormError, useAuth } from "~/features/auth";
import { AU_STATES, AU_TIME_ZONES, companyApi, type CompanySettings, type StaffMember } from "~/features/company/api";
import { Loadable, PageHeader, RequirePermission, ROLE_LABELS, STAFF_ROLES, useWorkforce, workforceApi } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useForm } from "~/hooks/useForm";
import { useQuery } from "~/hooks/useQuery";
import { accountNumber, bsb, createValidator, isEmail, matches, nonNegativeNumber, optional, required } from "~/lib/validation";

export const meta = () => [{ title: pageTitle("Settings") }];

export default function SettingsRoute() {
  return (
    <RequirePermission permission="manageCompany">
      <SettingsPage />
    </RequirePermission>
  );
}

/** Admin-only: workplace details, payroll bank account, outlets and staff accounts. */
function SettingsPage() {
  const settings = useQuery(() => companyApi.settings().then((r) => r.company), []);
  return (
    <>
      <PageHeader title="Settings" description="Your workplace, the account wages are paid from, outlets and who can log in to the staff app." />
      <Loadable query={settings}>
        {(c) => (
          <div className="grid items-start gap-5 xl:grid-cols-2">
            <WorkplaceCard company={c} onSaved={() => void settings.reload()} />
            <PayrollCard company={c} onSaved={() => void settings.reload()} />
            <OutletsCard />
            <StaffCard />
          </div>
        )}
      </Loadable>
    </>
  );
}

type WorkplaceValues = { name: string; meta: string; timeZone: string; abn: string; weeklyWageBudget: string };

function WorkplaceCard({ company: c, onSaved }: { company: CompanySettings; onSaved: () => void }) {
  const toast = useToast();
  const { refresh } = useAuth();
  const form = useForm<WorkplaceValues>(
    { name: c.name, meta: c.meta, timeZone: c.timeZone, abn: c.abn, weeklyWageBudget: String(c.weeklyWageBudget || "") },
    createValidator<WorkplaceValues>({ name: [required()], abn: [optional(matches(/^\d{11}$/, "An ABN is 11 digits."))], weeklyWageBudget: [optional(nonNegativeNumber())] }),
  );
  const submit = form.handleSubmit(async (v) => {
    await companyApi.updateSettings({ name: v.name.trim(), meta: v.meta.trim(), timeZone: v.timeZone, abn: v.abn.replace(/\s/g, ""), weeklyWageBudget: Number(v.weeklyWageBudget || 0) });
    toast("Workplace details saved");
    await refresh(); // the name shows in the header
    onSaved();
  });
  return (
    <WidgetCard title="Workplace" subtitle={`Employees log in with the identifier “${c.slug}”.`}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <FormError error={form.formError} />
        <TextField label="Business name" {...form.field("name")} />
        <TextField label="Login screen subtitle" placeholder="5 outlets · Sydney" helpText="Shown under your name on the employee login screen" {...form.field("meta")} />
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField label="Time zone" {...form.field("timeZone")} options={AU_TIME_ZONES.map((z) => ({ value: z.value, label: z.label }))} />
          <TextField label="ABN" inputMode="numeric" {...form.field("abn")} />
        </div>
        <TextField label="Weekly wage budget ($)" inputMode="decimal" helpText="Drawn against actual cost on the dashboard. Leave empty for none." {...form.field("weeklyWageBudget")} />
        <div>
          <Button size="md" type="submit" loading={form.submitting}>
            Save
          </Button>
        </div>
      </form>
    </WidgetCard>
  );
}

type PayrollValues = { periodStart: string; accountName: string; bsb: string; accountNumber: string; bankCode: string; apcaId: string };

function PayrollCard({ company: c, onSaved }: { company: CompanySettings; onSaved: () => void }) {
  const toast = useToast();
  const b = c.payroll.bank;
  const form = useForm<PayrollValues>(
    { periodStart: c.payroll.periodStart, accountName: b.accountName, bsb: b.bsb, accountNumber: b.accountNumber, bankCode: b.bankCode, apcaId: b.apcaId },
    createValidator<PayrollValues>({
      periodStart: [required()],
      bsb: [optional(bsb())],
      accountNumber: [optional(accountNumber())],
      bankCode: [optional(matches(/^[A-Za-z]{3}$/, "Three letters, e.g. CBA."))],
      apcaId: [optional(matches(/^\d{6}$/, "Six digits from your bank."))],
    }),
  );
  const submit = form.handleSubmit(async (v) => {
    const digits = v.bsb.replace(/\D/g, "");
    await companyApi.updateSettings({
      payroll: {
        periodStart: v.periodStart,
        bank: { accountName: v.accountName.trim(), bsb: digits ? `${digits.slice(0, 3)}-${digits.slice(3)}` : "", accountNumber: v.accountNumber.replace(/\s/g, ""), bankCode: v.bankCode.toUpperCase(), apcaId: v.apcaId },
      },
    });
    toast("Payroll settings saved");
    onSaved();
  });
  return (
    <WidgetCard title="Payroll" subtitle="Fortnightly pay periods. The ABA bank file debits this account.">
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <FormError error={form.formError} />
        <TextField label="A pay period starts on" type="date" helpText="Any Monday — periods repeat every 14 days from it" {...form.field("periodStart")} />
        <TextField label="Account name" placeholder="Harbour & Co Pty Ltd" {...form.field("accountName")} />
        <div className="grid gap-5 sm:grid-cols-[150px_1fr]">
          <TextField label="BSB" inputMode="numeric" {...form.field("bsb")} />
          <TextField label="Account number" inputMode="numeric" {...form.field("accountNumber")} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Bank code" placeholder="CBA" helpText="APCA three-letter code" {...form.field("bankCode")} />
          <TextField label="APCA user ID" inputMode="numeric" placeholder="301500" helpText="Issued by your bank for direct entry" {...form.field("apcaId")} />
        </div>
        <div>
          <Button size="md" type="submit" loading={form.submitting}>
            Save
          </Button>
        </div>
      </form>
    </WidgetCard>
  );
}

function OutletsCard() {
  const toast = useToast();
  const { outlets, reloadOutlets } = useWorkforce();
  const form = useForm({ name: "", state: "NSW" }, createValidator({ name: [required("Name the outlet.")] }));
  const add = form.handleSubmit(async (v) => {
    await workforceApi.createOutlet({ name: v.name.trim(), state: v.state });
    form.reset({ state: v.state });
    toast(`${v.name.trim()} added — set its geofence on the Locations screen`);
    await reloadOutlets();
  });
  const remove = useAction(async (id: string, name: string) => {
    await workforceApi.deleteOutlet(id);
    toast(`${name} removed`);
    await reloadOutlets();
  });
  return (
    <WidgetCard title="Outlets" subtitle={`${outlets.length} active`} action={<ButtonLink size="sm" variant="text" to="/locations">Geofences</ButtonLink>}>
      <div className="flex flex-col gap-4">
        <ul className="flex flex-col">
          {outlets.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
              <div className="min-w-0">
                <div className="type-label font-bold text-heading">{o.name}</div>
                <div className="truncate type-caption text-muted">{o.address || o.state}</div>
              </div>
              <Button size="sm" variant="text" tone="danger" disabled={outlets.length <= 1} onClick={() => void remove.run(o.id, o.name)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
        <form noValidate onSubmit={add} className="flex flex-wrap items-end gap-3">
          <FormError error={form.formError} />
          <TextField label="New outlet" placeholder="Surry Hills" className="min-w-[200px] flex-1" {...form.field("name")} />
          <SelectField label="State" className="w-28" {...form.field("state")} options={AU_STATES.map((s) => ({ value: s, label: s }))} />
          <Button size="md" type="submit" leftIcon="add" loading={form.submitting}>
            Add
          </Button>
        </form>
      </div>
    </WidgetCard>
  );
}

const STATUS_TONE = { active: "success", invited: "warning", inactive: "neutral" } as const;

function StaffCard() {
  const toast = useToast();
  const { user } = useAuth();
  const staff = useQuery(() => companyApi.staff().then((r) => r.staff), []);
  const [inviting, setInviting] = useState(false);
  const update = useAction(async (s: StaffMember, body: { role?: StaffMember["role"]; isActive?: boolean }) => {
    await companyApi.updateStaff(s.id, body);
    toast(body.isActive === false ? `${s.firstName} can no longer log in` : body.isActive ? `${s.firstName} reactivated` : `${s.firstName} is now ${ROLE_LABELS[body.role!]}`);
    await staff.reload();
  });
  return (
    <WidgetCard
      title="Staff accounts"
      subtitle="Managers, HR and payroll log in with email, password and a code."
      action={
        <Button size="sm" leftIcon="person_add" onClick={() => setInviting(true)}>
          Invite
        </Button>
      }
    >
      <Loadable query={staff}>
        {(list) => (
          <ul className="flex flex-col">
            {list.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-b-0">
                <Avatar name={s.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="type-label font-bold text-heading">
                    {s.name}
                    {s.id === user?.id && <span className="font-normal text-muted"> (you)</span>}
                  </div>
                  <div className="truncate type-caption text-muted">{s.email}</div>
                </div>
                <Badge tone={STATUS_TONE[s.status]}>{s.status === "invited" ? "Invited" : s.status === "active" ? "Active" : "Inactive"}</Badge>
                <SelectField
                  label="Role"
                  className="w-44"
                  value={s.role}
                  disabled={!s.isActive}
                  onValueChange={(role) => void update.run(s, { role: role as StaffMember["role"] })}
                  options={STAFF_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
                />
                {s.id !== user?.id && (
                  <Button size="sm" variant="text" tone={s.isActive ? "danger" : "brand"} onClick={() => void update.run(s, { isActive: !s.isActive })}>
                    {s.isActive ? "Deactivate" : "Reactivate"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Loadable>
      <InviteDialog open={inviting} onClose={() => setInviting(false)} onInvited={async (email) => (setInviting(false), toast(`Invite sent to ${email}`), await staff.reload())} />
    </WidgetCard>
  );
}

type InviteValues = { firstName: string; lastName: string; email: string; role: string };

function InviteDialog({ open, onClose, onInvited }: { open: boolean; onClose: () => void; onInvited: (email: string) => Promise<void> }) {
  const form = useForm<InviteValues>({ firstName: "", lastName: "", email: "", role: "manager" }, createValidator<InviteValues>({ firstName: [required()], lastName: [required()], email: [required(), isEmail()] }));
  useEffect(() => {
    if (open) form.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const submit = form.handleSubmit(async (v) => {
    await companyApi.inviteStaff({ firstName: v.firstName.trim(), lastName: v.lastName.trim(), email: v.email.trim(), role: v.role as StaffMember["role"] });
    await onInvited(v.email.trim());
  });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Invite a staff member"
      description="They get an email with a link to choose their password (valid for 72 hours)."
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button size="md" type="submit" form="invite-form" loading={form.submitting}>
            Send invite
          </Button>
        </>
      }
    >
      <form id="invite-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <FormError error={form.formError} />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="First name" {...form.field("firstName")} />
          <TextField label="Last name" {...form.field("lastName")} />
        </div>
        <TextField label="Work email" type="email" leftIcon="mail" {...form.field("email")} />
        <SelectField label="Role" {...form.field("role")} options={STAFF_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} />
      </form>
    </Dialog>
  );
}
