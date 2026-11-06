import { Link } from "react-router";
import { Avatar, Badge, Icon, LineChart, Meter, StatCard, WidgetCard, type Tone } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { Loadable, PageHeader, useWorkforce, workforceApi, type DashboardData } from "~/features/workforce";
import { useQuery } from "~/hooks/useQuery";
import { formatLongDate, formatRange, formatShortDate } from "~/lib/dates";
import { hours, money0, plural, signedHours } from "~/lib/format";

export const meta = () => [{ title: pageTitle("Dashboard") }];

const ACTION_TONES: Record<Tone, string> = {
  danger: "bg-red-100 text-red-500",
  warning: "bg-amber-100 text-amber-700",
  brand: "bg-brand-50 text-brand-500",
  success: "bg-green-100 text-green-500",
  neutral: "bg-gray-100 text-subtle",
};

/** What needs a manager's attention this week, most urgent first. Items with nothing to do are hidden. */
function actionsFor(d: DashboardData) {
  const t = d.timesheets;
  return [
    { show: d.roster.errors > 0, icon: "error", tone: "danger", title: plural(d.roster.errors, "roster conflict"), meta: "Publishing is blocked for this week", cta: "Resolve", to: "/roster" },
    { show: t.geofenceAlerts > 0, icon: "gpp_maybe", tone: "danger", title: plural(t.geofenceAlerts, "geofence alert"), meta: "Clock events outside an outlet", cta: "Review", to: "/timesheets" },
    { show: t.pending > 0, icon: "schedule", tone: "warning", title: `${plural(t.pending, "timesheet")} to approve`, meta: `${hours(t.overtimeHours, 2)} overtime flagged`, cta: "Review", to: "/timesheets" },
    { show: d.pendingRequests > 0, icon: "swap_horiz", tone: "brand", title: plural(d.pendingRequests, "shift request"), meta: "Swaps and open-shift pick-ups", cta: "Open", to: "/roster" },
    { show: t.overtimeAlerts.length > 0, icon: "more_time", tone: "warning", title: `${plural(t.overtimeAlerts.length, "person", "people")} near overtime`, meta: t.overtimeAlerts.map((a) => a.employee.name).join(", "), cta: "View", to: "/timesheets" },
    { show: d.roster.unpublishedChanges > 0 && d.roster.errors === 0, icon: "send", tone: "success", title: `${plural(d.roster.unpublishedChanges, "unpublished change")}`, meta: "Staff won't see them until you publish", cta: "Publish", to: "/roster" },
  ].filter((a) => a.show) as Array<{ icon: string; tone: Tone; title: string; meta: string; cta: string; to: string }>;
}

export default function Dashboard() {
  const { timeZone } = useWorkforce();
  const query = useQuery(() => workforceApi.dashboard(), []);

  return (
    <>
      <PageHeader title="Dashboard" description={query.data ? `${formatLongDate(query.data.today)} · this week's roster, hours and attendance.` : undefined} />
      <Loadable query={query}>
        {(d) => {
          const actions = actionsFor(d);
          const maxCoverage = Math.max(1, ...d.coverage.map((c) => c.rosteredHours + c.openHours));
          return (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-5">
                <StatCard label="Rostered this week" value={hours(d.roster.hours)} icon="schedule" hint={formatRange(d.period.from, d.period.to)} />
                <StatCard label="Est. wage cost" value={money0(d.roster.wageCost)} variant="brand" hint="Incl. penalty rates" />
                <StatCard label="Open shifts" value={d.roster.openShifts} icon="event_available" />
                <StatCard label="Conflicts" value={d.roster.errors} icon="error" hint={d.roster.warnings ? plural(d.roster.warnings, "warning") : undefined} />
              </div>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-5">
                <WageCostCard wage={d.wageCost} today={d.today} />
                <WidgetCard title="Coverage by outlet" subtitle="Rostered vs open hours this week">
                  <ul className="flex flex-col gap-4">
                    {d.coverage.map((c) => (
                      <li key={c.outlet.id}>
                        <div className="mb-1.5 flex items-baseline justify-between gap-2">
                          <span className="type-label font-bold text-heading">{c.outlet.name}</span>
                          <span className="type-caption text-muted">
                            {hours(c.rosteredHours)}
                            {c.openHours > 0 && <span className="text-amber-700"> · {hours(c.openHours)} open</span>}
                          </span>
                        </div>
                        <Meter
                          max={maxCoverage}
                          label={`${c.outlet.name}: ${c.rosteredHours} hours rostered, ${c.openHours} open`}
                          segments={[
                            { value: c.rosteredHours, className: "bg-brand-500", label: "Rostered" },
                            { value: c.openHours, className: "bg-amber-500", label: "Open" },
                          ]}
                        />
                      </li>
                    ))}
                  </ul>
                </WidgetCard>
              </div>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-5">
                <WidgetCard title="Needs your action" subtitle={actions.length ? plural(actions.length, "item") + " waiting" : "All clear"}>
                  <ul className="flex flex-col gap-2.5">
                    {actions.map((a) => (
                      <li key={a.title} className="flex items-center gap-3 rounded-md bg-gray-100 px-3.5 py-3">
                        <span className={`inline-flex size-[38px] shrink-0 items-center justify-center rounded-md ${ACTION_TONES[a.tone]}`}>
                          <Icon name={a.icon} size={20} filled />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="type-label font-bold text-heading">{a.title}</div>
                          <div className="truncate type-caption text-muted">{a.meta}</div>
                        </div>
                        <Link to={a.to} className="type-label font-bold text-brand-500 no-underline hover:text-brand-600">
                          {a.cta}
                        </Link>
                      </li>
                    ))}
                    {!actions.length && <li className="type-body text-muted">Nothing needs your attention right now.</li>}
                  </ul>
                </WidgetCard>
                <WidgetCard title="On shift now" subtitle={`${formatLongDate(d.today)} · ${new Intl.DateTimeFormat("en-AU", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date())}`}>
                  <ul className="flex flex-col gap-3">
                    {d.attendance.map((p) => (
                      <li key={p.employee.id + p.shift} className="flex items-center gap-3">
                        <Avatar name={p.employee.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="type-label font-bold text-heading">{p.employee.name}</div>
                          <div className="type-caption text-muted">
                            {p.outlet} · {p.shift}
                          </div>
                        </div>
                        <Badge tone={p.tone}>{p.status}</Badge>
                      </li>
                    ))}
                    {!d.attendance.length && <li className="type-body text-muted">Nobody is rostered today.</li>}
                  </ul>
                </WidgetCard>
              </div>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-5">
                <WidgetCard title="Hours this week" subtitle="Worked, from approved and pending timesheets">
                  <dl className="grid grid-cols-2 gap-3">
                    {[
                      { label: "Paid hours", value: hours(d.timesheets.paidHours) },
                      { label: "Overtime", value: hours(d.timesheets.overtimeHours, 2) },
                      { label: "Actual vs rostered", value: signedHours(d.timesheets.varianceHours) },
                      { label: "On the clock now", value: String(d.timesheets.onTheClock) },
                    ].map((s) => (
                      <div key={s.label} className="rounded-md bg-gray-100 px-4 py-3">
                        <dt className="type-caption text-muted">{s.label}</dt>
                        <dd className="font-display text-lg font-bold text-heading">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                </WidgetCard>
              </div>
            </div>
          );
        }}
      </Loadable>
    </>
  );
}

/** Cumulative wage cost across the pay period (actual, then planned from the roster) against the budget. */
function WageCostCard({ wage, today }: { wage: DashboardData["wageCost"]; today: string }) {
  let running = 0;
  const cumulative = wage.days.map((d) => (running += d.cost));
  const firstPlanned = wage.days.findIndex((d) => d.planned);
  const todayIndex = wage.days.findIndex((d) => d.date === today);
  const mid = wage.days[Math.floor(wage.days.length / 2)]?.date;
  const over = wage.budget > 0 && wage.total > wage.budget;
  return (
    <WidgetCard
      title="Wage cost vs budget"
      subtitle={`Pay period ${formatRange(wage.from, wage.to)} · ${money0(wage.total)}${wage.budget ? ` of ${money0(wage.budget)} budget` : " forecast"}`}
      action={wage.budget > 0 ? <Badge tone={over ? "danger" : "success"}>{over ? "Over budget" : "On budget"}</Badge> : <Link to="/settings" className="type-caption font-bold text-brand-500 no-underline">Set a budget</Link>}
    >
      <LineChart
        label="Cumulative wage cost this pay period"
        data={cumulative}
        target={wage.budget || undefined}
        targetLabel={wage.budget ? "Budget" : undefined}
        marker={todayIndex >= 0 ? todayIndex : undefined}
        dashedFrom={firstPlanned > 0 ? firstPlanned - 1 : undefined}
        labels={[formatShortDate(wage.from), mid ? formatShortDate(mid) : "", formatShortDate(wage.to)]}
        height={200}
        format={money0}
      />
      <p className="mt-2 type-caption text-muted">Solid: actual from timesheets · dotted: planned from the published roster.</p>
    </WidgetCard>
  );
}
