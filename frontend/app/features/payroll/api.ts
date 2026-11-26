import type { EmploymentType } from "~/features/workforce";
import type { LeaveBalances, PayDetails, PayDetailsInput } from "~/features/team/api";
import { API_BASE, api } from "~/lib/api";

export type PayRunStatus = "draft" | "approved" | "completed";

export interface PayLine {
  key: string;
  kind: "earning" | "leave" | "bonus";
  label: string;
  hours: number | null;
  rate: number | null;
  multiplier: number;
  amount: number;
}

interface Money {
  gross: number;
  payg: number;
  hecsHelp: number;
  super: number;
  net: number;
}

/** One employee in a run — their payslip. */
export interface PayItem extends Money {
  id: string;
  employee: { id: string; name: string; employeeId: string; position: string; outlet: string };
  employmentType: EmploymentType;
  rate: number;
  lines: PayLine[];
  ordinaryHours: number;
  penaltyHours: number;
  overtimeHours: number;
  leaveHours: number;
  ote: number;
  accrual: LeaveBalances;
  balances: LeaveBalances | null;
  bank: { accountName: string; bsb: string; last4: string } | null;
  superFund: string | null;
  ytd: Money;
  sentAt: string | null;
}

export interface PayRun {
  id: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  status: PayRunStatus;
  totals: Money & { ordinaryHours: number; penaltyHours: number; overtimeHours: number; leaveHours: number; employees: number };
  items: PayItem[];
  calculatedAt: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  aba: { fileName: string; records: number; total: number; generatedAt: string; preview: string } | null;
  stp: { receipt: string; mode: "simulate" | "lodge"; status: string; submittedAt: string } | null;
  completedAt: string | null;
}

export interface PayPeriod {
  from: string;
  to: string;
  payDate: string;
}

export interface PayrollOverview {
  today: string;
  period: PayPeriod;
  run: PayRun | null;
  hours: {
    employees: number;
    outlets: number;
    entries: number;
    paidHours: number;
    overtimeHours: number;
    penaltyHours: number;
    leaveHours: number;
    unapproved: number;
    unapprovedPeople: string[];
  };
  periods: Array<PayPeriod & { status: PayRunStatus | null; net: number | null; current: boolean }>;
}

export interface Payslip extends PayItem {
  run: { id: string; periodStart: string; periodEnd: string; payDate: string; status: PayRunStatus };
  company: { name: string; abn: string };
}

export interface MyPayslipRow {
  id: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  gross: number;
  net: number;
  hours: number;
}

/** Payroll officer (/api/payroll). */
export const payrollApi = {
  overview: (from?: string) => api.get<PayrollOverview>(`/payroll/overview${from ? `?from=${from}` : ""}`),
  runs: () => api.get<{ runs: Array<Omit<PayRun, "items"> & { employees: number }> }>("/payroll/runs"),
  calculate: (from: string) => api.post<{ run: PayRun }>("/payroll/runs", { from }),
  discard: (id: string) => api.delete<{ ok: true }>(`/payroll/runs/${id}`),
  approve: (id: string) => api.post<{ run: PayRun }>(`/payroll/runs/${id}/approve`),
  generateAba: (id: string) => api.post<{ run: PayRun }>(`/payroll/runs/${id}/aba`),
  abaUrl: (id: string) => `${API_BASE}/payroll/runs/${id}/aba`,
  lodgeStp: (id: string) => api.post<{ run: PayRun }>(`/payroll/runs/${id}/stp`),
  payslip: (id: string) => api.get<{ payslip: Payslip }>(`/payroll/payslips/${id}`),
  payslipPdfUrl: (id: string) => `${API_BASE}/payroll/payslips/${id}/pdf`,
  resend: (id: string) => api.post<{ sentTo: string | null; sentAt: string }>(`/payroll/payslips/${id}/send`),
};

/** Employee portal (/api/me/payslips). */
export const myPayApi = {
  payslips: () => api.get<{ payslips: MyPayslipRow[] }>("/me/payslips"),
  payslip: (id: string) => api.get<{ payslip: Payslip }>(`/me/payslips/${id}`),
  pdfUrl: (id: string) => `${API_BASE}/me/payslips/${id}/pdf`,
  payDetails: () => api.get<{ payDetails: PayDetails }>("/me/pay-details"),
  updatePayDetails: (body: PayDetailsInput) => api.put<{ payDetails: PayDetails }>("/me/pay-details", body),
};

export const PAY_RUN_STATUS: Record<PayRunStatus, { label: string; tone: "warning" | "brand" | "success" }> = {
  draft: { label: "Draft", tone: "warning" },
  approved: { label: "Approved", tone: "brand" },
  completed: { label: "Paid", tone: "success" },
};
