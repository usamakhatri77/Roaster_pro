import type { Employee, EmploymentType } from "~/features/workforce";
import { api } from "~/lib/api";

export interface PayDetails {
  bankAccount: { accountName: string; bsb: string; last4: string } | null;
  superFund: { name: string; usi: string; memberNumber: string } | null;
  /** Last three digits of the TFN on file, or null when there's none. */
  tfnLast3: string | null;
  taxFreeThreshold: boolean;
  hasHecsHelp: boolean;
}

export interface LeaveBalances {
  annual: number;
  personal: number;
  longService: number;
}

/** An employee's HR profile. `payDetails` is null unless the viewer may see pay details. */
export interface TeamMember extends Employee {
  isActive: boolean;
  email: string;
  phone: string;
  address: string;
  dateOfBirth: string | null;
  startDate: string | null;
  lastLoginAt: string | null;
  emergencyContact: { name: string; phone: string; relationship: string };
  workRights: { status: "pending" | "verified"; note: string; verifiedAt: string | null };
  leaveBalances: LeaveBalances;
  payDetails: PayDetails | null;
}

/** Shown once after adding someone or resetting their PIN. */
export interface EmployeeLogin {
  company: string;
  employeeId: string;
  pin: string;
}

export interface PersonalInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  dateOfBirth: string;
  startDate: string;
  outlet: string;
  position: string;
  employmentType: EmploymentType;
  baseRate: number;
  emergencyContact: { name: string; phone: string; relationship: string };
  workRights: { status: "pending" | "verified"; note?: string };
}

export interface PayDetailsInput {
  bankAccount?: { accountName: string; bsb: string; accountNumber: string };
  superFund?: { name: string; usi?: string; memberNumber?: string };
  tfn?: string;
  taxFreeThreshold?: boolean;
  hasHecsHelp?: boolean;
}

/** Team directory and HR profiles (/api/employees). */
export const teamApi = {
  list: (inactive = false) => api.get<{ employees: TeamMember[] }>(`/employees/team${inactive ? "?inactive=true" : ""}`),
  profile: (id: string) => api.get<{ employee: TeamMember }>(`/employees/${id}/profile`),
  create: (body: Partial<PersonalInput>) => api.post<{ employee: TeamMember; login: EmployeeLogin }>("/employees", body),
  updateDetails: (id: string, body: Partial<PersonalInput>) => api.patch<{ employee: TeamMember }>(`/employees/${id}/details`, body),
  updatePayDetails: (id: string, body: PayDetailsInput) => api.put<{ employee: TeamMember }>(`/employees/${id}/pay-details`, body),
  resetPin: (id: string) => api.post<{ login: EmployeeLogin }>(`/employees/${id}/reset-pin`),
  setActive: (id: string, isActive: boolean) => api.post<{ employee: TeamMember }>(`/employees/${id}/active`, { isActive }),
};

/** "062-000 •••• 4417". */
export const maskedAccount = (b: PayDetails["bankAccount"]) => (b ? `${b.bsb} •••• ${b.last4}` : "Not provided");
