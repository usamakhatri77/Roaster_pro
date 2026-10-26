/** Number formatting used across the workforce screens. */

/** 7.5 → "7.5h", 7.25 → "7.25h" */
export const hours = (h: number | null | undefined, digits = 1) => (h == null ? "—" : `${h.toFixed(digits)}h`);

/** Signed hours: 1.75 → "+1.75h", -1.5 → "-1.50h", 0 → "0.00h" */
export const signedHours = (h: number | null | undefined) => (h == null ? "—" : `${h > 0 ? "+" : ""}${h.toFixed(2)}h`);

/** 1234.5 → "$1,234.50" */
export const money = (n: number) => n.toLocaleString("en-AU", { style: "currency", currency: "AUD" });
/** 1234.5 → "$1,235" */
export const money0 = (n: number) => n.toLocaleString("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });

/** 1400 → "1.4 km", 320 → "320 m" */
export const distance = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

/** "1 shift" / "3 shifts" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Minutes since an ISO instant as "2h 05m". */
export function elapsed(fromIso: string, now = new Date()) {
  const mins = Math.max(0, Math.floor((now.getTime() - new Date(fromIso).getTime()) / 60_000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}
