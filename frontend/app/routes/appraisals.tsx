import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Alert, Badge, BarChart, Button, Dialog, SelectField, Slider, TextField, WidgetCard, useToast } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { APPRAISAL_STATUS, appraisalApi, cycleFor, type Appraisal, type AppraisalPolicy, type Scores } from "~/features/appraisals/api";
import { longDate } from "~/features/payroll";
import { teamApi } from "~/features/team";
import { Loadable, PageHeader, RequirePermission, useWorkforce } from "~/features/workforce";
import { useAction } from "~/hooks/useAction";
import { useQuery } from "~/hooks/useQuery";
import { cn } from "~/lib/cn";

export const meta = () => [{ title: pageTitle("Appraisals") }];

const weighted = (a: Appraisal, scores: Scores) => {
  if (a.kpis.some((k) => scores[k.key] == null)) return null;
  return Math.round(a.kpis.reduce((s, k) => s + scores[k.key] * k.weight, 0) * 100) / 100;
};

export default function AppraisalsRoute() {
  return (
    <RequirePermission permission="manageAppraisals">
      <AppraisalsPage />
    </RequirePermission>
  );
}

/** Half-yearly reviews: weighted KPI scores, sign-off, improvement plans and score history. */
function AppraisalsPage() {
  const [params, setParams] = useSearchParams();
  const list = useQuery(() => appraisalApi.list().then((r) => r.appraisals), []);
  const policy = useQuery(() => appraisalApi.policy(), []);
  const [creating, setCreating] = useState(false);
  const selectedId = params.get("id") ?? list.data?.find((a) => a.status === "review" || a.status === "self_assessment")?.id ?? list.data?.[0]?.id ?? null;
  const detail = useQuery(() => (selectedId ? appraisalApi.get(selectedId).then((r) => r.appraisal) : Promise.resolve(null)), [selectedId]);
  const select = (id: string) => setParams({ id }, { replace: true });

  return (
    <>
      <PageHeader title="Appraisals" description="Score each goal, sign the review and the bonus band is applied to the employee's next pay run." />
      <Loadable query={list}>
        {(all) => (
          <>
            <div className="flex flex-wrap items-center gap-2.5 rounded-card bg-card px-5 py-4 shadow-card">
              {all.slice(0, 12).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => select(a.id)}
                  aria-pressed={a.id === selectedId}
                  className={cn("rounded-pill px-4 py-2 type-label font-bold transition-colors", a.id === selectedId ? "bg-brand-500 text-white" : "bg-sunken text-body hover:bg-brand-50")}
                >
                  {a.employee.name} · {a.cycle}
                </button>
              ))}
              {!all.length && <span className="type-caption text-muted">No reviews yet.</span>}
              <div className="flex-1" />
              <Button size="sm" leftIcon="add" onClick={() => setCreating(true)}>
                Start a review
              </Button>
            </div>
            <Loadable query={detail}>
              {(a) =>
                a ? (
                  <AppraisalDetail
                    key={a.id}
                    appraisal={a}
                    bands={policy.data?.bands ?? []}
                    onChange={async () => {
                      await Promise.all([detail.reload(), list.reload()]);
                    }}
                  />
                ) : null
              }
            </Loadable>
          </>
        )}
      </Loadable>
      <StartReviewDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={async (id) => {
          setCreating(false);
          await list.reload();
          select(id);
        }}
      />
    </>
  );
}

function AppraisalDetail({ appraisal: a, bands, onChange }: { appraisal: Appraisal; bands: AppraisalPolicy["bands"]; onChange: () => Promise<void> }) {
  const toast = useToast();
  const signed = a.status === "signed" || a.status === "acknowledged";
  const initial = useMemo(() => Object.fromEntries(a.kpis.filter((k) => k.score != null).map((k) => [k.key, k.score as number])), [a]);
  const [scores, setScores] = useState<Scores>(initial);
  const [comment, setComment] = useState(a.reviewerComment);
  const [pipNotes, setPipNotes] = useState(a.pip.notes);
  useEffect(() => setScores(initial), [initial]);

  const overall = signed ? a.overall : weighted(a, scores);
  const band = signed ? a.band : overall != null ? (bands.find((b) => overall >= b.min) ?? null) : null;
  const dirty = JSON.stringify(scores) !== JSON.stringify(initial) || comment !== a.reviewerComment;

  const save = useAction(async () => {
    await appraisalApi.score(a.id, { scores, reviewerComment: comment });
    toast("Scores saved");
    await onChange();
  });
  const sign = useAction(async () => {
    if (dirty) await appraisalApi.score(a.id, { scores, reviewerComment: comment });
    const { appraisal } = await appraisalApi.sign(a.id);
    toast(`Review signed · ${appraisal.band?.label}${appraisal.bonusMultiplier > 1 ? ` · ${appraisal.bonusMultiplier}× bonus on the next pay run` : ""}`);
    await onChange();
  });
  const pip = useAction(async (active: boolean) => {
    await appraisalApi.setPip(a.id, { active, notes: pipNotes });
    toast(active ? "Improvement plan started" : "Improvement plan removed");
    await onChange();
  });

  const history = [...(a.history ?? []), ...(overall != null ? [{ cycle: a.cycle, overall }] : [])];
  const cycleSteps = [
    { label: "Self-assessment", meta: a.selfSubmittedAt ? `Completed ${longDate(a.selfSubmittedAt.slice(0, 10))}` : "Waiting for the employee (in their portal)", done: Boolean(a.selfSubmittedAt) },
    { label: "Manager review", meta: signed ? `Signed ${longDate(a.signedAt!.slice(0, 10))}` : "In progress", done: signed, current: !signed },
    { label: "Employee acknowledgement", meta: a.acknowledgedAt ? `Signed ${longDate(a.acknowledgedAt.slice(0, 10))}` : signed ? "Waiting for the employee" : "After sign-off", done: Boolean(a.acknowledgedAt), current: a.status === "signed" },
    { label: "Bonus calculation", meta: a.bonusPaid ? "Paid in a pay run" : signed ? (a.bonusMultiplier > 1 ? `${a.bonusMultiplier}× — applied to the next pay run` : "No bonus at this band") : "Pending sign-off", done: a.bonusPaid || (signed && a.bonusMultiplier <= 1) },
  ];

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <WidgetCard
        title={`${a.employee.name} — ${a.cycle} review`}
        subtitle={`Reviewer ${a.reviewer.name}${a.selfSubmittedAt ? " · self-assessment complete" : " · self-assessment pending"}`}
        action={<Badge tone={APPRAISAL_STATUS[a.status].tone}>{APPRAISAL_STATUS[a.status].label}</Badge>}
      >
        <div className="flex flex-col gap-[18px]">
          {a.kpis.map((k) => (
            <Slider
              key={k.key}
              label={k.label}
              hint={`Weighting ${Math.round(k.weight * 100)}% · self-rated ${k.self != null ? `${k.self}/5` : "—"}`}
              value={scores[k.key] ?? null}
              disabled={signed}
              onValueChange={(v) => setScores((s) => ({ ...s, [k.key]: v }))}
            />
          ))}
          {a.employeeComment && <Alert tone="neutral" icon="format_quote" title={`${a.employee.name.split(" ")[0]}'s comments`}>{a.employeeComment}</Alert>}
          <TextField label="Reviewer comments" value={comment} disabled={signed} onValueChange={setComment} placeholder="Strengths, goals for next cycle…" />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-sunken px-[18px] py-4">
            <div>
              <div className="type-caption text-muted">Weighted overall score</div>
              <div className="font-display text-[34px] leading-tight font-bold tracking-tight text-heading">{overall != null ? `${overall.toFixed(2)} / 5` : "—"}</div>
            </div>
            {band && (
              <Badge tone={band.tone} icon={overall != null && overall >= 3.5 ? "check_circle" : "trending_down"}>
                {band.label}
              </Badge>
            )}
          </div>
          {!signed && (
            <div className="flex flex-wrap items-center gap-2.5">
              <Button leftIcon="draw" loading={sign.pending} disabled={overall == null} onClick={() => void sign.run()}>
                Sign and submit
              </Button>
              <Button variant="secondary" loading={save.pending} disabled={!dirty} onClick={() => void save.run()}>
                Save scores
              </Button>
              {overall == null && <span className="type-caption text-muted">Score every goal to sign.</span>}
            </div>
          )}
          {signed && (
            <Alert tone="success" icon="verified">
              Signed {a.signedAt ? longDate(a.signedAt.slice(0, 10)) : ""} by {a.reviewer.name}
              {a.acknowledgedAt ? ` and acknowledged by ${a.employee.name}` : ""}. Bonus multiplier {a.bonusMultiplier.toFixed(2)}×{a.bonusMultiplier > 1 ? (a.bonusPaid ? " — paid." : " — applied to the next pay run.") : "."}
            </Alert>
          )}
          <div className="flex flex-col gap-3 rounded-md border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="type-label font-bold text-heading">Performance improvement plan</div>
              <Button size="sm" variant="secondary" tone="danger" leftIcon="flag" loading={pip.pending} onClick={() => void pip.run(!a.pip.active)}>
                {a.pip.active ? "Remove improvement plan" : "Start improvement plan"}
              </Button>
            </div>
            {a.pip.active ? (
              <Alert tone="danger" icon="flag">
                {a.pip.weeks}-week plan{a.pip.startedAt ? ` from ${longDate(a.pip.startedAt.slice(0, 10))}` : ""} with fortnightly check-ins, owner {a.reviewer.name}.
              </Alert>
            ) : (
              <TextField label="Plan notes (optional)" value={pipNotes} onValueChange={setPipNotes} placeholder="Goals and support for the plan" />
            )}
          </div>
        </div>
      </WidgetCard>

      <div className="flex flex-col gap-5">
        <WidgetCard title="Score history" subtitle={history.length > 1 ? `Last ${history.length} cycles` : "First review"}>
          {history.length ? (
            <BarChart label="Overall score per review" data={history.map((h) => h.overall)} labels={history.map((h) => h.cycle.replace(" FY", " "))} highlight={history.length - 1} height={160} format={(v) => v.toFixed(2)} />
          ) : (
            <p className="type-caption text-muted">Scores appear once goals are rated.</p>
          )}
        </WidgetCard>
        <WidgetCard title="Review cycle">
          <ol className="flex flex-col gap-3.5">
            {cycleSteps.map((c) => (
              <li key={c.label} className="flex items-center gap-3">
                <span className={cn("size-2.5 shrink-0 rounded-full", c.done ? "bg-green-500" : c.current ? "bg-brand-500" : "bg-gray-300")} />
                <div className="min-w-0 flex-1">
                  <div className="type-label font-bold text-heading">{c.label}</div>
                  <div className="type-caption text-muted">{c.meta}</div>
                </div>
              </li>
            ))}
          </ol>
        </WidgetCard>
      </div>
    </div>
  );
}

function StartReviewDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => Promise<void> }) {
  const { today } = useWorkforce();
  const team = useQuery(() => (open ? teamApi.list().then((r) => r.employees) : Promise.resolve([])), [open]);
  const [employee, setEmployee] = useState("");
  const [cycle, setCycle] = useState(cycleFor(today));
  const create = useAction(async () => {
    const { appraisal } = await appraisalApi.create(employee || team.data![0].id, cycle.trim());
    await onCreated(appraisal.id);
  });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title="Start a review"
      description="The employee is asked to rate themselves in their portal first."
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button size="md" loading={create.pending} disabled={!team.data?.length || !cycle.trim()} onClick={() => void create.run()}>
            Start review
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <SelectField label="Employee" value={employee || team.data?.[0]?.id || ""} onValueChange={setEmployee} options={(team.data ?? []).map((e) => ({ value: e.id, label: `${e.name} · ${e.position}` }))} />
        <TextField label="Cycle" value={cycle} onValueChange={setCycle} helpText="e.g. H2 FY26 or Probation" />
      </div>
    </Dialog>
  );
}
