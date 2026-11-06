import type { Role, User } from "~/features/auth";
import { api } from "~/lib/api";

/** Australian time zones the API accepts (mirrors AU_TIME_ZONES in company.routes.js). */
export const AU_TIME_ZONES = [
  { value: "Australia/Sydney", label: "NSW / ACT (Sydney)" },
  { value: "Australia/Melbourne", label: "VIC (Melbourne)" },
  { value: "Australia/Brisbane", label: "QLD (Brisbane)" },
  { value: "Australia/Adelaide", label: "SA (Adelaide)" },
  { value: "Australia/Darwin", label: "NT (Darwin)" },
  { value: "Australia/Perth", label: "WA (Perth)" },
  { value: "Australia/Hobart", label: "TAS (Hobart)" },
] as const;

export const AU_STATES = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"] as const;

export interface CompanySettings {
  id: string;
  name: string;
  slug: string;
  meta: string;
  timeZone: string;
  abn: string;
  weeklyWageBudget: number;
  payroll: {
    /** First day (a Monday) of any pay period. */
    periodStart: string;
    bank: { accountName: string; bsb: string; accountNumber: string; bankCode: string; apcaId: string };
  };
}

export interface StaffMember {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Exclude<Role, "employee">;
  isActive: boolean;
  status: "active" | "invited" | "inactive";
  lastLoginAt: string | null;
}

export interface SetupInput {
  name: string;
  slug: string;
  timeZone: string;
  abn?: string;
  outlet: { name: string; address?: string; state?: string };
}

export type SettingsInput = Partial<Pick<CompanySettings, "name" | "meta" | "timeZone" | "abn" | "weeklyWageBudget">> & {
  payroll?: { periodStart?: string; bank?: Partial<CompanySettings["payroll"]["bank"]> };
};

/** Workplace setup, settings and staff accounts (/api/companies). */
export const companyApi = {
  slugAvailable: (slug: string) => api.get<{ available: boolean }>(`/companies/slug-available?slug=${encodeURIComponent(slug)}`),
  setup: (body: SetupInput) => api.post<{ user: User; company: CompanySettings }>("/companies", body),
  settings: () => api.get<{ company: CompanySettings }>("/companies/current"),
  updateSettings: (body: SettingsInput) => api.patch<{ company: CompanySettings }>("/companies/current", body),
  staff: () => api.get<{ staff: StaffMember[] }>("/companies/staff"),
  inviteStaff: (body: { firstName: string; lastName: string; email: string; role: StaffMember["role"] }) => api.post<{ staff: StaffMember }>("/companies/staff", body),
  updateStaff: (id: string, body: { role?: StaffMember["role"]; isActive?: boolean }) => api.patch<{ staff: StaffMember }>(`/companies/staff/${id}`, body),
};

/** "Harbour & Co." → "harbour-co" — a starting suggestion for the employee login identifier. */
export const slugify = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
