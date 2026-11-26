import { api } from "~/lib/api";

export interface BankAccount {
  index: number;
  accountName: string;
  bsb: string;
  last4: string;
  splitType: "percentage" | "fixed" | "remainder";
  splitValue: number;
  isPrimary: boolean;
}

export interface BankChangeRequestInput {
  type: "add" | "update" | "remove";
  proposed?: {
    accountName: string;
    bsb: string;
    accountNumber: string;
    splitType?: string;
    splitValue?: number;
  };
  existingAccountIndex?: number;
}

export interface BankChangeRequestResponse {
  id: string;
  employee: { id: string; name: string };
  requestedBy: { id: string; name: string };
  type: "add" | "update" | "remove";
  proposed: { accountName: string; bsb: string; last4: string; splitType: string; splitValue: number } | null;
  existingAccountIndex: number | null;
  status: "pending" | "approved" | "rejected";
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string;
  createdAt: string;
}

export interface BankAuditEntry {
  id: string;
  action: string;
  performedBy: string;
  details: { bsb?: string; last4?: string; accountName?: string; splitType?: string; splitValue?: number };
  createdAt: string;
}

export const bankAccountApi = {
  list: (employeeId: string) => api.get<{ accounts: BankAccount[] }>(`/bank-accounts/${employeeId}`),
  requestChange: (employeeId: string, body: BankChangeRequestInput) => api.post<{ request: BankChangeRequestResponse }>(`/bank-accounts/${employeeId}/request`, body),
  pendingRequests: () => api.get<{ requests: BankChangeRequestResponse[] }>("/bank-accounts/requests/pending"),
  reviewRequest: (id: string, body: { approved: boolean; note?: string }) => api.post<{ request: BankChangeRequestResponse }>(`/bank-accounts/requests/${id}/review`, body),
  audit: (employeeId: string) => api.get<{ entries: BankAuditEntry[] }>(`/bank-accounts/${employeeId}/audit`),
};
