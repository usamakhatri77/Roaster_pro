import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { authApi } from "./api";
import type { LoginNotice } from "./paths";
import type { User } from "./types";

type Status = "loading" | "authenticated" | "guest";

interface AuthContextValue {
  user: User | null;
  status: Status;
  /** Store the user returned by a sign-in endpoint. */
  signIn: (user: User) => void;
  /** Ends the session on the server and locally. Protected pages then redirect to /login with a notice. */
  signOut: (reason?: LoginNotice) => Promise<void>;
  /** Why the last session ended in this tab (shown as a banner on /login). */
  endReason: LoginNotice | null;
  /** Re-reads the session from the API. */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Holds the signed-in user. The session itself lives in an httpOnly cookie. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [endReason, setEndReason] = useState<LoginNotice | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { user } = await authApi.me();
      setUser(user);
      setStatus("authenticated");
    } catch {
      setUser(null);
      setStatus("guest");
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signIn = useCallback((next: User) => {
    setUser(next);
    setStatus("authenticated");
    setEndReason(null);
  }, []);

  const signOut = useCallback(async (reason: LoginNotice = "signed-out") => {
    await authApi.logout().catch(() => undefined);
    setUser(null);
    setStatus("guest");
    setEndReason(reason);
  }, []);

  const value = useMemo(
    () => ({ user, status, endReason, signIn, signOut, refresh }),
    [user, status, endReason, signIn, signOut, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
