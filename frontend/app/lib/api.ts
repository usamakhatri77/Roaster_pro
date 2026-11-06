/**
 * Tiny fetch wrapper for the Fastify API.
 * - Sends and receives JSON, always with the session cookie.
 * - Throws `ApiError` with the server's `{ code, message, fields }` so forms can show
 *   field errors inline (see `useForm`).
 */
export type FieldErrors = Record<string, string | undefined>;

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: FieldErrors,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** API root. Also used for plain download links (CSV, PDF, ABA) that rely on the session cookie. */
export const API_BASE = import.meta.env.VITE_API_URL ?? "/api";

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: "include",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "We can't reach RosterPro right now. Check your connection and try again.");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data.code ?? "ERROR", data.message ?? "Something went wrong. Please try again.", data.fields);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body: unknown = {}) => request<T>("POST", path, body),
  put: <T>(path: string, body: unknown = {}) => request<T>("PUT", path, body),
  patch: <T>(path: string, body: unknown = {}) => request<T>("PATCH", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
};
