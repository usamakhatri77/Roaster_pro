/**
 * Every tunable auth rule in one place. Change behaviour here, not in services.
 */
export const AUTH_POLICY = {
  /** Wrong password / PIN attempts before the account is locked. */
  maxFailedAttempts: 5,
  lockMinutes: 15,

  /** Roles that always get a second factor. Users with `mfaEnabled: true` get it too. */
  mfaRequiredRoles: ['admin', 'hr', 'payroll', 'manager'],
  mfaCodeTtlMinutes: 10,
  mfaMaxAttempts: 5,

  emailVerifyTtlHours: 24,
  passwordResetTtlMinutes: 60,
  /** Minimum gap between two "resend" emails. */
  resendCooldownSeconds: 30,

  /** Session length without / with "Keep me logged in". */
  sessionShortSeconds: 12 * 60 * 60,
  sessionLongSeconds: 30 * 24 * 60 * 60,

  /** Role given to people who create an account from the sign-up screen. */
  signupRole: 'manager',
};

export const requiresMfa = (user) => user.mfaEnabled || AUTH_POLICY.mfaRequiredRoles.includes(user.role);
