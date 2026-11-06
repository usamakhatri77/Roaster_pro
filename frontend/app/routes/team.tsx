import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Alert, Button, Checkbox, SearchField, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { useAuth } from "~/features/auth";
import { appraisalApi, cycleFor } from "~/features/appraisals/api";
import { onboardingApi } from "~/features/onboarding/api";
import { EmployeeSettingsDialog } from "~/features/roster";
import { EmployeeCard, EmployeeFormDialog, LoginDetailsDialog, PayDetailsDialog, ProfilePanel, teamApi, type EmployeeLogin, type TeamMember } from "~/features/team";
import { Loadable, PageHeader, RequirePermission, can, useWorkforce } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";

export const meta = () => [{ title: pageTitle("Team") }];

type DialogKind = "add" | "edit" | "pay" | "rostering" | null;

export default function TeamRoute() {
  return (
    <RequirePermission permission="viewTeam">
      <TeamPage />
    </RequirePermission>
  );
}

/** Team directory with search, an employee profile and HR actions. */
function TeamPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { today, outletName } = useWorkforce();
  const [query, setQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [login, setLogin] = useState<{ login: EmployeeLogin; name: string } | null>(null);
  const team = useQuery(() => teamApi.list(showInactive).then((r) => r.employees), [showInactive]);

  const manage = can(user, "manageTeam");
  const payDetails = can(user, "managePayDetails");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (team.data ?? []).filter((e) => !q || `${e.name} ${e.position} ${e.employeeId} ${outletName(e.outlet)}`.toLowerCase().includes(q));
  }, [team.data, query, outletName]);
  const selected = filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? null;

  const replace = async (message: string) => {
    toast(message);
    await team.reload();
  };

  const resetPin = useAction(async (e: TeamMember) => {
    const r = await teamApi.resetPin(e.id);
    setLogin({ login: r.login, name: e.firstName });
  });
  const toggleActive = useAction(async (e: TeamMember) => {
    await teamApi.setActive(e.id, !e.isActive);
    await replace(e.isActive ? `${e.firstName} deactivated — they can no longer log in` : `${e.firstName} reactivated`);
  });
  const startOnboarding = useAction(async (e: TeamMember) => {
    await onboardingApi.start(e.id);
    navigate("/onboarding");
  });
  const startReview = useAction(async (e: TeamMember) => {
    const { appraisal } = await appraisalApi.create(e.id, cycleFor(today));
    navigate(`/appraisals?id=${appraisal.id}`);
  });

  return (
    <>
      <PageHeader title="Team" description="Everyone on the payroll — personal details, pay details and portal logins." />
      <Loadable query={team}>
        {(all) => (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <SearchField className="flex-1" label="Search the team" placeholder="Search by name, role or employee number" value={query} onValueChange={setQuery} trailing={`${filtered.length} of ${all.length}`} />
                {manage && (
                  <Button size="md" leftIcon="person_add" onClick={() => setDialog("add")}>
                    Add employee
                  </Button>
                )}
              </div>
              <Checkbox label="Show inactive employees" checked={showInactive} onCheckedChange={setShowInactive} />
              {filtered.length ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-4">
                  {filtered.map((e) => (
                    <EmployeeCard key={e.id} employee={e} selected={selected?.id === e.id} onSelect={() => setSelectedId(e.id)} />
                  ))}
                </div>
              ) : (
                <Alert tone="neutral">{all.length ? "Nobody matches that search." : "No employees yet. Add your first one to start rostering."}</Alert>
              )}
            </div>

            {selected && (
              <ProfilePanel
                employee={selected}
                actions={
                  <>
                    {manage && (
                      <Button size="sm" leftIcon="edit" onClick={() => setDialog("edit")}>
                        Edit details
                      </Button>
                    )}
                    {payDetails && selected.isActive && (
                      <Button size="sm" variant="secondary" leftIcon="account_balance" onClick={() => setDialog("pay")}>
                        Pay details
                      </Button>
                    )}
                    {can(user, "editEmployees") && selected.isActive && (
                      <Button size="sm" variant="secondary" leftIcon="tune" onClick={() => setDialog("rostering")}>
                        Rostering
                      </Button>
                    )}
                    {manage && selected.isActive && (
                      <Button size="sm" variant="secondary" leftIcon="pin" loading={resetPin.pending} onClick={() => void resetPin.run(selected)}>
                        Reset PIN
                      </Button>
                    )}
                    {manage && selected.isActive && (
                      <Button size="sm" variant="subtle" leftIcon="how_to_reg" loading={startOnboarding.pending} onClick={() => void startOnboarding.run(selected)}>
                        Onboarding
                      </Button>
                    )}
                    {can(user, "manageAppraisals") && selected.isActive && (
                      <Button size="sm" variant="subtle" leftIcon="workspace_premium" loading={startReview.pending} onClick={() => void startReview.run(selected)}>
                        Start review
                      </Button>
                    )}
                    {manage && (
                      <Button size="sm" variant="text" tone={selected.isActive ? "danger" : "brand"} loading={toggleActive.pending} onClick={() => void toggleActive.run(selected)}>
                        {selected.isActive ? "Deactivate" : "Reactivate"}
                      </Button>
                    )}
                  </>
                }
              />
            )}

            <EmployeeFormDialog
              open={dialog === "add"}
              title="Add employee"
              description="They get a portal login straight away. Start an onboarding checklist from their profile."
              submitLabel="Add employee"
              onClose={() => setDialog(null)}
              onSubmit={async (input) => {
                const r = await teamApi.create(input);
                setDialog(null);
                setSelectedId(r.employee.id);
                setLogin({ login: r.login, name: r.employee.firstName });
                await team.reload();
              }}
            />
            <EmployeeFormDialog
              open={dialog === "edit"}
              employee={selected}
              title={selected ? `Edit ${selected.name}` : ""}
              submitLabel="Save"
              onClose={() => setDialog(null)}
              onSubmit={async (input) => {
                if (!selected) return;
                await teamApi.updateDetails(selected.id, input);
                setDialog(null);
                await replace(`Saved ${input.firstName}'s details`);
              }}
            />
            {selected && (
              <PayDetailsDialog
                open={dialog === "pay"}
                name={selected.name}
                current={selected.payDetails}
                onClose={() => setDialog(null)}
                onSubmit={async (input) => {
                  await teamApi.updatePayDetails(selected.id, input);
                  setDialog(null);
                  await replace(`Saved ${selected.firstName}'s pay details`);
                }}
              />
            )}
            <EmployeeSettingsDialog employee={dialog === "rostering" ? selected : null} onClose={() => setDialog(null)} onSaved={(m) => (setDialog(null), void replace(m))} />
            <LoginDetailsDialog login={login?.login ?? null} name={login?.name ?? ""} onClose={() => setLogin(null)} />
          </div>
        )}
      </Loadable>
    </>
  );
}
