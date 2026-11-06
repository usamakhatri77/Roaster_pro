import type { Tone } from "~/components/ui";
import { api } from "~/lib/api";

export type AppraisalStatus = "self_assessment" | "review" | "signed" | "acknowledged";

export interface Kpi {
  key: string;
  label: string;
  weight: number;
  self: number | null;
  score: number | null;
}

export interface Appraisal {
  id: string;
  employee: { id: string; name: string; employeeId: string; position: string };
  reviewer: { id: string; name: string };
  cycle: string;
  status: AppraisalStatus;
  kpis: Kpi[];
  selfScore: number | null;
  overall: number | null;
  band: { label: string; tone: Tone; bonusMultiplier: number } | null;
  bonusMultiplier: number;
  bonusPaid: boolean;
  employeeComment: string;
  reviewerComment: string;
  selfSubmittedAt: string | null;
  signedAt: string | null;
  acknowledgedAt: string | null;
  pip: { active: boolean; startedAt: string | null; weeks: number; notes: string };
  createdAt: string;
  /** Detail view only: earlier signed reviews, oldest first. */
  history?: Array<{ cycle: string; overall: number }>;
}

export const APPRAISAL_STATUS: Record<AppraisalStatus, { label: string; tone: Tone }> = {
  self_assessment: { label: "Self-assessment", tone: "warning" },
  review: { label: "Manager review", tone: "brand" },
  signed: { label: "Signed", tone: "success" },
  acknowledged: { label: "Acknowledged", tone: "success" },
};

export type Scores = Record<string, number>;

/** Rating bands from the API's HR policy (highest first). */
export interface AppraisalPolicy {
  kpis: Array<{ key: string; label: string; weight: number }>;
  bands: Array<{ min: number; label: string; tone: Tone; bonusMultiplier: number }>;
  pipWeeks: number;
}

/** HR (/api/appraisals). */
export const appraisalApi = {
  policy: () => api.get<AppraisalPolicy>("/appraisals/policy"),
  list: () => api.get<{ appraisals: Appraisal[] }>("/appraisals"),
  get: (id: string) => api.get<{ appraisal: Appraisal }>(`/appraisals/${id}`),
  create: (employee: string, cycle: string) => api.post<{ appraisal: Appraisal }>("/appraisals", { employee, cycle }),
  score: (id: string, body: { scores?: Scores; reviewerComment?: string }) => api.patch<{ appraisal: Appraisal }>(`/appraisals/${id}/scores`, body),
  sign: (id: string) => api.post<{ appraisal: Appraisal }>(`/appraisals/${id}/sign`),
  setPip: (id: string, body: { active: boolean; notes?: string; weeks?: number }) => api.put<{ appraisal: Appraisal }>(`/appraisals/${id}/pip`, body),
  remove: (id: string) => api.delete<{ ok: true }>(`/appraisals/${id}`),
};

/** Employee portal (/api/me/appraisals). */
export const myAppraisalApi = {
  list: () => api.get<{ appraisals: Appraisal[] }>("/me/appraisals"),
  selfAssess: (id: string, scores: Scores, comment: string) => api.post<{ appraisal: Appraisal }>(`/me/appraisals/${id}/self`, { scores, comment }),
  acknowledge: (id: string) => api.post<{ appraisal: Appraisal }>(`/me/appraisals/${id}/acknowledge`),
};

/** "H2 FY26" for the half-year a date falls in (Australian financial year: July–June). */
export function cycleFor(date: string) {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const fy = (m >= 7 ? y + 1 : y) % 100;
  return `${m >= 7 ? "H1" : "H2"} FY${String(fy).padStart(2, "0")}`;
}
