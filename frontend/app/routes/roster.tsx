import { useState } from "react";
import { Badge, Button } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { useAuth } from "~/features/auth";
import { EmployeeSettingsDialog, IssuesPanel, OpenShiftsCard, RequestsCard, RosterGrid, RosterSummaryCard, ShiftDialog, TemplatesDialog, type ShiftDraft } from "~/features/roster";
import { Loadable, PageHeader, PeriodNavigator, can, usePeriod, workforceApi, type Employee, type RosterResponse, type ShiftRequest } from "~/features/workforce";
import { useToast } from "~/components/ui";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";
import { plural } from "~/lib/format";

export const meta = () => [{ title: pageTitle("Roster builder") }];

function statusBadge(r: RosterResponse) {
  const s = r.summary;
  if (s.status === "empty") return <Badge tone="neutral">Empty</Badge>;
  if (s.status === "published") return <Badge tone="success" icon="check_circle">Published</Badge>;
  return (
    <Badge tone="warning" icon="edit_note">
      Draft · {plural(s.unpublishedChanges, "change")}
    </Badge>
  );
}

const PERIOD_NAMES: Record<number, string> = { 7: "Week", 14: "Fortnight", 28: "Month" };

export default function RosterPage() {
  const { user } = useAuth();
  const toast = useToast();
  const editable = can(user, "editRoster");
  const { from, days, setPeriod } = usePeriod(7);

  const roster = useQuery(() => workforceApi.roster(from, days), [from, days]);
  const requests = useQuery(() => workforceApi.requests().then((r) => r.requests), []);

  const [draft, setDraft] = useState<ShiftDraft | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [deciding, setDeciding] = useState<string | null>(null);

  const done = async (message?: string) => {
    if (message) toast(message);
    await roster.reload();
  };

  const move = useAction(async (shiftId: string, employeeId: string | null, date?: string) => {
    const shift = roster.data?.shifts.find((s) => s.id === shiftId);
    if (shift && shift.employee === employeeId && (!date || shift.date === date)) return;
    await workforceApi.updateShift(shiftId, { employee: employeeId, ...(date && { date }) });
    await done(employeeId ? undefined : "Shift moved to open shifts");
  });
  const remove = useAction(async (id: string) => {
    await workforceApi.deleteShift(id);
    await done("Shift removed from the draft roster");
  });
  const publish = useAction(async () => {
    const r = await workforceApi.publish(from, days);
    await done(r.published ? `Roster published — ${plural(r.notified, "employee")} notified` : "Nothing new to publish");
  });
  const autoFill = useAction(async () => {
    const r = await workforceApi.autoSchedule(from, days);
    await done(r.assigned ? `Auto-scheduled ${plural(r.assigned, "open shift")} by availability and skills${r.unfilled ? ` · ${r.unfilled} couldn't be filled` : ""}` : "No open shifts could be filled");
  });
  const decide = useAction(async (r: ShiftRequest, approve: boolean) => {
    setDeciding(r.id);
    try {
      await workforceApi.decideRequest(r.id, approve);
      toast(approve ? "Request approved — the shift has moved" : "Request declined");
      await Promise.all([requests.reload(), roster.reload()]);
    } finally {
      setDeciding(null);
    }
  });

  const openShift = (id: string) => {
    const s = roster.data?.shifts.find((x) => x.id === id);
    if (s) setDraft({ shift: s, date: s.date });
  };

  return (
    <>
      <PageHeader title="Roster builder" description="Build the week, resolve conflicts, then publish to the employee portal." outletPicker />
      <Loadable query={roster}>
        {(r) => {
          const canPublish = editable && r.summary.errors === 0 && r.summary.unpublishedChanges > 0;
          return (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-card px-5 py-4 shadow-card">
                <PeriodNavigator from={from} days={days} onChange={setPeriod} lengths={[7, 14, 28]} />
                <div className="flex flex-wrap items-center gap-2.5">
                  {statusBadge(r)}
                  {editable && (
                    <>
                      <Button size="sm" variant="secondary" leftIcon="bookmark" onClick={() => setTemplatesOpen(true)}>
                        Templates
                      </Button>
                      <Button size="sm" variant="secondary" leftIcon="auto_awesome" loading={autoFill.pending} disabled={!r.summary.openShifts} onClick={() => void autoFill.run()}>
                        Auto-schedule
                      </Button>
                      <Button size="sm" leftIcon="send" loading={publish.pending} disabled={!canPublish} onClick={() => void publish.run()} title={r.summary.errors ? "Resolve conflicts first" : undefined}>
                        {r.summary.status === "published" ? "Published" : "Publish roster"}
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <IssuesPanel issues={r.issues} employees={r.employees} editable={editable} onRemoveShift={(id) => void remove.run(id)} onEditShift={openShift} />

              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
                <RosterGrid
                  roster={r}
                  editable={editable}
                  onMove={(id, emp, date) => void move.run(id, emp, date)}
                  onAdd={(emp, date) => setDraft({ employee: emp.id, date })}
                  onOpenShift={(s) => setDraft({ shift: s, date: s.date })}
                  onOpenEmployee={can(user, "editEmployees") ? setEmployee : undefined}
                />
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] items-start gap-5">
                  <OpenShiftsCard
                    shifts={r.shifts.filter((s) => !s.employee)}
                    editable={editable}
                    onOpen={(s) => setDraft({ shift: s, date: s.date })}
                    onUnassign={(id) => void move.run(id, null)}
                  />
                  {(requests.data?.length ?? 0) > 0 && <RequestsCard requests={requests.data!} editable={editable} busyId={deciding} onDecide={(req, ok) => void decide.run(req, ok)} />}
                  <RosterSummaryCard summary={r.summary} title={`${PERIOD_NAMES[days] ?? "Period"} summary`} />
                </div>
              </div>

              <ShiftDialog draft={draft} employees={r.employees} editable={editable} onClose={() => setDraft(null)} onSaved={(m) => (setDraft(null), void done(m))} />
              <EmployeeSettingsDialog employee={employee} onClose={() => setEmployee(null)} onSaved={(m) => (setEmployee(null), void done(m))} />
              <TemplatesDialog open={templatesOpen} from={from} days={days} onClose={() => setTemplatesOpen(false)} onApplied={(m) => (setTemplatesOpen(false), void done(m))} />
            </div>
          );
        }}
      </Loadable>
    </>
  );
}
