import { useState, type ReactNode } from "react";
import {
  BarChart,
  DetailList,
  LineChart,
  ProgressGauge,
  SearchField,
  Slider,
  Alert,
  Avatar,
  Badge,
  BrandLockup,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  DataTable,
  Dialog,
  Icon,
  IconButton,
  IconTile,
  Meter,
  PasswordStrength,
  SectionHeader,
  SegmentedControl,
  SelectField,
  Sidebar,
  Spinner,
  StatCard,
  StatusMessage,
  Stepper,
  TextField,
  TextLink,
  WidgetCard,
  useToast,
  type Tone,
} from "~/components/ui";
import { pageTitle } from "~/config/brand";

export const meta = () => [{ title: pageTitle("UI kit") }];

/** /ui — living documentation: every token and component, rendered with the real code. */
export default function UiKit() {
  const [mode, setMode] = useState<"staff" | "employee">("staff");
  const [password, setPassword] = useState("Harbour#20");
  const [checked, setChecked] = useState(true);
  const [step, setStep] = useState(1);
  const [outlet, setOutlet] = useState("cbd");
  const [dialog, setDialog] = useState(false);
  const [search, setSearch] = useState("");
  const [rating, setRating] = useState<number>(4);
  const toast = useToast();

  return (
    <div className="min-h-dvh bg-page">
      <header className="flex flex-wrap items-center justify-between gap-4 bg-card px-4 py-4 shadow-xs sm:px-8">
        <BrandLockup />
        <span className="type-eyebrow text-muted">UI kit · docs/components</span>
      </header>

      <main className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-10 sm:px-8">
        <SectionHeader as="h1" eyebrow="Design system" title="RosterPro UI kit" description="Tokens and components in app/styles/theme.css and app/components/ui." />

        <Section title="Colours" doc="theme.md">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {["brand-500", "brand-50", "navy-500", "navy-700", "gray-100", "gray-300", "gray-500", "green-500", "red-500", "amber-500", "cyan-500", "coral-500"].map((c) => (
              <div key={c} className="flex flex-col gap-1.5">
                <span className="h-12 rounded-md border border-line" style={{ background: `var(--color-${c})` }} />
                <code className="type-caption text-body">{c}</code>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Typography" doc="theme.md">
          <div className="flex flex-col gap-3">
            <p className="type-display text-heading">type-display</p>
            <p className="type-title text-heading">type-title</p>
            <p className="type-card-title text-heading">type-card-title</p>
            <p className="type-metric text-heading">type-metric</p>
            <p className="type-body">type-body — The quick brown fox jumps over the lazy dog.</p>
            <p className="type-label">type-label — Field labels and links</p>
            <p className="type-caption text-muted">type-caption — Hints and meta</p>
            <p className="type-eyebrow text-brand-500">type-eyebrow</p>
          </div>
        </Section>

        <Section title="Button / ButtonLink" doc="components/button.md">
          <Row>
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="subtle">Subtle</Button>
            <Button variant="text">Text</Button>
          </Row>
          <Row>
            <Button tone="success" leftIcon="check">
              Approve
            </Button>
            <Button tone="danger" variant="secondary" leftIcon="delete">
              Delete
            </Button>
            <Button loading>Saving</Button>
            <Button disabled>Disabled</Button>
          </Row>
          <Row>
            <Button size="sm">Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg" rightIcon="arrow_forward">
              Large
            </Button>
            <Button shape="rounded">Rounded</Button>
            <ButtonLink to="/login" variant="subtle">
              Link as button
            </ButtonLink>
          </Row>
        </Section>

        <Section title="TextField" doc="components/text-field.md">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <TextField label="Work email" leftIcon="mail" placeholder="name@company.com" />
            <TextField label="Password" type="password" leftIcon="lock" defaultValue="secret-password" />
            <TextField label="With help text" helpText="Shown under the field." />
            <TextField label="With error" defaultValue="nope" error="That does not look like a valid email address." />
            <TextField label="Disabled" disabled defaultValue="Read only" />
            <TextField label="Right slot" leftIcon="schedule" rightSlot={<span className="type-caption text-muted">hours</span>} defaultValue="7.5" />
          </div>
        </Section>

        <Section title="Checkbox · SegmentedControl · Stepper" doc="components/controls.md">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Checkbox label="Keep me logged in" checked={checked} onCheckedChange={setChecked} />
              <Checkbox label="With an error" error="Please accept the terms to continue." />
            </div>
            <SegmentedControl
              label="Demo"
              value={mode}
              onChange={setMode}
              options={[
                { value: "staff", label: "Business manager", icon: "work" },
                { value: "employee", label: "Employee", icon: "badge" },
              ]}
            />
            <div className="flex flex-col gap-3 md:col-span-2">
              <Stepper steps={["Your details", "Contact and tax", "Done"]} current={step} />
              <Row>
                <Button size="sm" variant="secondary" onClick={() => setStep((s) => Math.max(0, s - 1))}>
                  Previous
                </Button>
                <Button size="sm" onClick={() => setStep((s) => Math.min(2, s + 1))}>
                  Next
                </Button>
              </Row>
            </div>
          </div>
        </Section>

        <Section title="PasswordStrength" doc="components/password-strength.md">
          <div className="flex max-w-[440px] flex-col gap-2.5">
            <TextField label="Try a password" type="password" value={password} onValueChange={setPassword} />
            <PasswordStrength password={password} />
          </div>
        </Section>

        <Section title="Alert" doc="components/feedback.md">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(["brand", "success", "danger", "warning", "neutral"] as Tone[]).map((tone) => (
              <Alert key={tone} tone={tone} title={tone[0].toUpperCase() + tone.slice(1)}>
                A short, specific message for the {tone} tone.
              </Alert>
            ))}
            <Alert tone="danger" action={<Button variant="text" size="sm" className="-ml-2">Resend confirmation email</Button>}>
              Confirm your email address before signing in.
            </Alert>
          </div>
        </Section>

        <Section title="StatusMessage · IconTile · Spinner" doc="components/feedback.md">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <StatusMessage
              icon="mark_email_read"
              eyebrow="Almost done"
              title="Check your inbox"
              description="We sent a confirmation link to you@company.com."
              actions={<Button fullWidth leftIcon="refresh">Resend email</Button>}
            />
            <div className="flex flex-col gap-4">
              <Row>
                {(["brand", "success", "danger", "warning"] as Tone[]).map((tone) => (
                  <IconTile key={tone} icon="verified" tone={tone} />
                ))}
                <IconTile icon="bolt" size="md" />
              </Row>
              <Row>
                <Spinner className="text-brand-500" />
                <Spinner size={32} className="text-brand-500" />
              </Row>
            </div>
          </div>
        </Section>

        <Section title="Icon · IconButton · TextLink · BrandLockup · Card" doc="components/basics.md">
          <Row>
            <Icon name="calendar_month" size={28} className="text-brand-500" />
            <Icon name="calendar_month" size={28} filled className="text-brand-500" />
            <IconButton icon="notifications" label="Notifications" />
            <IconButton icon="add" label="Add" variant="subtle" />
            <IconButton icon="arrow_forward" label="Next" variant="primary" />
            <TextLink to="/login">A text link</TextLink>
          </Row>
          <Row>
            <BrandLockup />
            <span className="rounded-md bg-gradient-sheen p-3">
              <BrandLockup onDark />
            </span>
          </Row>
        </Section>

        <Section title="Avatar · Badge" doc="components/data-display.md">
          <Row>
            <Avatar name="Aisha Rahman" size="sm" />
            <Avatar name="Tom Whelan" />
            <Avatar name="Priya Naidu" size="lg" ring />
            {(["brand", "success", "warning", "danger", "neutral"] as Tone[]).map((t) => (
              <Badge key={t} tone={t}>
                {t}
              </Badge>
            ))}
            <Badge tone="success" icon="check_circle">
              Approved
            </Badge>
            <Badge tone="danger" variant="solid">
              Solid
            </Badge>
          </Row>
        </Section>

        <Section title="StatCard · WidgetCard · Meter" doc="components/data-display.md">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
            <StatCard label="Rostered this week" value="247.5h" icon="schedule" />
            <StatCard label="Wage cost" value="$7,979" variant="brand" spark={[18, 21, 20, 24, 23, 26, 28]} />
            <StatCard label="Open shifts" value="3" icon="event_available" hint="2 at Parramatta" />
          </div>
          <WidgetCard title="Coverage by outlet" subtitle="Rostered vs open hours" action={<Badge tone="warning">Draft</Badge>}>
            <Meter
              max={60}
              marker={50}
              label="42 rostered, 8 open, target 50"
              segments={[
                { value: 42, className: "bg-brand-500", label: "Rostered" },
                { value: 8, className: "bg-amber-500", label: "Open" },
              ]}
            />
          </WidgetCard>
        </Section>

        <Section title="BarChart · LineChart · ProgressGauge" doc="components/charts.md">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-4">
            <WidgetCard title="Wage cost" subtitle="Per week">
              <BarChart label="Wage cost per week" data={[24.8, 26.1, 25.3, 27.9, 26.5, 28.2]} labels={["W33", "W34", "W35", "W36", "W37", "W38"]} highlight={5} height={140} target={27} targetLabel="Budget" />
            </WidgetCard>
            <WidgetCard title="Cumulative cost" subtitle="Actual, then planned">
              <LineChart label="Cumulative cost" data={[2, 4.5, 7, 9.8, 12, 14.4, 17]} marker={4} dashedFrom={4} target={16} targetLabel="Budget" height={140} labels={["Mon", "Thu", "Sun"]} />
            </WidgetCard>
            <WidgetCard title="Onboarding">
              <div className="flex justify-center">
                <ProgressGauge value={63} caption="5 of 8 tasks complete" />
              </div>
            </WidgetCard>
          </div>
        </Section>

        <Section title="SearchField · DetailList · Slider" doc="components/data-display.md">
          <SearchField label="Search the team" placeholder="Search by name" value={search} onValueChange={setSearch} trailing="8 of 8" />
          <div className="grid gap-4 sm:grid-cols-2">
            <DetailList
              items={[
                { label: "Ordinary hours", detail: "60.0h @ $28.40", value: "$1,704.00" },
                { label: "PAYG withholding", value: "-$362.00", tone: "danger" },
                { label: "Net pay", value: "$1,874.78", tone: "success", strong: true },
              ]}
            />
            <Slider label="Service quality" hint="Weighting 35% · self-rated 4/5" value={rating} onValueChange={setRating} />
          </div>
        </Section>

        <Section title="DataTable" doc="components/data-display.md">
          <DataTable
            caption="Example"
            minWidth={480}
            rows={[
              { id: "1", name: "Aisha Rahman", hours: 7.5, ok: true },
              { id: "2", name: "Priya Naidu", hours: 7.5, ok: false },
            ]}
            rowKey={(r) => r.id}
            rowTone={(r) => (r.ok ? undefined : "danger")}
            columns={[
              { key: "name", header: "Employee", render: (r) => r.name },
              { key: "hours", header: "Actual", align: "right", render: (r) => `${r.hours}h` },
              { key: "loc", header: "Location", render: (r) => (r.ok ? "Verified on site" : "Outside geofence") },
            ]}
          />
        </Section>

        <Section title="SelectField · Dialog · Toast" doc="components/overlays.md">
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField label="Outlet" value={outlet} onValueChange={setOutlet} options={[{ value: "cbd", label: "Sydney CBD" }, { value: "bondi", label: "Bondi Junction" }]} />
            <SelectField variant="pill" label="Outlet" leftIcon="storefront" value={outlet} onValueChange={setOutlet} options={[{ value: "cbd", label: "Sydney CBD" }, { value: "bondi", label: "Bondi Junction" }]} />
          </div>
          <Row>
            <Button size="md" variant="secondary" onClick={() => setDialog(true)}>
              Open dialog
            </Button>
            <Button size="md" variant="secondary" onClick={() => toast("Roster published — 8 employees notified")}>
              Show toast
            </Button>
            <Button size="md" variant="secondary" onClick={() => toast("Couldn't publish", "danger")}>
              Error toast
            </Button>
          </Row>
          <Dialog open={dialog} onClose={() => setDialog(false)} title="Edit shift" description="Changes stay in draft until you publish." footer={<Button size="md" onClick={() => setDialog(false)}>Done</Button>}>
            <TextField label="Start" type="time" defaultValue="09:00" />
          </Dialog>
        </Section>

        <Section title="Sidebar" doc="components/navigation.md">
          <div className="overflow-hidden rounded-card border border-line">
            <Sidebar
              subtitle="Outlet manager"
              items={[
                { to: "/ui", label: "Dashboard", icon: "dashboard" },
                { to: "/roster", label: "Roster builder", icon: "calendar_month", badge: 2 },
              ]}
              footer={{ label: "Log out", icon: "logout", onClick: () => undefined }}
            />
          </div>
        </Section>
      </main>
    </div>
  );
}

function Section({ title, doc, children }: { title: string; doc: string; children: ReactNode }) {
  return (
    <Card padding="lg" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="type-card-title">{title}</h2>
        <code className="type-caption text-muted">docs/{doc}</code>
      </div>
      {children}
    </Card>
  );
}

const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>;
