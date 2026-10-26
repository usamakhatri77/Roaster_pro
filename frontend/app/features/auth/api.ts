import { api } from "~/lib/api";
import type { Company, MfaChallenge, RegisterInput, SignInResult, User } from "./types";

type Ok = { ok: true };

/** Every auth endpoint of the API, typed. See backend/docs/api.md. */
export const authApi = {
  me: () => api.get<{ user: User }>("/auth/me"),
  logout: () => api.post<Ok>("/auth/logout"),

  login: (body: { email: string; password: string; remember: boolean }) => api.post<SignInResult>("/auth/login", body),
  verifyMfa: (body: { challengeId: string; code: string }) => api.post<{ user: User }>("/auth/mfa/verify", body),
  resendMfa: (body: { challengeId: string }) => api.post<MfaChallenge>("/auth/mfa/resend", body),

  findCompany: (slug: string) => api.get<{ company: Company }>(`/auth/companies/${encodeURIComponent(slug)}`),
  employeeLogin: (body: { company: string; employeeId: string; pin: string; remember?: boolean }) =>
    api.post<{ user: User }>("/auth/employee/login", body),

  register: (body: RegisterInput) => api.post<{ email: string; resendAfter: number }>("/auth/register", body),
  verifyEmail: (token: string) => api.post<Ok>("/auth/email/verify", { token }),
  resendVerification: (email: string) => api.post<Ok>("/auth/email/resend", { email }),

  forgotPassword: (email: string) => api.post<Ok>("/auth/password/forgot", { email }),
  resetPassword: (body: { token: string; password: string }) => api.post<Ok>("/auth/password/reset", body),
};
