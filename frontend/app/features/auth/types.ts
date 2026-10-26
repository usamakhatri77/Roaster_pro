export type Role = "admin" | "hr" | "payroll" | "manager" | "employee";

export interface Company {
  id: string;
  name: string;
  slug: string;
  meta: string;
  /** IANA zone the workplace runs on, e.g. "Australia/Sydney". */
  timeZone?: string;
}

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email?: string;
  role: Role;
  company?: Company | null;
  employeeId?: string;
  emailVerifiedAt?: string;
  lastLoginAt?: string;
}

/** Returned by staff sign-in when a second factor is needed. */
export interface MfaChallenge {
  mfaRequired: true;
  challengeId: string;
  maskedEmail: string;
  resendAfter: number;
}

export type SignInResult = { user: User } | MfaChallenge;

export interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  address: string;
  phone: string;
  tfn: string;
  website?: string;
  agree: boolean;
}
