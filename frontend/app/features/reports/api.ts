import { API_BASE, api } from "~/lib/api";

export interface WorkforceCostReport {
  from: string;
  to: string;
  labels: string[];
  weeks: Array<{ monday: string; label: string; wageCost: number; overtimeHours: number; paidHours: number; rosteredHours: number; payg: number; super: number }>;
  series: { wageCost: number[]; overtime: number[]; superTax: number[] };
  byOutlet: Array<{ outlet: { id: string; name: string; code: string }; ordinary: number; penalty: number; total: number }>;
  periodOverPeriod: Array<{ key: string; label: string; value: number; people?: number; change: number | null; goodWhen: "up" | "down" | null; format: "money" | "hours" | "percent" }>;
}

/** Workforce cost reports (/api/reports). */
export const reportsApi = {
  workforceCost: () => api.get<WorkforceCostReport>("/reports/workforce-cost"),
  csvUrl: `${API_BASE}/reports/workforce-cost.csv`,
  pdfUrl: `${API_BASE}/reports/workforce-cost.pdf`,
  xlsxUrl: `${API_BASE}/reports/workforce-cost.xlsx`,
  salaryRegisterUrl: `${API_BASE}/reports/salary-register.xlsx`,
  taxSummaryUrl: `${API_BASE}/reports/tax-summary.xlsx`,
  superLiabilityUrl: `${API_BASE}/reports/super-liability.xlsx`,
  leaveLiabilityUrl: `${API_BASE}/reports/leave-liability.xlsx`,
};
