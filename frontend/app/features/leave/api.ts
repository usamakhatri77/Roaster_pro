import type { Tone } from "~/components/ui";
import type { LeaveBalances } from "~/features/team/api";
import { api } from "~/lib/api";

export type LeaveType = "annual" | "personal" | "longService" | "compassionate" | "unpaid";
export type LeaveStatus = "pending" | "approved" | "declined" | "cancelled";

export interface LeaveRequest {
  id: string;
  employee: { id: string; name?: string; employeeId?: string; position?: string };
  type: LeaveType;
  typeLabel: string;
  from: string;
  to: string;
  hours: number;
  note: string;
  status: LeaveStatus;
  managerNote: string;
  decidedAt: string | null;
  createdAt: string;
  /** The balance once this pending request is approved (null for leave without a balance). */
  balanceAfter: number | null;
  /** Manager view only: shifts affected, overlaps, low balance. */
  insight?: { tone: Tone; text: string };
}

export interface LeaveSummary {
  pending: number;
  onLeaveThisWeek: number;
  lowBalances: number;
  liability: { annual: number; longService: number; personal: number; loading: number };
  holidays: Array<{ date: string; name: string; multiplier: number }>;
}

export interface MyLeave {
  balances: LeaveBalances;
  /** Casuals don't accrue annual / personal / long service leave. */
  accrues: boolean;
  types: Array<{ value: LeaveType; label: string; balance: keyof LeaveBalances | null; paid: boolean }>;
  requests: LeaveRequest[];
}

export const LEAVE_STATUS: Record<LeaveStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  declined: { label: "Declined", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const BALANCE_LABELS: Record<keyof LeaveBalances, string> = { annual: "Annual leave", personal: "Personal / carer's", longService: "Long service" };

/** Manager / HR (/api/leave). */
export const leaveApi = {
  list: (status: LeaveStatus | "all" = "pending") => api.get<{ requests: LeaveRequest[] }>(`/leave?status=${status}`),
  summary: () => api.get<LeaveSummary>("/leave/summary"),
  decide: (id: string, approve: boolean, note?: string) => api.post<{ request: LeaveRequest; openedShifts: number }>(`/leave/${id}/decide`, { approve, note }),
};

/** Employee portal (/api/me/leave). */
export const myLeaveApi = {
  get: () => api.get<MyLeave>("/me/leave"),
  request: (body: { type: LeaveType; from: string; to: string; note?: string }) => api.post<{ request: LeaveRequest }>("/me/leave", body),
  cancel: (id: string) => api.delete<{ ok: true }>(`/me/leave/${id}`),
};
