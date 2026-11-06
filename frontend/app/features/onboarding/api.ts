import type { EmployeeLogin, PersonalInput } from "~/features/team/api";
import { api } from "~/lib/api";

export interface OnboardingTask {
  key: string;
  title: string;
  owner: string;
  group: string;
  due: string;
  /** Set when the task ticks itself from data (bank details, TFN, roster…). */
  auto: string | null;
  done: boolean;
  doneAt: string | null;
}

export interface Onboarding {
  id: string;
  employee: { id: string; name: string; employeeId: string; position: string; outlet: string };
  startDate: string;
  createdAt: string;
  status: "active" | "complete";
  completedAt: string | null;
  progress: { done: number; total: number; pct: number };
  tasks: OnboardingTask[];
  compliance: Array<{ key: string; label: string; ok: boolean; detail: string }>;
  probationReview: string;
  firstShift: { date: string; start: string; end: string } | null;
}

/** New-hire checklists (/api/onboarding). */
export const onboardingApi = {
  list: () => api.get<{ onboardings: Onboarding[] }>("/onboarding"),
  get: (id: string) => api.get<{ onboarding: Onboarding }>(`/onboarding/${id}`),
  create: (body: Partial<PersonalInput>) => api.post<{ onboarding: Onboarding; login: EmployeeLogin }>("/onboarding", body),
  start: (employee: string) => api.post<{ onboarding: Onboarding }>("/onboarding/start", { employee }),
  setTask: (id: string, key: string, done: boolean) => api.patch<{ onboarding: Onboarding }>(`/onboarding/${id}/tasks/${key}`, { done }),
  remove: (id: string) => api.delete<{ ok: true }>(`/onboarding/${id}`),
};

/** Badge tone per task group, as in the design. */
export const GROUP_TONE: Record<string, "danger" | "brand" | "neutral"> = { Compliance: "danger", Payroll: "brand" };
