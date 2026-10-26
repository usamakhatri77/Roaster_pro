import type { User } from "./types";

/** Every auth-related URL in one place. */
export const AUTH_PATHS = {
  login: "/login",
  signup: "/signup",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  verifyEmail: "/verify-email",
  forgotPin: "/forgot-pin",
} as const;

/** Where a user lands after signing in. Change per role here. */
export function homePathFor(user: User) {
  return user.role === "employee" ? "/portal" : "/dashboard";
}

/** Only allow same-site relative redirects (blocks `//evil.com` and `https://…`). */
export function safeRedirect(to: string | null | undefined) {
  return to && to.startsWith("/") && !to.startsWith("//") ? to : null;
}

/** Banners the login page can show, selected with `?notice=<key>`. */
export const LOGIN_NOTICES = {
  verified: { tone: "success", text: "Email confirmed. Sign in to get started." },
  reset: { tone: "success", text: "Password updated. Sign in with your new password." },
  "signed-out": { tone: "brand", text: "You've been signed out." },
  expired: { tone: "warning", text: "Your session ended. Please sign in again." },
} as const;

export type LoginNotice = keyof typeof LOGIN_NOTICES;

export const loginUrl = (params: { notice?: LoginNotice; redirectTo?: string; email?: string; as?: "employee" } = {}) => {
  const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));
  const query = qs.toString();
  return query ? `${AUTH_PATHS.login}?${query}` : AUTH_PATHS.login;
};
