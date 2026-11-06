import { useState } from "react";
import { Alert, Badge, Button, ButtonLink, Icon, IconTile, ProgressGauge, WidgetCard, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { GROUP_TONE, onboardingApi, type Onboarding } from "~/features/onboarding/api";
import { longDate } from "~/features/payroll";
import { EmployeeFormDialog, LoginDetailsDialog, type EmployeeLogin } from "~/features/team";
import { Loadable, PageHeader, RequirePermission } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";
import { cn } from "~/lib/cn";
import { formatShortDate } from "~/lib/dates";

export const meta = () => [{ title: pageTitle("Onboarding") }];

/** What completes an auto task, for its hint. */
const AUTO_HINT: Record<string, string> = {
  tfn: "Ticks itself once a TFN is on file",
  super: "Ticks itself once a super fund is on file",
  bank: "Ticks itself once bank details are on file",
  workRights: "Ticks itself when work rights are verified in Team",
  portal: "Ticks itself after their first portal login",
  roster: "Ticks itself once they're on a published roster",
};

export default function OnboardingRoute() {
  return (
    <RequirePermission permission="manageTeam">
      <OnboardingPage />
    </RequirePermission>
  );
}

/** New-hire checklists: tasks, progress, compliance checks and "ready for the first shift". */
function OnboardingPage() {
  const toast = useToast();
  const list = useQuery(() => onboardingApi.list().then((r) => r.onboardings), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [login, setLogin] = useState<{ login: EmployeeLogin; name: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const toggle = useAction(async (o: Onboarding, key: string, done: boolean) => {
    setBusyKey(key);
    try {
      await onboardingApi.setTask(o.id, key, done);
      await list.reload();
    } finally {
      setBusyKey(null);
    }
  });
  const remove = useAction(async (o: Onboarding) => {
    await onboardingApi.remove(o.id);
    toast(`Removed ${o.employee.name}'s checklist`);
    setSelectedId(null);
    await list.reload();
  });

  return (
    <>
      <PageHeader title="Onboarding" description="Every new hire gets the same checklist. Payroll and roster tasks tick themselves as the details arrive." />
      <Loadable query={list}>
        {(all) => {
          const o = all.find((x) => x.id === selectedId) ?? all[0];
          return (
            <>
              <div className="flex flex-wrap items-center gap-2.5 rounded-card bg-card px-5 py-4 shadow-card">
                {all.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => setSelectedId(x.id)}
                    aria-pressed={x.id === o?.id}
                    className={cn("rounded-pill px-4 py-2 type-label font-bold transition-colors", x.id === o?.id ? "bg-brand-500 text-white" : "bg-sunken text-body hover:bg-brand-50")}
                  >
                    {x.employee.name} · {x.progress.pct}%
                  </button>
                ))}
                {!all.length && <span className="type-caption text-muted">No one is onboarding right now.</span>}
                <div className="flex-1" />
                <Button size="sm" leftIcon="person_add" onClick={() => setAdding(true)}>
                  New hire
                </Button>
              </div>

              {o && (
                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
                  <WidgetCard
                    title={`${o.employee.name} — ${o.employee.position}${o.employee.outlet ? `, ${o.employee.outlet}` : ""}`}
                    subtitle={`${o.employee.employeeId} · starts ${longDate(o.startDate)}${o.firstShift ? ` · first shift ${formatShortDate(o.firstShift.date)}, ${o.firstShift.start} – ${o.firstShift.end}` : ""}`}
                    action={
                      <Button size="sm" variant="text" tone="danger" loading={remove.pending} onClick={() => void remove.run(o)}>
                        Remove
                      </Button>
                    }
                  >
                    <div className="flex flex-col gap-2.5">
                      {o.tasks.map((t) => (
                        <div key={t.key} className={cn("flex items-center gap-3.5 rounded-md px-4 py-3.5", t.done ? "bg-green-100" : "bg-sunken")}>
                          <button
                            type="button"
                            disabled={Boolean(t.auto) || busyKey === t.key}
                            onClick={() => void toggle.run(o, t.key, !t.done)}
                            aria-pressed={t.done}
                            aria-label={`${t.done ? "Untick" : "Tick"} ${t.title}`}
                            title={t.auto ? AUTO_HINT[t.auto] : undefined}
                            className={cn(
                              "inline-flex size-[26px] shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                              t.done ? "border-green-500 bg-green-500 text-white" : "border-line-field bg-transparent",
                              t.auto ? "cursor-default" : "cursor-pointer hover:border-brand-500",
                            )}
                          >
                            {t.done && <Icon name="check" size={16} filled />}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className={cn("type-label font-bold text-heading", t.done && "line-through")}>{t.title}</div>
                            <div className="type-caption text-muted">
                              {t.owner} · due {formatShortDate(t.due)}
                              {t.auto && !t.done && ` · ${AUTO_HINT[t.auto]}`}
                            </div>
                          </div>
                          <Badge tone={GROUP_TONE[t.group] ?? "neutral"}>{t.group}</Badge>
                        </div>
                      ))}
                    </div>
                  </WidgetCard>

                  <div className="flex flex-col gap-5">
                    <WidgetCard title="Progress">
                      <div className="flex justify-center">
                        <ProgressGauge value={o.progress.pct} size={200} caption={`${o.progress.done} of ${o.progress.total} tasks complete`} />
                      </div>
                    </WidgetCard>
                    <WidgetCard title="Compliance checks">
                      <div className="flex flex-col gap-3">
                        {o.compliance.map((c) => (
                          <div key={c.key} className="flex items-center gap-3">
                            <IconTile icon={c.ok ? "verified" : "gpp_maybe"} tone={c.ok ? "success" : "danger"} size="md" />
                            <div className="min-w-0 flex-1">
                              <div className="type-label font-bold text-heading">{c.label}</div>
                              <div className="type-caption text-muted">{c.detail}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </WidgetCard>
                    {o.status === "complete" && (
                      <div className="rounded-card bg-gradient-brand px-5 py-[18px] text-white shadow-brand-soft">
                        <div className="mb-1 font-display text-lg font-bold">Ready for the first shift</div>
                        <p className="type-body text-white/88">
                          {o.employee.name.split(" ")[0]} is set up{o.firstShift ? ` and rostered for ${formatShortDate(o.firstShift.date)}, ${o.firstShift.start} – ${o.firstShift.end}` : ""}. Probation review is due {longDate(o.probationReview)}.
                        </p>
                      </div>
                    )}
                    {o.status !== "complete" && !o.firstShift && (
                      <Alert tone="brand" icon="calendar_month" action={<ButtonLink size="sm" variant="text" to={`/roster?from=${o.startDate}`}>Open roster</ButtonLink>}>
                        Add their first week to the roster and publish it.
                      </Alert>
                    )}
                  </div>
                </div>
              )}
            </>
          );
        }}
      </Loadable>

      <EmployeeFormDialog
        open={adding}
        title="New hire"
        description="Adds them to the team with a portal login and starts their onboarding checklist."
        submitLabel="Start onboarding"
        onClose={() => setAdding(false)}
        onSubmit={async (input) => {
          const r = await onboardingApi.create(input);
          setAdding(false);
          setSelectedId(r.onboarding.id);
          setLogin({ login: r.login, name: r.onboarding.employee.name.split(" ")[0] });
          await list.reload();
        }}
      />
      <LoginDetailsDialog login={login?.login ?? null} name={login?.name ?? ""} onClose={() => setLogin(null)} />
    </>
  );
}
