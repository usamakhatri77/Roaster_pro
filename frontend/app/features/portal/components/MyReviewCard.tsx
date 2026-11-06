import { useState } from "react";
import { Alert, Badge, Button, Slider, TextField, useToast } from "~/components/ui";
import { APPRAISAL_STATUS, myAppraisalApi, type Appraisal, type Scores } from "~/features/appraisals/api";
import { useAction } from "~/hooks/useAction";
import { PortalCard } from "./PortalLayout";

/**
 * The employee's side of a review: rate yourself while it's open, read and acknowledge it once
 * the reviewer has signed. Reviewer scores stay hidden until then.
 */
export function MyReviewCard({ appraisal: a, onChange }: { appraisal: Appraisal; onChange: () => Promise<void> }) {
  const toast = useToast();
  const [scores, setScores] = useState<Scores>({});
  const [comment, setComment] = useState("");
  const status = APPRAISAL_STATUS[a.status];
  const complete = a.kpis.every((k) => scores[k.key] != null);

  const submit = useAction(async () => {
    await myAppraisalApi.selfAssess(a.id, scores, comment.trim());
    toast("Self-assessment sent to your reviewer");
    await onChange();
  });
  const acknowledge = useAction(async () => {
    await myAppraisalApi.acknowledge(a.id);
    toast("Review acknowledged");
    await onChange();
  });

  return (
    <PortalCard title={`Your ${a.cycle} review`} action={<Badge tone={status.tone}>{status.label}</Badge>}>
      {a.status === "self_assessment" && (
        <div className="flex flex-col gap-4">
          <p className="type-caption text-muted">Rate yourself from 1 to 5 on each goal. {a.reviewer.name} reviews it next.</p>
          {a.kpis.map((k) => (
            <Slider key={k.key} label={k.label} hint={`Weighting ${Math.round(k.weight * 100)}%`} value={scores[k.key] ?? null} onValueChange={(v) => setScores((s) => ({ ...s, [k.key]: v }))} />
          ))}
          <TextField label="Comments (optional)" placeholder="Wins, challenges, what you'd like to learn" value={comment} onValueChange={setComment} />
          <Button size="md" fullWidth disabled={!complete} loading={submit.pending} onClick={() => void submit.run()}>
            {complete ? "Submit self-assessment" : "Rate every goal to submit"}
          </Button>
        </div>
      )}
      {a.status === "review" && <p className="type-body text-muted">Thanks — {a.reviewer.name} is reviewing it now. You'll be notified when it's ready.</p>}
      {(a.status === "signed" || a.status === "acknowledged") && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between rounded-md bg-sunken px-4 py-3">
            <div>
              <div className="type-caption text-muted">Overall</div>
              <div className="type-metric text-heading">{a.overall?.toFixed(2)} / 5</div>
            </div>
            {a.band && <Badge tone={a.band.tone}>{a.band.label}</Badge>}
          </div>
          <dl className="flex flex-col">
            {a.kpis.map((k) => (
              <div key={k.key} className="flex justify-between gap-3 border-b border-line py-2 last:border-b-0">
                <dt className="type-caption text-muted">{k.label}</dt>
                <dd className="type-label font-bold text-heading">
                  {k.score}/5 <span className="font-normal text-muted">(you: {k.self ?? "—"})</span>
                </dd>
              </div>
            ))}
          </dl>
          {a.reviewerComment && <Alert tone="neutral" icon="format_quote" title={a.reviewer.name}>{a.reviewerComment}</Alert>}
          {a.bonusMultiplier > 1 && <Alert tone="success" icon="payments">A {Math.round((a.bonusMultiplier - 1) * 100)}% performance bonus is paid in your next pay run.</Alert>}
          {a.status === "signed" ? (
            <Button size="md" fullWidth leftIcon="draw" loading={acknowledge.pending} onClick={() => void acknowledge.run()}>
              Acknowledge and sign
            </Button>
          ) : (
            <p className="type-caption text-muted">You signed this review.</p>
          )}
        </div>
      )}
    </PortalCard>
  );
}
